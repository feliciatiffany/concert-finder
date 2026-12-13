# Encore 🎟️

**Connect your Spotify, see which of your artists are playing near you — and why the app ranked them that way.**

A Python + Flask final project that turns the course's ideas (automata, universal machines,
recursion, ELIZA, the Chinese Room, Markov chains, algorithmic bias) into working parts of a real app.
The full lesson-to-code map is in **[PLAN.md](PLAN.md)**.

## Features

- **Spotify login** → reads your top 50 artists and top tracks
- **Location** by zip (validated by a finite automaton you can watch change state as you type) or GPS
- **Concert search** via Ticketmaster, within 10–100 miles
- **Transparent ranking**: a visible formula + hand-written recursive merge sort, with *"Why am I seeing this?"* on every show
- **Love vs. distance chart** (matplotlib)
- **Markov tagline** generated from your track titles
- **ELIZA-style concert buddy** — "when is Mitski playing?"
- **Bias panel** listing what the model gets wrong and which artists it couldn't find
- **Demo mode** — runs with no API keys (great for presenting)

## Simple terminal version

```bash
python cli.py
```

It opens Spotify login in your browser, asks for your zip code and how many miles, then prints
which of your top artists are playing nearby (from SeatGeek), best match first, with ticket links.

**How it works, step by step:** see [HOW_IT_WORKS.md](HOW_IT_WORKS.md).

### Get your keys

1. **Spotify** — go to https://developer.spotify.com/dashboard → **Create app**.
   - Redirect URI: `http://127.0.0.1:5173/callback`
   - Tick **Web API**, save.
   - Open **Settings** → copy **Client ID** and **Client secret** into `.env`.
   - Under **User Management**, add the email of your Spotify account.
2. **SeatGeek** — sign in at https://seatgeek.com → go to https://seatgeek.com/account/develop →
   **Create an App** → copy the **Client ID** into `.env` as `SEATGEEK_CLIENT_ID`.
   (Ticketmaster's developer sign-up is for businesses only, so the terminal version uses SeatGeek.)

## Run the web version

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5173** and click **Try the demo**.

### Use your real Spotify

1. Copy `.env.example` to `.env`.
2. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) → **Create app** → add Redirect URI
   `http://127.0.0.1:5173/callback` → paste Client ID + Secret into `.env`.
   (Apps in development mode only work for accounts you add under **User Management**.)
3. [Ticketmaster Developer](https://developer.ticketmaster.com) → **My Apps** → paste the Consumer Key as `TICKETMASTER_API_KEY`.
4. Restart `python app.py` and click **Connect Spotify**.

## Tests

```bash
pytest
```

## Project layout

```
app.py                  Flask routes, driven by the APP_FLOW state machine
encore/automata.py      zip DFA, app state machine, universal run_machine()
encore/ranking.py       normalize (Chinese Room), scoring, recursive merge_sort
encore/spotify.py       OAuth + recursive pagination
encore/concerts.py      Ticketmaster search, zip geocoding
encore/markov.py        Markov chain taglines
encore/eliza.py         pattern-matching chatbot
encore/chart.py         matplotlib scatter plot
encore/demo.py          offline sample data
tests/                  pytest suite
```
