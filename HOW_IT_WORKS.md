# How it works

Run `python cli.py` and this happens:

1. **Keys** — reads your Spotify and SeatGeek keys from `.env`.
2. **Spotify login** — opens your browser, you agree, Spotify sends you back to the app.
3. **Top artists** — gets your top artists from Spotify, page by page (recursion).
4. **Zip code** — a finite automaton checks it's a real zip format (`10011` or `10011-1234`).
5. **Miles** — how far you'll travel (default 25).
6. **Search** — loops over your top 25 artists and asks SeatGeek for shows near you.
7. **Match** — keeps only exact name matches (matching letters, not meaning).
8. **Rank** — scores each show, then sorts with a recursive merge sort:
   `score = 0.60 × how much you listen + 0.25 × how close + 0.15 × how soon`
9. **Print** — date, artist, venue, miles, ticket link.

## Files

| File | Job |
|------|-----|
| `cli.py` | Runs the steps above |
| `encore/spotify.py` | Spotify login + top artists |
| `encore/seatgeek.py` | Concert search |
| `encore/automata.py` | Zip automaton |
| `encore/ranking.py` | Matching, scoring, sorting |

## Limits

- Spotify favors what you played **recently**.
- SeatGeek misses small DIY shows.
- Only your top 25 artists are searched.
