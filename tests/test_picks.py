from unittest import mock

import pytest

import app as encore_app
from encore import picks, spotify


@pytest.fixture
def client():
    encore_app.ARTISTS.clear()
    return encore_app.app.test_client()


def test_parse_names_splits_and_drops_repeats():
    assert picks.parse_names("Mitski\n Clairo , mitski\n\n,") == ["Mitski", "Clairo"]


def test_parse_names_keeps_names_with_commas():
    assert picks.parse_names("tyler, the creator, Mitski") == ["Tyler, the Creator", "Mitski"]


def test_parse_names_has_a_limit():
    assert len(picks.parse_names("\n".join(f"Band {i}" for i in range(50)))) == picks.MAX_PICKS


def test_typed_artists_are_the_ones_searched(client):
    assert client.post("/api/picks", json={"names": "Mitski\nClairo"}).status_code == 200
    assert client.get("/api/session").json["picked"]
    encore_app.ARTISTS.clear()   # like a fresh Vercel server: only the cookie is left
    with mock.patch.object(encore_app, "SEATGEEK_ID", "test"), \
         mock.patch.object(encore_app.seatgeek, "search_artist", return_value=[]) as search:
        body = client.get("/api/search?lat=40.7&lon=-74").get_data(as_text=True)
    assert "event: done" in body
    assert [call.args[0] for call in search.call_args_list] == ["Mitski", "Clairo"]


@pytest.mark.parametrize("body", [{"names": " , \n"}, {"names": 5}, ["x"], None])
def test_picks_need_at_least_one_name(client, body):
    assert client.post("/api/picks", json=body).status_code == 400


def test_uninvited_spotify_account_gets_an_honest_message(client):
    with client.session_transaction() as session:
        session["token"] = "t"
    with mock.patch.object(spotify.requests, "get", return_value=mock.Mock(status_code=403)):
        response = client.get("/api/artists")
    assert response.status_code == 403 and "invited" in response.json["error"]
    assert not client.get("/api/session").json["connected"]
