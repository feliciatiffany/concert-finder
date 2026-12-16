"""Encore in the terminal: which of your Spotify artists are playing near you?

Run:  python cli.py

How it goes (details in HOW_IT_WORKS.md):
  1. read keys from .env          4. ask zip (checked by an automaton)
  2. log in to Spotify            5. search SeatGeek for each top artist
  3. get your top artists         6. score, merge-sort, print the shows
"""

# Imports: bring in code that's already written so I don't rebuild it.
import os            # reads settings from the computer (my .env keys)
import secrets       # makes a random code so nobody can fake my Spotify login
import sys           # sys.exit() ends the program early
import webbrowser    # opens a page in my browser
from http.server import BaseHTTPRequestHandler, HTTPServer   # a tiny web server
from urllib.parse import parse_qs, urlparse                  # splits a web link into parts

from dotenv import load_dotenv   # reads my .env file

# My own files in the `encore` folder.
from encore import concerts, seatgeek, spotify
from encore.automata import is_valid_zip    # checks a zip code, one character at a time
from encore.ranking import rank_events      # scores the shows and sorts them

# A list of 12 month names. Index 0 = "JAN", index 11 = "DEC".
MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]


def load_keys():
    """Read the three keys from .env; stop with a clear message if any is missing."""
    load_dotenv()                     # copy the lines of .env into the computer's settings

    # A dictionary: label -> the actual key text (None if it's not in .env).
    keys = {
        "client_id": os.environ.get("SPOTIFY_CLIENT_ID"),
        "client_secret": os.environ.get("SPOTIFY_CLIENT_SECRET"),
        "seatgeek": os.environ.get("SEATGEEK_CLIENT_ID"),
        "redirect_uri": os.environ.get("SPOTIFY_REDIRECT_URI", "http://127.0.0.1:5173/callback"),
    }

    # Make a list of the names whose value is empty.
    missing = [name for name, value in keys.items() if not value]

    # An empty list counts as False, so this only runs if something is missing.
    if missing:
        print("Missing keys in .env:", ", ".join(missing))   # join = glue the names with commas
        print("See the README section 'Get your keys', fill in .env, then run again.")
        sys.exit(1)                   # stop the program here
    return keys                       # give the dictionary back


def spotify_login(keys):
    """Open Spotify in the browser and catch the login on a tiny local web server."""
    # Spotify never gives my password to the app; it sends a one-time "code" instead.
    # This random value proves the reply really came from my own login.
    expected_state = secrets.token_urlsafe(16)

    # Empty dictionary. The web server fills it in when Spotify replies.
    answer = {}

    # A class (a blueprint) that tells the tiny web server what to do
    # when the browser comes back from Spotify.
    class CallbackHandler(BaseHTTPRequestHandler):
        def do_GET(self):             # runs every time the browser opens a page on my server
            url = urlparse(self.path)                 # split the link into parts
            # Only listen to /callback; anything else gets "404 not found".
            if url.path != "/callback":
                self.send_response(404)
                self.end_headers()
                return
            query = parse_qs(url.query)               # "?code=abc&state=xyz" -> a dictionary
            # Save Spotify's reply. [0] = the first item in the list.
            answer["code"] = query.get("code", [None])[0]
            answer["state"] = query.get("state", [None])[0]
            answer["error"] = query.get("error", [None])[0]
            # Send a small page back so the browser tab says "Logged in".
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b"<h2 style='font-family:sans-serif'>Logged in. Go back to the terminal.</h2>")

        def log_message(self, *args):
            pass  # keep the terminal quiet (don't print every web request)

    # Start the server at 127.0.0.1:5173 (my own computer), where Spotify sends me back.
    redirect = urlparse(keys["redirect_uri"])
    server = HTTPServer((redirect.hostname, redirect.port), CallbackHandler)
    login_url = spotify.authorize_url(keys["client_id"], keys["redirect_uri"], expected_state)

    print("Opening Spotify login in your browser...")
    print("(If it doesn't open, paste this link:)\n" + login_url + "\n")   # + joins text
    webbrowser.open(login_url)

    # Keep waiting until Spotify's answer is in the dictionary.
    while "state" not in answer:      # wait until Spotify sends you back
        server.handle_request()       # handle one browser visit
    server.server_close()             # turn the tiny server off

    # Stop if there's an error, a fake reply, or no code.
    if answer["error"] or answer["state"] != expected_state or not answer["code"]:
        print("Spotify login didn't finish:", answer["error"] or "state mismatch")
        sys.exit(1)
    # Trade the one-time code for an access token (the "key" to my Spotify data).
    return spotify.exchange_code(answer["code"], keys["client_id"],
                                 keys["client_secret"], keys["redirect_uri"])


def ask_zip():
    """Keep asking until the zip-code automaton accepts the input."""
    # Loop forever... until a `return` jumps out.
    while True:
        text = input("Your zip code: ").strip()   # wait for typing; .strip() removes extra spaces

        # Only "12345" or "12345-6789" pass this check.
        if is_valid_zip(text):
            place = concerts.geocode_zip(text)   # zip -> (latitude, longitude, "City, ST")
            if place:                            # None means the zip wasn't found
                return place
            print("  Couldn't find that zip. Try another.")
        else:
            print("  Not a zip code (try 10011 or 10011-1234).")


def ask_radius():
    text = input("How many miles away? [25]: ").strip()
    # If I typed a number, turn the text into a number; if I just pressed Enter, use 25.
    return int(text) if text.isdigit() else 25


def print_shows(shows):
    # An empty list means nothing was found.
    if not shows:
        print("\nNone of your top artists are playing nearby right now. Try more miles.")
        return
    # {} puts a value inside the text. len() = how many shows. \n = new line.
    print(f"\n{len(shows)} shows near you, best match first:\n")

    # Go through each show; enumerate also counts 1, 2, 3...
    for number, show in enumerate(shows, start=1):
        # Each show is a dictionary: show["date"], show["artist"], ...
        # "2027-01-15"[5:7] = "01" (month), [8:10] = "15" (day).
        # int("01") = 1, and the list starts at 0, so 1 - 1 = index 0 = "JAN".
        month = MONTHS[int(show["date"][5:7]) - 1]
        day = show["date"][8:10]
        # :>2 lines numbers up on the right; :.0f rounds to a whole number.
        print(f"{number:>2}. {month} {day}  {show['artist']}")
        print(f"            {show['venue']} · {show['distance_miles']:.0f} mi")
        # .get() reads a key safely: None instead of crashing if it's missing.
        if show.get("url"):
            print(f"            {show['url']}")


# main() runs every step in order.
def main():
    keys = load_keys()                    # step 1: keys
    token = spotify_login(keys)           # step 2: log in

    # step 3: top artists (Spotify sends them page by page; this reads every page).
    artists = spotify.fetch_top_artists(token)
    # artists[0] = the first artist in the list = my #1.
    print(f"Got your top {len(artists)} artists. #1 is {artists[0]['name']}.\n" if artists
          else "Spotify returned no top artists yet. Listen a bit more and try again.")
    if not artists:
        return

    # ask_zip() gives back 3 values; this names each one at once.
    lat, lon, label = ask_zip()           # step 4: zip code
    radius = ask_radius()                 # step 5: miles
    print(f"\nSearching SeatGeek near {label}...")

    # A small function that prints how many shows each artist has.
    # I hand it to find_events so it can print as it goes.
    def show_progress(name, count):
        print(f"  {name}: {count} show{'s' if count != 1 else ''}")

    # try/except: if SeatGeek rejects my key, print why instead of crashing.
    try:
        # step 6: ask SeatGeek about each of my top 25 artists near me.
        events, _ = seatgeek.find_events(artists, lat, lon, radius, keys["seatgeek"],
                                         progress=show_progress)
    except PermissionError as error:      # SeatGeek said my key is wrong
        print(error)
        sys.exit(1)

    # steps 7-8: score each show (60% how much I listen, 25% how close, 15% how soon),
    # sort best first, then print.
    print_shows(rank_events(events, artists, radius))


# Only run main() when I start this file directly (python cli.py),
# not when another file imports it (like my tests).
if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:             # I pressed Ctrl+C to quit
        print("\nBye!")
