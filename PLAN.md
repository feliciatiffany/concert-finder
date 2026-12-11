# Encore — Plan

**Goal:** Connect your Spotify, find which of *your* artists are playing near you, and explain
honestly how the app decided what to show you.

Built in Python (the course language) with Flask, so every lesson shows up as real, runnable code
instead of a slide.

---

## 1. How it works (the pipeline)

```
 Spotify login ─► your top artists & tracks ─► your location (zip or GPS)
        │                                              │
        └──────────► search Ticketmaster per artist ◄──┘
                              │
             match names (symbols, not meaning)
                              │
         score + recursive merge sort + "why this?"
                              │
   results page · affinity/distance chart · Markov tagline · ELIZA-style bot
```

## 2. Lesson → feature map

| Week | Lesson | Where it lives in Encore |
|------|--------|--------------------------|
| 09/04 | Rules, symbols, finite automata | `encore/automata.py` — a DFA that validates zip codes (`10011`, `10011-1234`) before we call any API. Rejects input it can't recognize, like a real FA has no memory. |
| 09/11 | Turing machines | `encore/automata.py` — the app's **flow** is a state machine: `START → AUTHED → LOCATED → RESULTS`. Each route checks the current state + a transition table before it runs. |
| 09/18 | Encodings & the universal machine | One function, `run_machine(table, symbols)`, runs *any* machine described as data (a dict). The zip DFA and the app-flow machine are both just encodings fed to the same universal runner. |
| 09/25 | Naming & reference, flow control | Clear names (`affinity`, `distance_miles`, `days_away`), `if/elif` guards for missing keys / failed API calls. |
| 10/02 | Abstraction, loops, lists | Loop over top artists, build lists of events, slice the top N, `in` checks for duplicates. |
| 10/09 | Functions as verbs | Every step is a verb: `fetch_top_artists`, `find_events`, `score_event`, `explain_score`. |
| 10/16 | Dictionaries & structured data | Normalized-name → artist dict for O(1) matching; each concert is a dict; the machines are dicts. |
| 10/23 | Recursion & self-reference | `merge_sort` (recursive, hand-written) ranks concerts; `fetch_all_pages` recursively follows Spotify's `next` links. |
| 11/06 | Can machines think? / ELIZA | `encore/eliza.py` — a pattern-matching "concert buddy": *"when is Mitski playing?"*, *"I feel tired"* → reflected ELIZA-style replies grounded in your results. |
| 11/13 | Chinese Room + data/plot notebooks | Name matching (`normalize`) shuffles symbols with zero understanding — "The National" ≠ a national anthem. The chart (matplotlib) plots affinity vs distance, like the plot notebook. |
| 11/20 | Statistical models & meaning (Parrish) | `encore/markov.py` — a word-level Markov chain trained on your top track titles writes a fake "tour tagline". Statistically plausible, meaning-free — Parrish's point, on screen. |
| 12/04 | Algorithms, values & bias (O'Neil) | The score is a transparent formula with visible weights; every card has **"Why am I seeing this?"**; the page names known biases (see §4). |

## 3. Build steps

1. **Core logic, no internet** — automata, ranking + merge sort, Markov, ELIZA. Unit-tested with pytest.
2. **APIs** — Spotify OAuth (Authorization Code flow), top artists/tracks; Ticketmaster Discovery API
   per-artist search with a radius; zip → lat/long via zippopotam.us (no key).
3. **Flask app** — pages: home → connect Spotify → location → results → chat.
4. **Demo mode** — sample artists + concerts so it runs in class with no keys and no Wi-Fi drama.
5. **Polish** — chart, "why this?" explanations, bias notes, README with setup.
6. **Present (12/11)** — live demo in demo mode, then show the lesson map above.

## 4. Values & bias (the O'Neil section)

The ranking is a model, so it encodes choices:

- **Score = 0.6 × affinity + 0.25 × closeness + 0.15 × soon-ness.** Weights are mine, not neutral.
  Change them in `encore/ranking.py` and the "best" concert changes.
- **Spotify "top artists" over-weights what you played lately** and what you play on Spotify — not
  the vinyl you love or the band you saw last year.
- **Ticketmaster coverage skews big**: large venues and major markets. DIY, small-room, and
  non-Ticketmaster shows are invisible, so indie and local artists look like they "never tour".
- **Exact-name matching fails people**: accents, renamed artists, and common names cause misses or
  false matches. We normalize, but a symbol match isn't understanding (Chinese Room).
- **Mitigation**: show the formula, show the reasons, never hide unmatched artists — we list who we
  *couldn't* find so the gap is visible.

## 5. Stretch ideas

- Add Bandsintown / venue calendars to reduce the big-venue bias.
- Let users drag the weight sliders and watch the ranking change (makes bias tangible).
- Email/calendar export for a chosen show.
