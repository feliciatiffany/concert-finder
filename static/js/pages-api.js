// Only used by the GitHub Pages copy (see build_site.py). Pages can't run Python, so this answers
// the page's /api/ calls in the browser with the example account from encore/demo.py.
const connected = new URLSearchParams(location.search).has("connected");
const data = await fetch("example.json").then((r) => r.json());

const json = (body) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
const realFetch = window.fetch.bind(window);
window.fetch = async (url, options) => {
  const path = String(url);
  if (path === "/api/session") return json({ connected, demo: connected, spotify_ready: false });
  if (path === "/api/artists") return json({ count: data.artists.length, artists: data.artists });
  if (path.startsWith("/api/zip/")) return json(data.home);   // the example shows are all in New York
  return realFetch(url, options);
};

// "in 9 days" -> a local YYYY-MM-DD, so the example never goes out of date
function dateIn(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

// stands in for the search stream: sends the ranked shows after a short search
window.EventSource = class extends EventTarget {
  constructor() {
    super();
    const shows = data.shows.map(({ days, ...show }) => ({ ...show, date: dateIn(days) }));
    this.timer = setTimeout(() => this.dispatchEvent(new MessageEvent("done", { data: JSON.stringify({ shows }) })), 2000);
  }
  close() { clearTimeout(this.timer); }
};

await import("./main.js");
