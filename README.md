# Concert is like a record room

**[Open the live demo](https://feliciatiffany.github.io/concert-finder/)** (an example account with made-up New York shows)

**[Open the full app](https://concert-finder-beta.vercel.app)** (type your favorite artists, or connect Spotify if I've invited you)

My vinyl collection is all the memories I have from concerts. Each record is one night: the crowd, the song everyone sang back, the walk home with my ears still ringing. The DJ or the artist is the record player, the thing that makes a memory play again. Every time I finish a concert, that record moves a little closer to the player because I keep playing it, and the ones I love most never really go back on the shelf. So maybe a record room is what my memory of concerts looks like: a wall of nights I've kept, and one turntable waiting for the next one.

Connect your Spotify and see which of your artists are playing near you.

A final project for my machine intelligence class, built in Python with Flask and a 3D record room in the browser.

## Reflection

**Did building these simple systems change your thinking about the relationship between computation and intelligence?**

I tried to build the backend in Python using the things we learned in class. The zip code is checked by a finite automaton, one small universal machine runs both that check and the app's steps, the shows are sorted with a recursive merge sort, and the ranking is a weighted score I wrote out in the open after reading O'Neil, so you can see why each show lands where it does. For the frontend I wanted it to be actually usable, so I designed it the way I wanted it to look: a small record room where your record goes on the turntable while it searches. I got help from AI, and computation is something it's really good at. Honestly, I can't beat it there. The hard part was teaching it how to make the experience feel close, and how to show the way I love concerts and the way I see them. That part is hard to explain in a computational way, so I could only build it myself, part by part. Even in the computation part, it needed me to explain each step and how I wanted it to be. Building this made me think a machine can follow every rule perfectly, but the reason behind the rules still has to come from someone who cares, a bit like the Chinese Room.

## How it works

1. Connect Spotify. The app reads your top artists.
2. Type your zip code.
3. A record goes on the turntable while it searches SeatGeek for your artists' shows nearby.
4. The shows appear on the record sleeve, and a sticker for each artist lands on the record player.

## What I used from class

| Class idea | Where it is |
| --- | --- |
| Finite automata | the zip code check (`encore/automata.py`) |
| Universal machine | one `run_machine()` runs the zip check and the app's steps |
| Lists, loops, dictionaries, functions | everywhere, mainly `encore/ranking.py` |
| Recursion | merge sort for the shows, and reading Spotify page by page |
| The Chinese Room | matching artist names by symbols, without knowing who they are |
| Markov chains | a tagline maker from song titles (`encore/markov.py`, tested, not in the page yet) |
| ELIZA | a small pattern-matching chatbot (`encore/eliza.py`, tested, not in the page yet) |
| Algorithms and bias | the ranking weights are written out, so you can see the choices |

## Run it

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5173. Without Spotify keys it uses an example account, so the whole flow still works. To use your own, copy `.env.example` to `.env` and add your Spotify and SeatGeek keys. [HOW_IT_WORKS.md](HOW_IT_WORKS.md) has the step-by-step.

There is also a terminal version: `python cli.py`.
