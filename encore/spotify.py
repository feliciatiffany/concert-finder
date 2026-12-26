"""Spotify Web API: OAuth (Authorization Code flow) + your top artists/tracks.

Lesson 10/23 (recursion): fetch_all_pages follows each page's `next` link by
calling itself until there is no next page (the base case).
"""

import base64
from urllib.parse import urlencode

from .net import http as requests   # a requests session that retries dropped connections

AUTH_URL = "https://accounts.spotify.com/authorize"
TOKEN_URL = "https://accounts.spotify.com/api/token"
API = "https://api.spotify.com/v1"
SCOPES = "user-top-read"


class SpotifyAuthError(Exception):
    pass


class SpotifyNotInvited(Exception):
    """Login worked, but this account isn't on the app's User Management list (Spotify allows 5)."""


def authorize_url(client_id, redirect_uri, state):
    params = {
        "client_id": client_id,
        "response_type": "code",
        "redirect_uri": redirect_uri,
        "scope": SCOPES,
        "state": state,
    }
    return f"{AUTH_URL}?{urlencode(params)}"


def exchange_code(code, client_id, client_secret, redirect_uri):
    creds = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()
    response = requests.post(
        TOKEN_URL,
        data={"grant_type": "authorization_code", "code": code, "redirect_uri": redirect_uri},
        headers={"Authorization": f"Basic {creds}"},
        timeout=10,
    )
    if response.status_code != 200:
        raise SpotifyAuthError(response.text)
    return response.json()["access_token"]


def fetch_all_pages(url, token, pages_left=3):
    """Recursively collect `items` across paginated responses."""
    if url is None or pages_left == 0:          # base case
        return []
    response = requests.get(url, headers={"Authorization": f"Bearer {token}"}, timeout=10)
    if response.status_code == 401:
        raise SpotifyAuthError("Spotify session expired")
    if response.status_code == 403:
        raise SpotifyNotInvited()
    response.raise_for_status()
    page = response.json()
    return page.get("items", []) + fetch_all_pages(page.get("next"), token, pages_left - 1)


def fetch_top_artists(token, time_range="medium_term"):
    raw = fetch_all_pages(f"{API}/me/top/artists?limit=50&time_range={time_range}", token)
    artists = []
    for rank, item in enumerate(raw):
        images = item.get("images") or []
        artists.append({
            "name": item["name"],
            "rank": rank,
            "image": images[-1]["url"] if images else None,
            "genres": item.get("genres") or [],   # may be empty for new Spotify apps
        })
    return artists


def fetch_top_track_titles(token):
    raw = fetch_all_pages(f"{API}/me/top/tracks?limit=50&time_range=medium_term", token, pages_left=1)
    return [item["name"] for item in raw]
