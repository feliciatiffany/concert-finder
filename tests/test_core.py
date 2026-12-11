import random
from datetime import date, timedelta

from encore import eliza, markov
from encore.automata import APP_FLOW, is_valid_zip, run_machine
from encore.ranking import merge_sort, normalize, rank_events


# --- Automata ---------------------------------------------------------------

def test_zip_dfa_accepts_valid():
    assert is_valid_zip("10011")
    assert is_valid_zip("10011-1234")


def test_zip_dfa_rejects_invalid():
    for bad in ["", "1001", "100111", "10011-", "10011-12", "abcde", "10 011"]:
        assert not is_valid_zip(bad), bad


def test_app_flow_happy_path_is_accepted():
    state, accepted = run_machine(APP_FLOW, ["login", "set_location", "search"])
    assert state == "RESULTS" and accepted


def test_app_flow_cannot_search_before_login():
    state, accepted = run_machine(APP_FLOW, ["search"])
    assert state is None and not accepted


# --- Ranking ----------------------------------------------------------------

def test_normalize_strips_symbols():
    assert normalize("Beyoncé") == "beyonce"
    assert normalize("The National") == "national"
    assert normalize("MØ") == "mo"
    assert normalize("Simon & Garfunkel") == "simon and garfunkel"


def test_merge_sort_descending_matches_builtin():
    nums = [random.random() for _ in range(57)]
    assert merge_sort(nums, key=lambda x: x) == sorted(nums, reverse=True)


def test_rank_prefers_favorite_artist():
    today = date(2026, 12, 11)
    when = (today + timedelta(days=30)).isoformat()
    artists = [{"name": "Mitski", "rank": 0}, {"name": "Clairo", "rank": 9}]
    events = [
        {"id": "a", "artist": "Clairo", "date": when, "venue": "X", "distance_miles": 5},
        {"id": "b", "artist": "Mitski", "date": when, "venue": "Y", "distance_miles": 5},
        {"id": "c", "artist": "Nobody I Know", "date": when, "venue": "Z", "distance_miles": 1},
    ]
    ranked = rank_events(events, artists, radius_miles=50, today=today)
    assert [e["artist"] for e in ranked] == ["Mitski", "Clairo"]
    assert len(ranked[0]["reasons"]) == 3


# --- Markov -----------------------------------------------------------------

def test_markov_only_uses_seen_transitions():
    lines = ["motion sickness", "washing machine heart"]
    chain = markov.build_chain(lines)
    out = markov.generate(chain, random.Random(1)).split()
    words = {w for line in lines for w in line.split()}
    assert out and set(out) <= words


# --- ELIZA ------------------------------------------------------------------

EVENTS = [{"artist": "Mitski", "date": "2026-12-20", "venue": "Radio City", "distance_miles": 1.2}]


def test_eliza_answers_when_playing():
    assert "Radio City" in eliza.respond("When is Mitski playing?", EVENTS)


def test_eliza_reflects_feelings():
    reply = eliza.respond("I feel like nobody gets my taste", EVENTS)
    assert "you feel like nobody gets your taste" in reply.lower()


def test_eliza_unknown_artist():
    assert "don't see" in eliza.respond("is Radiohead playing", EVENTS)
