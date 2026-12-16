"""Find concerts near you with the Ticketmaster Discovery API.

Each event becomes a plain dictionary (lesson 10/16) so the rest of the app
never needs to know Ticketmaster's nested JSON shape.
"""

import time

from .net import http as requests   # a requests session that retries dropped connections

from .ranking import haversine_miles, normalize

TM_URL = "https://app.ticketmaster.com/discovery/v2/events.json"
ZIP_URL = "https://api.zippopotam.us/us/{}"


def geocode_zip(zip_code):
    """Zip -> (lat, lon, 'City, ST') using the free zippopotam.us API."""
    response = requests.get(ZIP_URL.format(zip_code[:5]), timeout=10)
    if response.status_code != 200:
        return None
    place = response.json()["places"][0]
    label = f"{place['place name']}, {place['state abbreviation']}"
    return float(place["latitude"]), float(place["longitude"]), label


def _to_event(raw, artist_name, lat, lon):
    """Flatten one Ticketmaster event into our dict, or None if it isn't a match."""
    embedded = raw.get("_embedded", {})
    performers = [normalize(a["name"]) for a in embedded.get("attractions", [])]
    if normalize(artist_name) not in performers:
        return None   # keyword search is fuzzy; we only keep exact symbol matches
    venues = embedded.get("venues") or [{}]
    venue = venues[0]
    location = venue.get("location") or {}
    local_date = raw.get("dates", {}).get("start", {}).get("localDate")
    if not local_date or "latitude" not in location:
        return None
    v_lat, v_lon = float(location["latitude"]), float(location["longitude"])
    return {
        "id": raw["id"],
        "artist": artist_name,
        "name": raw.get("name", artist_name),
        "date": local_date,
        "venue": venue.get("name", "Unknown venue"),
        "city": venue.get("city", {}).get("name", ""),
        "distance_miles": haversine_miles(lat, lon, v_lat, v_lon),
        "url": raw.get("url"),
    }


def search_artist(artist_name, lat, lon, radius_miles, api_key):
    params = {
        "apikey": api_key,
        "keyword": artist_name,
        "latlong": f"{lat},{lon}",
        "radius": radius_miles,
        "unit": "miles",
        "classificationName": "music",
        "sort": "date,asc",
        "size": 20,
    }
    response = requests.get(TM_URL, params=params, timeout=10)
    if response.status_code != 200:
        return []
    raw_events = response.json().get("_embedded", {}).get("events", [])
    events = []
    for raw in raw_events:
        event = _to_event(raw, artist_name, lat, lon)
        if event and event["distance_miles"] <= radius_miles:
            events.append(event)
    return events


def find_events(artists, lat, lon, radius_miles, api_key, max_artists=25, progress=None):
    """Search for each of your top artists; returns (events, artists_not_found)."""
    events, seen_ids, not_found = [], set(), []
    for artist in artists[:max_artists]:
        found = search_artist(artist["name"], lat, lon, radius_miles, api_key)
        if progress:
            progress(artist["name"], len(found))
        if not found:
            not_found.append(artist["name"])
        for event in found:
            if event["id"] not in seen_ids:
                seen_ids.add(event["id"])
                events.append(event)
        time.sleep(0.22)   # Ticketmaster allows ~5 requests per second
    return events, not_found
