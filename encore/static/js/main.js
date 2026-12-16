// The flow: connect -> loading -> zip -> search -> results.
// The room fills the screen. After "Connect Spotify", a record sleeve comes off the shelf and
// floats to the middle; the questions are printed on it (the HTML #card fades in over it).

import { createScene } from "./scene.js";
import { genreFor, renderSticker } from "./stickers.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const scene = createScene($("stage"));
// The CSS grid decides where the room goes; the scene fits itself into that box.
const fitFrame = () => {
  scene.setFrame($("frame").getBoundingClientRect());
  scene.setCard($("card").getBoundingClientRect());   // where the sleeve parks
};
fitFrame();
window.addEventListener("resize", () => fitFrame());
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

const state = { demo: false, artists: [], count: 0, radius: 25 };

// Show one step's words. "zip" and "results" are printed on the sleeve card.
function show(step) {
  document.querySelectorAll("[data-step]").forEach((el) => { el.hidden = el.dataset.step !== step; });
  const onCard = step === "zip" || step === "results";
  if (onCard) $("card").style.backgroundImage = `url(${scene.art[step === "zip" ? "front" : "back"]})`;
  $("card").classList.toggle("on", onCard);
}
const CARD_FADE = 0.5;   // matches the .card opacity transition

// ---------------------------------------------------------------------------
// Step 1 — connect
// ---------------------------------------------------------------------------
// Hover the record: it turns, the ring fills over 5 seconds while "..." types five times,
// and when the ring is full it connects. Moving away resets it; a click connects at once.
const connect = $("connect"), dots = connect.querySelector(".dots");
const HOLD = 5000;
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
  history.replaceState(null, "", "/");

  const session = await fetch("/api/session").then((r) => r.json());
  state.demo = session.demo;
  if (session.connected) {
    $("logout").hidden = false;
    $("logout").textContent = session.demo ? "Leave demo" : "Log out";
    loading();
  } else {
    show("connect");
  }
}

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
// Step 5 — results + genre stickers on the turntable
// ---------------------------------------------------------------------------
async function results(shows) {
  $("results-title").textContent = shows.length ? "Playing near you" : "Quiet night nearby";
  const list = $("shows");
  list.innerHTML = shows.length ? "" : `<li class="empty">None of your top artists are playing that close. Try another zip.</li>`;
  shows.forEach((s, i) => {
    const li = document.createElement("li");
    li.style.animationDelay = `${i * 0.06}s`;
    const date = `${s.date.slice(5, 7)}-${s.date.slice(8, 10)}-${s.date.slice(0, 4)}`;   // MM-DD-YYYY
    const inner = `<span class="name">${esc(s.artist)}${s.url ? "<i>↗</i>" : ""}</span>
      <span class="meta">${date} · ${esc(s.venue)} · ${Math.round(s.distance_miles)} mi</span>`;
    li.innerHTML = s.url
      ? `<a class="show" href="${esc(s.url)}" target="_blank" rel="noopener">${inner}</a>`
      : `<div class="show">${inner}</div>`;
    list.append(li);
  });

  // One sticker per artist with a show (or your top artists if nothing was found).
  const seen = new Set();
  const people = [];
  for (const s of shows) if (!seen.has(s.artist)) { seen.add(s.artist); people.push({ name: s.artist, genres: s.genres }); }
  if (!people.length) for (const a of state.artists.slice(0, 6)) people.push({ name: a.name, genres: a.genres });
  const canvases = people.map((p, i) => renderSticker({ genre: genreFor(p.genres), text: p.name, seed: i + 1, size: 384 }));
  if (shows[0]) scene.setLabel(shows[0].artist);
  // stickers land on the turntable, then the sleeve comes back showing its back: the shows
  await scene.addStickers(canvases);   // the camera is already looking down on the record player
  await wait(0.8);
  await scene.sleeveToCard("back");
  show("results");
}

$("again").addEventListener("click", async () => {
  show("flip");
  await wait(CARD_FADE);
  scene.goTo("room", 2.6);
  await scene.flipCard("front");
  zipStep();
});

start();
