"""Turn a zip code into a place on the map (the concert search itself is in seatgeek.py)."""

from .net import http as requests   # a requests session that retries dropped connections

ZIP_URL = "https://api.zippopotam.us/us/{}"


def geocode_zip(zip_code):
    """Zip -> (lat, lon, 'City, ST') using the free zippopotam.us API."""
    response = requests.get(ZIP_URL.format(zip_code[:5]), timeout=10)
    if response.status_code != 200:
        return None
    place = response.json()["places"][0]
    label = f"{place['place name']}, {place['state abbreviation']}"
    return float(place["latitude"]), float(place["longitude"]), label
