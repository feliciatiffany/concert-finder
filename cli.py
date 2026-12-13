"""Encore in the terminal: which of your Spotify artists are playing near you?

Run:  python cli.py

How it goes (details in HOW_IT_WORKS.md):
  1. read keys from .env          4. ask zip (checked by an automaton)
  2. log in to Spotify            5. search SeatGeek for each top artist
  3. get your top artists         6. score, merge-sort, print the shows
"""

import os
import secrets
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

from dotenv import load_dotenv

from encore import concerts, seatgeek, spotify
from encore.automata import is_valid_zip
from encore.ranking import rank_events

MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]


def load_keys():
    """Read the three keys from .env; stop with a clear message if any is missing."""
    load_dotenv()
    keys = {
        "client_id": os.environ.get("SPOTIFY_CLIENT_ID"),
        "client_secret": os.environ.get("SPOTIFY_CLIENT_SECRET"),
        "seatgeek": os.environ.get("SEATGEEK_CLIENT_ID"),
        "redirect_uri": os.environ.get("SPOTIFY_REDIRECT_URI", "http://127.0.0.1:5173/callback"),
    }
    missing = [name for name, value in keys.items() if not value]
    if missing:
        print("Missing keys in .env:", ", ".join(missing))
        print("See the README section 'Get your keys', fill in .env, then run again.")
        sys.exit(1)
    return keys


def spotify_login(keys):
    """Open Spotify in the browser and catch the login on a tiny local web server."""
    expected_state = secrets.token_urlsafe(16)
    answer = {}

    class CallbackHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            url = urlparse(self.path)
            if url.path != "/callback":
                self.send_response(404)
                self.end_headers()
                return
            query = parse_qs(url.query)
            answer["code"] = query.get("code", [None])[0]
            answer["state"] = query.get("state", [None])[0]
            answer["error"] = query.get("error", [None])[0]
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b"<h2 style='font-family:sans-serif'>Logged in. Go back to the terminal.</h2>")

        def log_message(self, *args):
            pass  # keep the terminal quiet

    redirect = urlparse(keys["redirect_uri"])
    server = HTTPServer((redirect.hostname, redirect.port), CallbackHandler)
    login_url = spotify.authorize_url(keys["client_id"], keys["redirect_uri"], expected_state)

    print("Opening Spotify login in your browser...")
    print("(If it doesn't open, paste this link:)\n" + login_url + "\n")
    webbrowser.open(login_url)

    while "state" not in answer:      # wait until Spotify sends you back
        server.handle_request()
    server.server_close()

    if answer["error"] or answer["state"] != expected_state or not answer["code"]:
        print("Spotify login didn't finish:", answer["error"] or "state mismatch")
        sys.exit(1)
    return spotify.exchange_code(answer["code"], keys["client_id"],
                                 keys["client_secret"], keys["redirect_uri"])


def ask_zip():
    """Keep asking until the zip-code automaton accepts the input."""
    while True:
        text = input("Your zip code: ").strip()
        if is_valid_zip(text):
            place = concerts.geocode_zip(text)
            if place:
                return place
            print("  Couldn't find that zip. Try another.")
        else:
            print("  Not a zip code (try 10011 or 10011-1234).")


def ask_radius():
    text = input("How many miles away? [25]: ").strip()
    return int(text) if text.isdigit() else 25


def print_shows(shows):
    if not shows:
        print("\nNone of your top artists are playing nearby right now. Try more miles.")
        return
    print(f"\n{len(shows)} shows near you, best match first:\n")
    for number, show in enumerate(shows, start=1):
        month = MONTHS[int(show["date"][5:7]) - 1]
        day = show["date"][8:10]
        print(f"{number:>2}. {month} {day}  {show['artist']}")
        print(f"            {show['venue']} · {show['distance_miles']:.0f} mi")
        if show.get("url"):
            print(f"            {show['url']}")


def main():
    keys = load_keys()
    token = spotify_login(keys)

    artists = spotify.fetch_top_artists(token)
    print(f"Got your top {len(artists)} artists. #1 is {artists[0]['name']}.\n" if artists
          else "Spotify returned no top artists yet. Listen a bit more and try again.")
    if not artists:
        return

    lat, lon, label = ask_zip()
    radius = ask_radius()
    print(f"\nSearching SeatGeek near {label}...")

    def show_progress(name, count):
        print(f"  {name}: {count} show{'s' if count != 1 else ''}")

    try:
        events, _ = seatgeek.find_events(artists, lat, lon, radius, keys["seatgeek"],
                                         progress=show_progress)
    except PermissionError as error:
        print(error)
        sys.exit(1)
    print_shows(rank_events(events, artists, radius))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nBye!")
