# Presentation notes — Concert Finder (~5 min)

## 1. The idea (30 sec)
- "I always find out my favorite artist played nearby *after* the show."
- Concert Finder reads my Spotify, then tells me who's playing near me.

## 2. Live demo (1.5 min)
- Run `python cli.py` in the terminal.
- Spotify login opens → comes back: *"Got your top 150 artists."*
- Type a zip code → type miles → it searches artist by artist.
- Show the ranked list with ticket links.
- **Backup:** if Wi-Fi fails, show a screenshot of a finished run.

## 3. How it works (1 min)
Spotify → my top artists → SeatGeek → shows near me → score → sort → print.

## 4. What I used from class (1.5 min)
| Lesson | In my app |
|---|---|
| Finite automata | Checks the zip code, one character at a time |
| Loops, lists, functions | Loops over my top 25 artists |
| Dictionaries | Every concert is a dictionary |
| Recursion | Loads Spotify pages; merge sort ranks the shows |
| Chinese Room | Matches artist names as letters, without understanding them |
| Algorithms & bias (O'Neil) | My score is a choice I made, not a neutral truth |

## 5. Bias & limits (30 sec)
- Score = 60% how much I listen + 25% how close + 15% how soon. **I picked those numbers.**
- Spotify favors what I played recently.
- SeatGeek misses small DIY shows — so indie artists look like they "never tour".
- Ticketmaster's API is now business-only, so I switched to SeatGeek.

## 6. Close (15 sec)
- "Code is on GitHub: **github.com/feliciatiffany/concert-finder**."
- Questions?

---

**Before you present:** run it once at home, keep the terminal open in the project folder,
and take a screenshot of the results as a backup.
