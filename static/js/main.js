// The flow: connect -> loading -> zip -> search -> results.
// The room fills the screen. After "Connect Spotify", a record sleeve comes off the shelf and
// floats to the middle; the questions are printed on it (the HTML #card fades in over it).

import { createScene } from "./scene.js";
import { genreFor, renderSticker } from "./stickers.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const scene = createScene($("stage"));
// The start screen is stacked (room on top, words underneath); every later step has the words
// on the left and the room on the right. Coming back from Spotify (?connected) skips the start.
document.body.classList.toggle("stacked", !/connected|artists/.test(location.search));

// Where the room goes: on the start screen, the space above the words; otherwise the CSS #frame box.
function roomBox() {
  const words = document.querySelector(".intro-inner").getBoundingClientRect();
  if (!document.body.classList.contains("stacked") || !words.height) return $("frame").getBoundingClientRect();
  const pad = Math.min(32, innerWidth * 0.04);
  return new DOMRect(pad, pad / 2, innerWidth - 2 * pad, Math.max(120, words.top - pad));
}
// The scene fits itself into that box.
const fitFrame = () => {
  scene.setFrame(roomBox());
  scene.setCard($("card").getBoundingClientRect());   // where the sleeve parks
};
fitFrame();
window.addEventListener("resize", () => fitFrame());
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

const state = { demo: false, picked: false, artists: [], count: 0, radius: 25 };

// Show one step's words. "zip" and "results" are printed on the sleeve card.
function show(step) {
  document.querySelectorAll("[data-step]").forEach((el) => { el.hidden = el.dataset.step !== step; });
  const stacked = step === "connect";
  if (stacked || document.body.classList.contains("stacked")) {
    document.body.classList.toggle("stacked", stacked);
    fitFrame();   // fit the room above the words, or move it back to the right column
  }
  const onCard = ["artists", "zip", "results"].includes(step);
  if (onCard) {
    $("card").style.backgroundImage = `url(${scene.art[step === "results" ? "back" : "front"]})`;
    // centered at first; later printed right on the cover standing beside the record player
    const b = scene.cardBox(), el = $("card");
    Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
    el.style.setProperty("--card", `${b.w}px`);   // the text scales with the card
    el.style.fontSize = "";                // fitCard() may have shrunk it for a long list
  }
  $("card").classList.toggle("on", onCard);
}
const CARD_FADE = 0.5;   // matches the .card opacity transition

// ---------------------------------------------------------------------------
// Step 1 — connect
// ---------------------------------------------------------------------------
// Hover the record: it turns, the ring fills over 3 seconds while "..." types three times,
// and when the ring is full it connects. Moving away resets it; a click connects at once.
const connect = $("connect"), dots = connect.querySelector(".dots");
const HOLD = 3000;
let holding = null;
connect.addEventListener("pointerenter", (e) => {
  if (e.pointerType !== "mouse") return;
  connect.classList.add("charging");
  const t0 = performance.now();
  holding = setInterval(() => {
    const t = performance.now() - t0;
    dots.textContent = ".".repeat(Math.floor(t / 250) % 4);   // "", ".", "..", "..." each second
    if (t >= HOLD) { clearInterval(holding); dots.textContent = "..."; location.href = connect.href; }
  }, 50);
});
connect.addEventListener("pointerleave", () => {
  clearInterval(holding);
  connect.classList.remove("charging");
  dots.textContent = "";
});
async function start() {
  await document.fonts.ready;
  const params = new URLSearchParams(location.search);
  const errors = {
    "no-spotify-keys": "Spotify keys aren't in .env yet — try the demo records, or see the README.",
    "login-failed": "Spotify login didn't finish. Try again?",
    "network": "Couldn't reach Spotify. Check your internet and try again.",
  };
  if (params.get("error")) {
    $("connect-error").textContent = errors[params.get("error")] || "Something went wrong.";
    $("connect-error").hidden = false;
  }
  history.replaceState(null, "", location.pathname);

  const session = await fetch("/api/session").then((r) => r.json());
  state.demo = session.demo;
  state.picked = Boolean(session.picked);
  if (session.connected) {
    $("logout").hidden = false;
    $("logout").textContent = session.demo ? "Example account · Leave" : session.picked ? "Start over" : "Log out";
    loading();
  } else if (params.has("artists")) {
    artistsStep();
  } else {
    show("connect");
  }
}

// ---------------------------------------------------------------------------
// Step 1b — no Spotify: type your favorite artists on the sleeve
// ---------------------------------------------------------------------------
async function artistsStep() {
  show("loading");
  $("logout").hidden = false;
  $("logout").textContent = "Start over";
  await scene.pullSleeve();
  show("artists");
  $("names").focus();
}
// (on the GitHub Pages copy this link leads to the full app instead)
if ($("pick").origin === location.origin) {
  $("pick").addEventListener("click", (e) => { e.preventDefault(); artistsStep(); });
}

$("artists-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fail = (msg) => { $("artists-error").textContent = msg; $("artists-error").hidden = !msg; };
  fail("");
  const res = await fetch("/api/picks", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ names: $("names").value }),
  }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!res || !res.ok) return fail(data.error || "Couldn't reach the app. Check your internet and try again.");
  state.picked = true;
  state.artists = data.artists;
  state.count = data.count;
  zipStep();
});

// ---------------------------------------------------------------------------
// Step 2 — loading: a sleeve comes off the shelf; its record peeks out and turns
// while Spotify answers
// ---------------------------------------------------------------------------
async function loading() {
  show("loading");
  const pulled = scene.pullSleeve().then(() => scene.peekRecord(true));
  const res = await fetch("/api/artists").catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  await pulled;
  if (!res || !res.ok) {
    await scene.peekRecord(false);
    await scene.dropSleeve();
    $("logout").hidden = true;
    show("connect");
    scene.goTo("room", 2.8);
    $("connect-error").textContent = data.error || "Couldn't reach the app. Is it still running?";
    $("connect-error").hidden = false;
    return;
  }
  state.artists = data.artists;
  state.count = data.count;
  await scene.peekRecord(false);
  zipStep();
}

// ---------------------------------------------------------------------------
// Step 3 — zip code (the finite automaton, mirrored live in the browser)
// ---------------------------------------------------------------------------
function zipState(text) {
  let s = 0;
  for (const c of text) {
    const digit = /\d/.test(c);
    if (digit && s < 5) s++;
    else if (c === "-" && s === 5) s = 6;
    else if (digit && s >= 6 && s < 10) s++;
    else return null;
  }
  return s;
}

function zipStep() {
  show("zip");
  $("zip").focus();
}

function zipError(msg) {
  $("zip-error").textContent = msg;
  $("zip-error").hidden = !msg;
}

$("zip-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  zipError("");
  const zip = $("zip").value.trim();
  const s = zipState(zip);
  if (s !== 5 && s !== 10) return zipError("Try a zip like 10011 or 10011-1234.");
  const res = await fetch(`/api/zip/${encodeURIComponent(zip)}`);
  const place = await res.json();
  if (!res.ok) return zipError(place.error);
  search(place.lat, place.lon, place.label);
});

$("geo").addEventListener("click", () => {
  zipError("");
  if (!navigator.geolocation) return zipError("Your browser can't share location — type a zip.");
  $("geo").textContent = "Finding you…";
  navigator.geolocation.getCurrentPosition(
    (pos) => search(pos.coords.latitude, pos.coords.longitude, "your location"),
    () => { $("geo").textContent = "Use my location"; zipError("Location is off — type a zip instead."); },
    { timeout: 10000, maximumAge: 600000 },
  );
});

// ---------------------------------------------------------------------------
// Step 4 — search (record goes on the turntable while SeatGeek is searched)
// ---------------------------------------------------------------------------
async function search(lat, lon, label) {
  show("search");
  $("geo").textContent = "Use my location";
  scene.clearStickers();
  await wait(CARD_FADE);              // let the card fade off the sleeve before it moves

  const needle = scene.playRecord(state.artists[0]?.name || "Encore");

  const shows = await new Promise((resolve, reject) => {
    const src = new EventSource(`/api/search?lat=${lat}&lon=${lon}&radius=${state.radius}`);
    src.addEventListener("done", (ev) => { src.close(); resolve(JSON.parse(ev.data).shows); });
    src.addEventListener("fail", (ev) => { src.close(); reject(new Error(JSON.parse(ev.data).error)); });
    src.onerror = () => { src.close(); reject(new Error("Lost connection to the app. Is it still running?")); };
  }).catch((err) => err);

  await needle;                       // let the record land before the results
  if (shows instanceof Error) {
    await scene.sleeveToCard("front");
    show("zip");
    zipError(shows.message);
    return;
  }
  results(shows);
}

// ---------------------------------------------------------------------------
// Step 5 — results on the cover, each artist with its genre sticker
// ---------------------------------------------------------------------------
async function results(shows) {
  $("results-title").textContent = shows.length ? "Playing near you" : "Quiet night nearby";
  const list = $("shows");
  list.innerHTML = shows.length ? "" : `<li class="empty">${state.picked ? "None of those artists" : "None of your top artists"} are playing that close. Try another zip.</li>`;

  // One row per artist + venue (best match first), its dates together: "Dec 26 & 27".
  const rows = [];
  for (const s of shows) {
    const row = rows.find((r) => r.artist === s.artist && r.venue === s.venue);
    if (row) row.dates.push(s.date);
    else rows.push({ artist: s.artist, venue: s.venue, miles: s.distance_miles, url: s.url, genres: s.genres, dates: [s.date] });
  }
  const artists = [...new Set(rows.map((r) => r.artist))];
  rows.forEach((r, i) => {
    const li = document.createElement("li");
    li.style.animationDelay = `${i * 0.06}s`;
    const inner = `<span class="text"><span class="name">${esc(r.artist)}${r.url ? "<i>↗</i>" : ""}</span>
      <span class="meta">${datesLabel(r.dates)} · ${esc(r.venue)} · ${Math.round(r.miles)} mi</span></span>`;
    li.innerHTML = r.url
      ? `<a class="show" href="${esc(r.url)}" target="_blank" rel="noopener">${inner}</a>`
      : `<div class="show">${inner}</div>`;
    // the artist's genre sticker on the left (same artist, same sticker)
    const seed = artists.indexOf(r.artist) + 1;
    const sticker = renderSticker({ genre: genreFor(r.genres), text: r.artist, seed, size: 160 });
    sticker.className = "sticker";
    sticker.style.setProperty("--tilt", `${((seed * 37) % 17) - 8}deg`);
    li.firstElementChild.prepend(sticker);
    list.append(li);
  });

  if (shows[0]) scene.setLabel(shows[0].artist);
  await wait(0.6);
  await scene.sleeveToCard("back");    // the shows appear right on the cover standing beside the record player
  show("results");
  fitCard();
}

// "Dec 26", "Dec 26 & 27", "Dec 30 & Jan 2"
function datesLabel(isoDates) {
  const ds = [...new Set(isoDates)].sort().map((d) => new Date(`${d}T12:00:00`));
  const month = (d) => d.toLocaleDateString("en-US", { month: "short" });
  return ds.map((d, i) => (i && month(d) === month(ds[i - 1]) ? `${d.getDate()}` : `${month(d)} ${d.getDate()}`)).join(" & ");
}

// Every show on the cover, no scrolling: shrink the card's type until the list fits.
// On phones that would be unreadable, so the type stops at 15px and the list scrolls.
function fitCard() {
  const card = $("card"), list = $("shows"), smallest = innerWidth <= 600 ? 15 : 7;
  let size = parseFloat(getComputedStyle(card).fontSize);
  while (list.scrollHeight > list.clientHeight + 1 && size > smallest) {
    size -= 0.5;
    card.style.fontSize = `${size}px`;
  }
}

$("again").addEventListener("click", async () => {
  show("flip");
  await wait(CARD_FADE);
  await scene.flipCard("front");
  zipStep();
});

start();
