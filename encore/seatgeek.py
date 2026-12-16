"""Find concerts near you with the SeatGeek API (https://platform.seatgeek.com).

Same idea as concerts.py: every event becomes a plain dictionary, so the
ranking code never needs to know SeatGeek's JSON shape.
"""

import time

from .net import http as requests   # a requests session that retries dropped connections

from .ranking import haversine_miles, normalize

EVENTS_URL = "https://api.seatgeek.com/2/events"


def _to_event(raw, artist_name, lat, lon):
    """Flatten one SeatGeek event into our dict, or None if it isn't a match."""
    target = normalize(artist_name)
    match = next((p for p in raw.get("performers", []) if normalize(p.get("name", "")) == target), None)
    if match is None:
        return None   # the text search is fuzzy; keep only exact name matches
    genres = [g.get("name", "") for g in (match.get("genres") or []) if g.get("name")]
    venue = raw.get("venue") or {}
    location = venue.get("location") or {}
    when = raw.get("datetime_local") or ""
    if not when or "lat" not in location:
        return None
    return {
        "id": raw["id"],
        "artist": artist_name,
        "name": raw.get("title", artist_name),
        "date": when[:10],
        "venue": venue.get("name", "Unknown venue"),
        "city": venue.get("city", ""),
        "distance_miles": haversine_miles(lat, lon, float(location["lat"]), float(location["lon"])),
        "url": raw.get("url"),
        "genres": genres,
    }


def search_artist(artist_name, lat, lon, radius_miles, client_id):
    params = {
        "client_id": client_id,
        "q": artist_name,
        "lat": lat,
        "lon": lon,
        "range": f"{radius_miles}mi",
        "taxonomies.name": "concert",
        "sort": "datetime_local.asc",
        "per_page": 25,
    }
    response = requests.get(EVENTS_URL, params=params, timeout=10)
    if response.status_code in (401, 403):
        raise PermissionError("SeatGeek rejected the client ID. Check SEATGEEK_CLIENT_ID in .env.")
    if response.status_code != 200:
        return []
    events = []
    for raw in response.json().get("events", []):
        event = _to_event(raw, artist_name, lat, lon)
        if event and event["distance_miles"] <= radius_miles:
            events.append(event)
    return events


def find_events(artists, lat, lon, radius_miles, client_id, max_artists=25, progress=None):
    """Search for each of your top artists; returns (events, artists_not_found)."""
    events, seen_ids, not_found = [], set(), []
    for artist in artists[:max_artists]:
        found = search_artist(artist["name"], lat, lon, radius_miles, client_id)
        if progress:
            progress(artist["name"], len(found))
        if not found:
            not_found.append(artist["name"])
        for event in found:
            if event["id"] not in seen_ids:
                seen_ids.add(event["id"])
                events.append(event)
        time.sleep(0.2)   # be polite to the API
    return events, not_found
