"""Sample data so the app runs in class with no API keys.

Dates are generated relative to today so the demo never goes stale.
Venue coordinates are real NYC venues; the default location is The New School.
"""

from datetime import date, timedelta

from .ranking import haversine_miles

HOME = (40.7355, -73.9946, "New York, NY (demo)")

ARTISTS = [
    "Mitski", "Phoebe Bridgers", "Japanese Breakfast", "Bon Iver", "Clairo",
    "The National", "Beyoncé", "Fleet Foxes", "Big Thief", "Caroline Polachek",
    "Frank Ocean", "Weyes Blood", "MØ", "Bartees Strange", "Alvvays",
]

TRACK_TITLES = [
    "Washing Machine Heart", "Motion Sickness", "Be Sweet", "Holocene", "Bags",
    "Bloodbuzz Ohio", "Cuff It", "White Winter Hymnal", "Not", "So Hot You're Hurting My Feelings",
    "Pink + White", "Andromeda", "Final Song", "Heavy Heart", "Archie, Marry Me",
    "Nobody", "Kyoto", "Everybody Wants to Love You", "Sofia", "The Night We Met",
    "Love Me More", "Garden Song", "Hurting My Heart", "Washing the Night",
]

VENUES = {
    "Brooklyn Steel": (40.7193, -73.9387),
    "Webster Hall": (40.7318, -73.9890),
    "Madison Square Garden": (40.7505, -73.9934),
    "Forest Hills Stadium": (40.7194, -73.8483),
    "Bowery Ballroom": (40.7204, -73.9934),
    "Prudential Center": (40.7335, -74.1711),
    "Radio City Music Hall": (40.7600, -73.9800),
    "Brooklyn Paramount": (40.6904, -73.9832),
}

# (artist, days from today, venue)
SHOWS = [
    ("Mitski", 9, "Radio City Music Hall"),
    ("Mitski", 10, "Radio City Music Hall"),
    ("Japanese Breakfast", 23, "Brooklyn Steel"),
    ("Bon Iver", 61, "Forest Hills Stadium"),
    ("Clairo", 4, "Brooklyn Paramount"),
    ("The National", 140, "Madison Square Garden"),
    ("Beyoncé", 95, "Prudential Center"),
    ("Big Thief", 33, "Webster Hall"),
    ("Weyes Blood", 47, "Bowery Ballroom"),
    ("MØ", 15, "Webster Hall"),
]


GENRES = {
    "Mitski": ["indie rock", "art pop"], "Phoebe Bridgers": ["indie folk"],
    "Japanese Breakfast": ["indie pop"], "Bon Iver": ["folk", "chamber pop"],
    "Clairo": ["bedroom pop"], "The National": ["indie rock"], "Beyoncé": ["r&b", "pop"],
    "Fleet Foxes": ["folk"], "Big Thief": ["indie folk"], "Caroline Polachek": ["art pop"],
    "Frank Ocean": ["r&b", "soul"], "Weyes Blood": ["chamber pop"], "MØ": ["electropop"],
    "Bartees Strange": ["indie rock"], "Alvvays": ["dream pop"],
}


def artists():
    return [{"name": name, "rank": i, "image": None, "genres": GENRES.get(name, [])}
            for i, name in enumerate(ARTISTS)]


def events(lat, lon, radius_miles):
    today = date.today()
    result = []
    for i, (artist, days, venue) in enumerate(SHOWS):
        v_lat, v_lon = VENUES[venue]
        distance = haversine_miles(lat, lon, v_lat, v_lon)
        if distance > radius_miles:
            continue
        result.append({
            "id": f"demo-{i}",
            "artist": artist,
            "name": f"{artist} — live",
            "date": (today + timedelta(days=days)).isoformat(),
            "venue": venue,
            "city": "New York area",
            "distance_miles": distance,
            "url": None,
            "genres": GENRES.get(artist, []),
        })
    found = {e["artist"] for e in result}
    not_found = [name for name in ARTISTS if name not in found]
    return result, not_found
