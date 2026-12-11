"""Matching, scoring, and sorting concerts.

Lessons:
  10/09 Functions as verbs   -> normalize, score_event, explain_score, rank_events
  10/16 Dictionaries         -> index_artists builds a name -> artist lookup
  10/23 Recursion            -> merge_sort is hand-written and recursive
  11/13 Chinese Room         -> normalize() matches symbols with no understanding
  12/04 Values & bias        -> WEIGHTS are a choice; explain_score shows them
"""

import math
import re
import unicodedata
from datetime import date

# These weights ARE the app's values. Change them and "the best concert" changes.
WEIGHTS = {"affinity": 0.60, "closeness": 0.25, "soonness": 0.15}
SOON_WINDOW_DAYS = 180


def normalize(name):
    """Reduce an artist name to a bare symbol for matching.

    'Beyoncé' -> 'beyonce', 'The National' -> 'national', 'MØ' -> 'mo'.
    This is pure symbol shuffling: it would happily say two different
    bands are the same if their letters match. That's the Chinese Room.
    """
    text = unicodedata.normalize("NFKD", name)
    text = text.replace("ø", "o").replace("Ø", "O")
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = text.lower().replace("&", "and")
    text = re.sub(r"[^a-z0-9 ]", "", text)
    text = re.sub(r"^the ", "", text)
    return " ".join(text.split())


def index_artists(artists):
    """Build a dictionary: normalized name -> artist dict."""
    return {normalize(a["name"]): a for a in artists}


def haversine_miles(lat1, lon1, lat2, lon2):
    radius_miles = 3958.8
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * radius_miles * math.asin(math.sqrt(a))


def days_until(iso_date, today=None):
    today = today or date.today()
    return (date.fromisoformat(iso_date) - today).days


def score_event(event, artist, total_artists, radius_miles, today=None):
    """Return a dict of component scores (each 0..1) plus the weighted total."""
    affinity = 1 - artist["rank"] / max(total_artists, 1)
    closeness = max(0.0, 1 - event["distance_miles"] / radius_miles)
    soonness = max(0.0, 1 - days_until(event["date"], today) / SOON_WINDOW_DAYS)
    parts = {"affinity": affinity, "closeness": closeness, "soonness": soonness}
    parts["total"] = sum(WEIGHTS[k] * parts[k] for k in WEIGHTS)
    return parts


def explain_score(event, artist, parts):
    """'Why am I seeing this?' in plain language."""
    reasons = [
        f"{artist['name']} is #{artist['rank'] + 1} in your Spotify top artists "
        f"(affinity {parts['affinity']:.2f} x {WEIGHTS['affinity']}).",
        f"The venue is {event['distance_miles']:.0f} mi away "
        f"(closeness {parts['closeness']:.2f} x {WEIGHTS['closeness']}).",
        f"It's {days_until(event['date'])} days from now "
        f"(soon-ness {parts['soonness']:.2f} x {WEIGHTS['soonness']}).",
    ]
    return reasons


def merge_sort(items, key):
    """Sort descending by key(item). Recursive: split, sort each half, merge."""
    if len(items) <= 1:          # base case: a list of 0 or 1 is already sorted
        return list(items)
    middle = len(items) // 2
    left = merge_sort(items[:middle], key)    # the function calls itself...
    right = merge_sort(items[middle:], key)   # ...on smaller problems
    merged = []
    i = j = 0
    while i < len(left) and j < len(right):
        if key(left[i]) >= key(right[j]):
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
    merged.extend(left[i:])
    merged.extend(right[j:])
    return merged


def rank_events(events, artists, radius_miles, today=None):
    """Attach scores + reasons to each event and return them best-first."""
    lookup = index_artists(artists)
    ranked = []
    for event in events:
        artist = lookup.get(normalize(event["artist"]))
        if artist is None:
            continue
        parts = score_event(event, artist, len(artists), radius_miles, today)
        ranked.append({**event, "score": parts,
                       "reasons": explain_score(event, artist, parts),
                       "image": artist.get("image")})
    return merge_sort(ranked, key=lambda e: e["score"]["total"])
