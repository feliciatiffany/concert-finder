"""Encore — see which of your Spotify artists are playing near you.

Run:  python app.py   then open http://127.0.0.1:5173
"""

import os
import secrets

from dotenv import load_dotenv
from flask import Flask, flash, jsonify, redirect, render_template, request, session, url_for

from encore import chart, concerts, demo, eliza, markov, spotify
from encore.automata import APP_FLOW, is_valid_zip, step
from encore.ranking import WEIGHTS, haversine_miles, rank_events

load_dotenv()

app = Flask(__name__, template_folder="encore/templates", static_folder="encore/static")
app.secret_key = os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(16)

SPOTIFY_ID = os.environ.get("SPOTIFY_CLIENT_ID")
SPOTIFY_SECRET = os.environ.get("SPOTIFY_CLIENT_SECRET")
REDIRECT_URI = os.environ.get("SPOTIFY_REDIRECT_URI", "http://127.0.0.1:5173/callback")
TICKETMASTER_KEY = os.environ.get("TICKETMASTER_API_KEY")

# Results are too big for a cookie, so keep them server-side, keyed per visitor.
RESULTS = {}


# --- The app is a state machine (see encore/automata.py) --------------------

def current_state():
    return session.get("state", APP_FLOW["start"])


def can(action):
    return step(APP_FLOW, current_state(), action) is not None


def advance(action):
    """Move the machine forward. Returns False if the transition doesn't exist."""
    next_state = step(APP_FLOW, current_state(), action)
    if next_state is None:
        return False
    session["state"] = next_state
    return True


MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]


@app.template_filter("month_abbr")
def month_abbr(iso_date):
    return MONTHS[int(iso_date[5:7]) - 1]


@app.context_processor
def inject_state():
    return {"machine_state": current_state(), "spotify_ready": bool(SPOTIFY_ID and SPOTIFY_SECRET)}


# --- Routes ------------------------------------------------------------------

@app.route("/")
def home():
    return render_template("home.html")


@app.route("/login")
def login():
    if not (SPOTIFY_ID and SPOTIFY_SECRET):
        flash("Spotify keys aren't set up yet — try the demo, or see the README.")
        return redirect(url_for("home"))
    session["oauth_state"] = secrets.token_urlsafe(16)
    return redirect(spotify.authorize_url(SPOTIFY_ID, REDIRECT_URI, session["oauth_state"]))


@app.route("/callback")
def callback():
    if request.args.get("state") != session.pop("oauth_state", None) or "code" not in request.args:
        flash("Spotify login didn't complete. Try again?")
        return redirect(url_for("home"))
    try:
        session["token"] = spotify.exchange_code(request.args["code"], SPOTIFY_ID, SPOTIFY_SECRET, REDIRECT_URI)
    except spotify.SpotifyAuthError:
        flash("Spotify rejected the login. Check your redirect URI and keys.")
        return redirect(url_for("home"))
    session["state"] = APP_FLOW["start"]
    session["demo"] = False
    advance("login")
    return redirect(url_for("location"))


@app.route("/demo")
def start_demo():
    session.clear()
    session["uid"] = secrets.token_hex(8)
    session["demo"] = True
    advance("demo")
    return redirect(url_for("location"))


@app.route("/location", methods=["GET", "POST"])
def location():
    if not can("set_location"):
        flash("Connect Spotify (or start the demo) first.")
        return redirect(url_for("home"))

    if request.method == "GET":
        return render_template("location.html", demo=session.get("demo"),
                               manual=request.args.get("manual") == "1")

    radius = int(request.form.get("radius", 25))
    lat, lon = request.form.get("lat"), request.form.get("lon")
    zip_code = request.form.get("zip", "").strip()

    if lat and lon:
        place = (float(lat), float(lon), "your current location")
    elif is_valid_zip(zip_code):
        place = concerts.geocode_zip(zip_code)
        if place is None:
            flash(f"Couldn't find zip {zip_code}.")
            return redirect(url_for("location", manual=1))
    elif session.get("demo") and not zip_code:
        place = demo.HOME
    else:
        flash("That isn't a zip code our automaton accepts (try 10011 or 10011-1234).")
        return redirect(url_for("location", manual=1))

    # The demo's sample shows are all in New York; if you're far away, show NYC instead.
    if session.get("demo") and haversine_miles(place[0], place[1], demo.HOME[0], demo.HOME[1]) > 100:
        flash("Demo shows are New York only, so you're seeing New York. Connect Spotify for your real city.")
        place = demo.HOME

    session["lat"], session["lon"], session["place"] = place
    session["radius"] = radius
    session.setdefault("uid", secrets.token_hex(8))
    RESULTS.pop(session["uid"], None)
    advance("set_location")
    return redirect(url_for("results"))


def build_results():
    lat, lon, radius = session["lat"], session["lon"], session["radius"]
    if session.get("demo"):
        artists, titles = demo.artists(), demo.TRACK_TITLES
        events, not_found = demo.events(lat, lon, radius)
    else:
        token = session["token"]
        artists = spotify.fetch_top_artists(token)
        titles = spotify.fetch_top_track_titles(token)
        if not TICKETMASTER_KEY:
            raise RuntimeError("Set TICKETMASTER_API_KEY in .env to search real concerts.")
        events, not_found = concerts.find_events(artists, lat, lon, radius, TICKETMASTER_KEY)
    ranked = rank_events(events, artists, radius)
    return {
        "events": ranked,
        "not_found": not_found,
        "artist_count": len(artists),
        "tagline": markov.tagline(titles),
        "chart": chart.affinity_vs_distance(ranked),
    }


@app.route("/results")
def results():
    uid = session.get("uid")
    if current_state() == "RESULTS" and uid in RESULTS:
        data = RESULTS[uid]
    elif can("search"):
        try:
            data = build_results()
        except spotify.SpotifyAuthError:
            session.clear()
            flash("Your Spotify session expired. Please connect again.")
            return redirect(url_for("home"))
        except RuntimeError as error:
            flash(str(error))
            return redirect(url_for("location", manual=1))
        RESULTS[uid] = data
        advance("search")
    else:
        return redirect(url_for("location") if can("set_location") else url_for("home"))
    return render_template("results.html", place=session["place"], radius=session["radius"],
                           weights=WEIGHTS, **data)


@app.route("/chat", methods=["POST"])
def chat():
    data = RESULTS.get(session.get("uid"), {})
    message = (request.get_json(silent=True) or {}).get("message", "")
    return jsonify({"reply": eliza.respond(message, data.get("events", []))})


@app.route("/logout")
def logout():
    RESULTS.pop(session.get("uid"), None)
    session.clear()
    return redirect(url_for("home"))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5173, debug=True)
