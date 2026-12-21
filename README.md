# Encore 🎟️

**Connect your Spotify, see which of your artists are playing near you — and why the app ranked them that way.**

A Python + Flask final project that turns the course's ideas (automata, universal machines,
recursion, ELIZA, the Chinese Room, Markov chains, algorithmic bias) into working parts of a real app.
My reflection on computation and intelligence is in **[REFLECTION.md](REFLECTION.md)**.

## Features

- **Spotify login** → reads your top 50 artists and top tracks
- **Location** by zip (validated by a finite automaton you can watch change state as you type) or GPS
- **Concert search** via SeatGeek, within 10–100 miles
- **Transparent ranking**: a visible formula + hand-written recursive merge sort, with *"Why am I seeing this?"* on every show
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
   (Ticketmaster's developer sign-up is for businesses only, so Encore uses SeatGeek.)

## Run the web version

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5173** and click **Connect Spotify**. If Spotify can't be reached (or its keys aren't in `.env`),
you get an example account instead, so the whole flow still works.

### Use your real Spotify

1. Copy `.env.example` to `.env`.
2. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) → **Create app** → add Redirect URI
   `http://127.0.0.1:5173/callback` → paste Client ID + Secret into `.env`.
   (Apps in development mode only work for accounts you add under **User Management**.)
3. Add your SeatGeek Client ID as `SEATGEEK_CLIENT_ID` (see **Get your keys** above).
4. Restart `python app.py` and click **Connect Spotify**.

## Deploy to Vercel

Vercel runs `app.py` as a Flask app (no config needed; `.vercelignore` keeps `.env` out).

1. On https://vercel.com/new import the GitHub repo, or run `npx vercel` in this folder.
2. In the project's **Settings → Environment Variables** add `FLASK_SECRET_KEY` (any long random string; without
   it logins don't survive between requests), plus `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`,
   `SEATGEEK_CLIENT_ID`, and `SPOTIFY_REDIRECT_URI=https://<your-app>.vercel.app/callback`.
3. Add that same callback address in the Spotify dashboard under **Redirect URIs**, then redeploy.

Without the Spotify keys the site still works with the example account.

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
encore/concerts.py      zip geocoding
encore/seatgeek.py      SeatGeek concert search
encore/markov.py        Markov chain taglines
encore/eliza.py         pattern-matching chatbot
encore/demo.py          offline sample data
tests/                  pytest suite
```
