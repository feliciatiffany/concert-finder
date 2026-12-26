"""Encore 3D — a vinyl bar that finds which of your Spotify artists play near you.

Run:  .venv/bin/python app.py   then open http://127.0.0.1:5173
"""

import json
import os
import secrets
import time

import requests
from dotenv import load_dotenv
from flask import (Flask, Response, jsonify, redirect, render_template, request, session,
                   stream_with_context, url_for)

from encore import concerts, demo, picks, seatgeek, spotify
from encore.automata import is_valid_zip
from encore.net import NetworkError
from encore.ranking import rank_events

load_dotenv()

app = Flask(__name__, template_folder="encore/templates", static_folder="encore/static")
app.secret_key = os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(16)


@app.after_request
def always_fresh(resp):
    """The JS/CSS change often while we work on the room; make the browser re-check every time."""
    if request.path.startswith("/static/"):
        resp.headers["Cache-Control"] = "no-cache"
    return resp

SPOTIFY_ID = os.environ.get("SPOTIFY_CLIENT_ID")
SPOTIFY_SECRET = os.environ.get("SPOTIFY_CLIENT_SECRET")
REDIRECT_URI = os.environ.get("SPOTIFY_REDIRECT_URI", "http://127.0.0.1:5173/callback")
SEATGEEK_ID = os.environ.get("SEATGEEK_CLIENT_ID")
MAX_ARTISTS = 25

# Top artists per visitor, kept on the server (too big for a cookie).
ARTISTS = {}


def visitor():
    session.setdefault("uid", secrets.token_hex(8))
    return session["uid"]


# --- Pages -------------------------------------------------------------------

@app.route("/")
def home():
    return render_template("index.html")


@app.route("/stickers")
def sticker_gallery():
    return render_template("stickers.html")


# --- Spotify login -----------------------------------------------------------

def spotify_reachable():
    """One quick try (no retries): some networks block Spotify, and then the login page would hang."""
    try:
        requests.head("https://accounts.spotify.com/", timeout=4)
        return True
    except requests.RequestException:
        return False


@app.route("/login")
def login():
    # Spotify sends you back to 127.0.0.1, so start there too (cookies are per host).
    if request.host.startswith("localhost"):
        return redirect(request.url.replace("localhost", "127.0.0.1", 1))
    if not (SPOTIFY_ID and SPOTIFY_SECRET) or not spotify_reachable():
        return redirect(url_for("start_demo"))   # no Spotify here: show an example account instead
    session["oauth_state"] = secrets.token_urlsafe(16)
    return redirect(spotify.authorize_url(SPOTIFY_ID, REDIRECT_URI, session["oauth_state"]))


@app.route("/callback")
def callback():
    if request.args.get("state") != session.pop("oauth_state", None) or "code" not in request.args:
        return redirect(url_for("home", error="login-failed"))
    try:
        session["token"] = spotify.exchange_code(request.args["code"], SPOTIFY_ID,
                                                 SPOTIFY_SECRET, REDIRECT_URI)
    except spotify.SpotifyAuthError:
        return redirect(url_for("home", error="login-failed"))
    except NetworkError:
        return redirect(url_for("home", error="network"))
    session["demo"] = False
    session.pop("picks", None)
    ARTISTS.pop(visitor(), None)
    return redirect(url_for("home", connected=1))


@app.route("/demo")
def start_demo():
    session.clear()
    session["demo"] = True
    return redirect(url_for("home", connected=1))


@app.route("/logout")
def logout():
    ARTISTS.pop(session.get("uid"), None)
    session.clear()
    return redirect(url_for("home"))


# --- JSON API ----------------------------------------------------------------

@app.route("/api/session")
def api_session():
    return jsonify({
        "connected": bool(session.get("token") or session.get("demo") or session.get("picks")),
        "demo": bool(session.get("demo")),
        "picked": bool(session.get("picks")),
        "spotify_ready": bool(SPOTIFY_ID and SPOTIFY_SECRET),
    })


@app.route("/api/picks", methods=["POST"])
def api_picks():
    """No Spotify needed: remember the artists someone typed (in their cookie)."""
    body = request.get_json(silent=True)
    text = body.get("names") if isinstance(body, dict) else None
    names = picks.parse_names(text) if isinstance(text, str) else []
    if not names:
        return jsonify({"error": "Type at least one artist."}), 400
    ARTISTS.pop(session.get("uid"), None)
    session.clear()
    session["picks"] = names
    return jsonify({"count": len(names), "artists": picks.artists(names)})


@app.route("/api/artists")
def api_artists():
    uid = visitor()
    if session.get("demo"):
        artists = demo.artists()
    elif session.get("picks"):
        artists = picks.artists(session["picks"])
    elif session.get("token"):
        try:
            artists = spotify.fetch_top_artists(session["token"])
        except spotify.SpotifyAuthError:
            session.clear()
            return jsonify({"error": "Your Spotify login expired. Connect again."}), 401
        except spotify.SpotifyNotInvited:
            session.clear()
            return jsonify({"error": "Spotify only lets people I've invited connect here. "
                                     "Type your favorite artists instead."}), 403
        except NetworkError:
            return jsonify({"error": "Couldn't reach Spotify. Check your internet and try again."}), 502
    else:
        return jsonify({"error": "Connect Spotify first."}), 401
    ARTISTS[uid] = artists
    return jsonify({"count": len(artists), "artists": artists[:MAX_ARTISTS]})


@app.route("/api/zip/<zip_code>")
def api_zip(zip_code):
    if not is_valid_zip(zip_code):
        return jsonify({"error": "That isn't a zip code (try 10011 or 10011-1234)."}), 400
    try:
        place = concerts.geocode_zip(zip_code)
    except NetworkError:
        return jsonify({"error": "Couldn't look up that zip. Check your internet and try again."}), 502
    if place is None:
        return jsonify({"error": f"Couldn't find zip {zip_code}."}), 404
    lat, lon, label = place
    return jsonify({"lat": lat, "lon": lon, "label": label})


def sse(kind, data):
    return f"event: {kind}\ndata: {json.dumps(data)}\n\n"


@app.route("/api/search")
def api_search():
    """Stream progress while searching, then send the ranked shows (Server-Sent Events)."""
    lat, lon = float(request.args["lat"]), float(request.args["lon"])
    radius = int(request.args.get("radius", 25))
    is_demo = bool(session.get("demo"))
    if session.get("picks"):
        artists = picks.artists(session["picks"])
    else:
        artists = ARTISTS.get(session.get("uid")) or (demo.artists() if is_demo else [])
    if not artists and session.get("token"):
        # On a host like Vercel each request may run on a fresh server without the cache: ask Spotify again.
        try:
            artists = spotify.fetch_top_artists(session["token"])
        except (spotify.SpotifyAuthError, spotify.SpotifyNotInvited, NetworkError):
            artists = []

    def run():
        if not artists:
            yield sse("fail", {"error": "No artists loaded. Connect Spotify again."})
            return
        if not is_demo and not SEATGEEK_ID:
            yield sse("fail", {"error": "Add SEATGEEK_CLIENT_ID to .env to search real concerts."})
            return
        events = []
        if is_demo:
            demo_events, _ = demo.events(*demo.HOME[:2], radius)   # demo shows are NYC only
            for artist in artists[:MAX_ARTISTS]:
                found = [e for e in demo_events if e["artist"] == artist["name"]]
                events += found
                yield sse("progress", {"artist": artist["name"], "count": len(found)})
                time.sleep(0.15)
        else:
            seen = set()
            for artist in artists[:MAX_ARTISTS]:
                try:
                    found = seatgeek.search_artist(artist["name"], lat, lon, radius, SEATGEEK_ID)
                except PermissionError as error:
                    yield sse("fail", {"error": str(error)})
                    return
                except NetworkError:
                    yield sse("fail", {"error": "Couldn't reach SeatGeek. Check your internet and try again."})
                    return
                new = [e for e in found if e["id"] not in seen]
                seen.update(e["id"] for e in new)
                events += new
                yield sse("progress", {"artist": artist["name"], "count": len(found)})
                time.sleep(0.2)
        by_name = {a["name"]: a for a in artists}
        ranked = rank_events(events, artists, radius)
        for show in ranked:
            show["genres"] = show.get("genres") or by_name.get(show["artist"], {}).get("genres", [])
        yield sse("done", {"shows": ranked})

    return Response(stream_with_context(run()), mimetype="text/event-stream",
                    headers={"Cache-Control": "no-cache"})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5173, debug=True, threaded=True)
