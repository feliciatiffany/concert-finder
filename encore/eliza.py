"""An ELIZA-style concert buddy.

Lesson 11/06 (Turing, "Can machines think?" + the ELIZA notebooks):
a list of (pattern, response) rules plus pronoun reflection. It *looks*
like it understands your question; it's matching text and filling slots.
"""

import random
import re

from .ranking import normalize

REFLECTIONS = {
    "i": "you", "me": "you", "my": "your", "am": "are", "i'm": "you're",
    "you": "I", "your": "my", "myself": "yourself",
}

FALLBACKS = [
    "Please go on.",
    "Tell me more about the music you like.",
    "How does that make you feel about live shows?",
    "Try asking: when is <artist> playing?",
]


def reflect(fragment):
    return " ".join(REFLECTIONS.get(w, w) for w in fragment.lower().split())


def _find_shows(name, events):
    target = normalize(name)
    return [e for e in events if normalize(e["artist"]) == target]


def _describe(show):
    return f"{show['date']} at {show['venue']} ({show['distance_miles']:.0f} mi)"


def _when_playing(match, events):
    name = match.group(1).strip(" ?")
    shows = _find_shows(name, events)
    if not shows:
        return f"I don't see {name} near you. Does {name} mean a lot to you?"
    listing = "; ".join(_describe(s) for s in shows[:3])
    return f"{shows[0]['artist']}: {listing}."


def _whats_soon(match, events):
    if not events:
        return "Nothing nearby yet. What would you do with a free night?"
    soonest = min(events, key=lambda e: e["date"])
    return f"Soonest one: {soonest['artist']}, {_describe(soonest)}."


def _best(match, events):
    if not events:
        return "I can't pick without shows. Who do you wish was touring?"
    top = events[0]  # events arrive already ranked
    return f"By my formula, {top['artist']} — {_describe(top)}. But it's my formula, not yours."


def _feeling(match, events):
    feeling = reflect(match.group(1))
    if events:
        return f"Why do you feel {feeling}? Maybe {events[0]['artist']} live would help."
    return f"Why do you feel {feeling}?"


# Order matters: the first rule whose pattern matches wins.
RULES = [
    (r"(?:when|where) (?:is|are|does|do) (.+?) (?:play|playing|perform|performing|touring|on)\b", _when_playing),
    (r"(?:is|are|does|do) (.+?) (?:play|playing|come|coming|tour|touring)\b", _when_playing),
    (r"\b(?:soon|soonest|next|this week)\b", _whats_soon),
    (r"\b(?:best|should i (?:go|see)|recommend)\b", _best),
    (r"\bi(?: feel| am|'m) (.+)", _feeling),
]


def respond(message, events, rng=None):
    rng = rng or random.Random()
    text = message.lower().strip()
    for pattern, handler in RULES:
        match = re.search(pattern, text)
        if match:
            return handler(match, events)
    return rng.choice(FALLBACKS)
