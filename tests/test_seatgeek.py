from unittest import mock

import pytest

from encore import seatgeek

NYC = (40.7359, -73.9975)


def fake_response(status=200, events=None):
    response = mock.Mock(status_code=status)
    response.json.return_value = {"events": events or []}
    return response


def sg_event(performer, lat="40.7193", lon="-73.9387", event_id=1):
    return {
        "id": event_id, "title": f"{performer} live", "url": "https://seatgeek.com/x",
        "datetime_local": "2027-01-15T20:00:00",
        "performers": [{"name": performer}],
        "venue": {"name": "Brooklyn Steel", "city": "Brooklyn", "location": {"lat": lat, "lon": lon}},
    }


def test_keeps_exact_name_matches_only():
    events = [sg_event("Mitski", event_id=1), sg_event("Mitski Tribute Band", event_id=2)]
    with mock.patch.object(seatgeek.requests, "get", return_value=fake_response(events=events)):
        found = seatgeek.search_artist("Mitski", *NYC, 25, "id")
    assert [e["id"] for e in found] == [1]
    assert found[0]["date"] == "2027-01-15"
    assert found[0]["venue"] == "Brooklyn Steel"
    assert 2 < found[0]["distance_miles"] < 4


def test_drops_events_outside_radius():
    far = sg_event("Mitski", lat="34.05", lon="-118.24")   # Los Angeles
    with mock.patch.object(seatgeek.requests, "get", return_value=fake_response(events=[far])):
        assert seatgeek.search_artist("Mitski", *NYC, 25, "id") == []


def test_bad_client_id_raises():
    with mock.patch.object(seatgeek.requests, "get", return_value=fake_response(status=403)):
        with pytest.raises(PermissionError):
            seatgeek.search_artist("Mitski", *NYC, 25, "bad")
