"""Build the GitHub Pages copy of the site into site/.

Pages only serves files, so this copy has no Spotify login or SeatGeek search: it plays the
example account from encore/demo.py. No keys are read into it.

Run:  .venv/bin/python build_site.py
"""

import json
import shutil
from datetime import date
from pathlib import Path

from flask import render_template

from app import app
from encore import demo
from encore.ranking import rank_events

ROOT = Path(__file__).parent
SITE = ROOT / "site"
FULL_APP = "https://concert-finder-beta.vercel.app/"
NOTE = '<p class="note">Live demo: an example account with made-up New York shows.</p>'


def swap(html, old, new):
    assert html.count(old) == 1, f"expected exactly one {old!r} in index.html"
    return html.replace(old, new)


def page():
    with app.test_request_context("/"):
        html = render_template("index.html")
    html = html.replace('"/static/', '"static/')
    html = swap(html, 'href="/login"', 'href="?connected=1"')
    html = swap(html, 'href="/logout"', 'href="./"')
    html = swap(html, 'href="?artists=1"', f'href="{FULL_APP}?artists=1"')   # typing artists needs the server
    html = swap(html, "js/main.js", "js/pages-api.js")
    html = swap(html, '<button class="aside" type="button" id="geo">', '<button class="aside" type="button" id="geo" hidden>')
    html = swap(html, '<ol class="shows" id="shows"></ol>', '<ol class="shows" id="shows"></ol>\n      <p class="note">Example shows, not real dates.</p>')
    return swap(html, '<p class="error" id="connect-error" hidden></p>', NOTE + '\n    <p class="error" id="connect-error" hidden></p>')


def example():
    """The real ranking of the example shows, with dates kept as "days from today"."""
    lat, lon, label = demo.HOME
    artists = demo.artists()
    events, _ = demo.events(lat, lon, 25)
    shows = []
    for show in rank_events(events, artists, 25):
        days = (date.fromisoformat(show["date"]) - date.today()).days
        shows.append({k: show[k] for k in ("artist", "venue", "distance_miles", "url", "genres")} | {"days": days})
    return {"home": {"lat": lat, "lon": lon, "label": label}, "artists": artists, "shows": shows}


if __name__ == "__main__":
    shutil.rmtree(SITE, ignore_errors=True)
    shutil.copytree(ROOT / "encore/static", SITE / "static", ignore=shutil.ignore_patterns(".DS_Store"))
    (SITE / "index.html").write_text(page())
    (SITE / "example.json").write_text(json.dumps(example(), ensure_ascii=False, indent=1))
    (SITE / ".nojekyll").touch()
    print(f"built {SITE}")
