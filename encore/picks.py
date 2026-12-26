"""Artists a visitor types in, so people can use the app without Spotify."""

import re

from .ranking import normalize

MAX_PICKS = 10
MAX_NAME = 60
# Names with a comma inside: keep them whole when we split on commas.
COMMA_NAMES = ["Tyler, the Creator", "Earth, Wind & Fire", "Crosby, Stills & Nash",
               "Emerson, Lake & Palmer", "Peter, Paul and Mary"]


def parse_names(text):
    """'Mitski\\nClairo, mitski' -> ['Mitski', 'Clairo']: one per line or comma, no repeats."""
    for name in COMMA_NAMES:
        text = re.sub(re.escape(name), name.replace(",", "\0"), text, flags=re.IGNORECASE)
    names, seen = [], set()
    for piece in re.split(r"[,\n]", text):
        name = " ".join(piece.replace("\0", ",").split())[:MAX_NAME]
        key = normalize(name)
        if key and key not in seen:
            seen.add(key)
            names.append(name)
    return names[:MAX_PICKS]


def artists(names):
    """Same shape as Spotify's list; the first name typed is the favorite."""
    return [{"name": name, "rank": i, "image": None, "genres": []} for i, name in enumerate(names)]
