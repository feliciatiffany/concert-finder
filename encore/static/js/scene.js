// The listening room: an isometric cut-away of a Shōwa-era Japanese listening room
// (an eight-mat tatami room with bengara-red walls, like a 1970s jazz kissa at home).
// Left wall: a floor-to-ceiling record shelf with shōji doors. Back wall: your records, hung up.
// Everything is modelled in code; only the album covers on the wall are images.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// ---------------------------------------------------------------------------
// Layout, in metres. The room is a 6 × 6 box cut open on the two front sides.
// ---------------------------------------------------------------------------
const ROOM = { w: 3.6, d: 3.6, h: 3.25, wall: 0.14, slab: 0.24 };
const X0 = -ROOM.w / 2;   // inside face of the left wall (records shelf)
const Z0 = -ROOM.d / 2;   // inside face of the back wall (records hung up)
const SHELF = { cols: 8, rows: 6, cellW: 0.42, cellH: 0.38, depth: 0.36, kick: 0.08, cab: 0.5, t: 0.024 };
const STATION = { x: 0.13, z: Z0 + 0.36, top: 0.785 };   // listening console against the record wall; its front faces +z
const DECK_AT = 0;         // turntable sits in the middle of the console
const DS = 1.6;            // the turntable is the hero: drawn larger than life
const DECK_TOP = 0.105;    // height of the turntable's top plate
const PLATTER = { x: -0.07, r: 0.15 };
const ARM = { x: 0.17, z: -0.11, length: 0.25, play: -0.6 };
const FRUSTUM = 8.6;
const SPIN = 3.49;         // 33⅓ rpm in radians per second

const WALL_RECORDS = [
  { file: "laufey-matter-of-time", vinyl: "#8fc4cf", row: 0, col: 0 },
  { file: "hisaishi-symphonic", vinyl: "#2b9fd8", row: 0, col: 1 },
  { file: "newjeans-how-sweet", vinyl: "#1a1a1a", label: "#e2587f", row: 0, col: 2 },
  { file: "water", vinyl: "#1d5960", marble: "#7cc3b5", row: 1, col: 0 },
  { file: "hisaishi-ocean-memory", vinyl: null, row: 1, col: 1 },
  { file: "ants", vinyl: "#a58bd9", row: 1, col: 2 },
];

// Real record spines are mostly paper white and black, with some muted colour.
const SPINES = [
  ["#ece6d8", 9], ["#f3efe6", 6], ["#d8cfbd", 5], ["#1c1a18", 8], ["#2a2724", 5], ["#8b2e24", 3],
  ["#a5462f", 2], ["#c39549", 3], ["#5d673f", 2], ["#2f3f56", 3], ["#6b5878", 2], ["#b7ae9d", 3],
  ["#7a4a33", 2], ["#3d5d58", 2], ["#9a8b76", 2], ["#4a2a22", 2], ["#c7633f", 1], ["#e2c58a", 2],
];
const COVER_COLORS = ["#e9e1d0", "#1c1b19", "#a3402c", "#2f3e4f", "#c89b4a", "#596142", "#7b5b6e", "#d7c9b0", "#8b2e24"];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const backOut = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function weighted(list, r) {
  const total = list.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [v, w] of list) if ((x -= w) <= 0) return v;
  return list[0][0];
}
function makeCanvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  return c;
}
function tex(c, { srgb = true, repeat } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}
const std = (o) => new THREE.MeshStandardMaterial(o);
function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
function place(m, x, y, z, parent) {
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
const box = (w, h, d, mat, x, y, z, parent) => place(mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, parent);
const rbox = (w, h, d, r, mat, x, y, z, parent) =>
  place(mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)), mat), x, y, z, parent);
const cyl = (rt, rb, h, mat, x, y, z, parent, seg = 32) =>
  place(mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat), x, y, z, parent);
const lathe = (pts, mat, seg = 48) => mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

const tweens = [];
function tween(duration, onUpdate, easing = ease) {
  return new Promise((resolve) => tweens.push({ start: performance.now(), duration: duration * 1000, onUpdate, easing, resolve }));
}

// ---------------------------------------------------------------------------
// Textures, all painted on canvases
// ---------------------------------------------------------------------------
function woodGrain(base, dark, seed = 1, w = 512, h = 512) {
  const r = seeded(seed);
  return makeCanvas(w, h, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = r() * h, amp = 1 + r() * 5, f = 0.004 + r() * 0.01, ph = r() * 6;
      ctx.strokeStyle = r() < 0.75 ? dark : "#ffffff";
      ctx.globalAlpha = 0.03 + r() * 0.1;
      ctx.lineWidth = 0.5 + r() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y + Math.sin(x * f + ph) * amp);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

function plaster(base, cornerSide, w = 1024, h = 580) {
  const r = seeded(cornerSide === "left" ? 5 : 9);
  return makeCanvas(w, h, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      const x = r() * w, y = r() * h, rad = 4 + r() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const c = r() < 0.5 ? "255,220,200" : "0,0,0";
      g.addColorStop(0, `rgba(${c},${0.025 + r() * 0.03})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // ambient occlusion: darker toward the floor and into the corner
    let g = ctx.createLinearGradient(0, h, 0, h * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0.45)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const cx = cornerSide === "left" ? 0 : w;
    g = ctx.createLinearGradient(cx, 0, cornerSide === "left" ? w * 0.14 : w * 0.86, 0);
    g.addColorStop(0, "rgba(0,0,0,0.5)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    g = ctx.createLinearGradient(0, 0, 0, h * 0.2);
    g.addColorStop(0, "rgba(0,0,0,0.25)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// Eight tatami mats (hachi-jō), laid so that no four corners meet.
function floorCanvas() {
  const r = seeded(21);
  const S = 2048, U = S / 4;                  // one unit = 0.9 m = half a mat
  // [col, row, cols, rows] in units
  const mats = [[0, 0, 2, 1], [2, 0, 2, 1], [0, 1, 1, 2], [3, 1, 1, 2], [1, 1, 2, 1], [1, 2, 2, 1], [0, 3, 2, 1], [2, 3, 2, 1]];
  return makeCanvas(S, S, (ctx) => {
    ctx.fillStyle = "#2a1f12"; ctx.fillRect(0, 0, S, S);
    for (const [c, rw, cw, rh] of mats) {
      const x = c * U, y = rw * U, w = cw * U, h = rh * U;
      const along = w > h;                  // long side runs along x?
      const tone = [["#b9a868", "#a99657"], ["#c2b073", "#ad9a5c"], ["#b4a262", "#a08d51"]][Math.floor(r() * 3)];
      ctx.fillStyle = tone[0]; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      // the rush weave: fine lines across the short side
      for (let t = 0; t < (along ? w : h); t += 5) {
        ctx.fillStyle = r() < 0.5 ? tone[1] : "rgba(255,245,200,0.18)";
        ctx.globalAlpha = 0.35 + r() * 0.4;
        if (along) ctx.fillRect(x + t, y, 1.6, h); else ctx.fillRect(x, y + t, w, 1.6);
      }
      ctx.globalAlpha = 1;
      // warp threads, faint, along the long side
      ctx.fillStyle = "rgba(60,45,20,0.12)";
      for (let t = 14; t < (along ? h : w); t += 26) { if (along) ctx.fillRect(x, y + t, w, 1); else ctx.fillRect(x + t, y, 1, h); }
      // heri: dark cloth borders on both long edges
      const hb = 22;
      ctx.fillStyle = "#1f2433";
      if (along) { ctx.fillRect(x, y, w, hb); ctx.fillRect(x, y + h - hb, w, hb); }
      else { ctx.fillRect(x, y, hb, h); ctx.fillRect(x + w - hb, y, hb, h); }
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      if (along) { ctx.fillRect(x, y + 3, w, 2); ctx.fillRect(x, y + h - hb + 3, w, 2); }
      else { ctx.fillRect(x + 3, y, 2, h); ctx.fillRect(x + w - hb + 3, y, 2, h); }
      ctx.strokeStyle = "rgba(30,20,8,0.7)"; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }
    for (let i = 0; i < 4000; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? "255,240,200" : "40,30,10"},${r() * 0.05})`; ctx.fillRect(r() * S, r() * S, 3, 3); }
    let g = ctx.createLinearGradient(0, 0, S * 0.1, 0);
    g.addColorStop(0, "rgba(0,0,0,0.45)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    g = ctx.createLinearGradient(0, 0, 0, S * 0.1);
    g.addColorStop(0, "rgba(0,0,0,0.45)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  });
}

function marbleCanvas() {
  const r = seeded(4);
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#17382c"; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "90,150,120"},0.05)`; ctx.beginPath(); ctx.arc(r() * w, r() * h, 6 + r() * 30, 0, 7); ctx.fill(); }
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(230,240,225,${0.12 + r() * 0.45})`;
      ctx.lineWidth = 0.5 + r() * 2.2;
      ctx.shadowColor = "rgba(230,240,225,0.6)"; ctx.shadowBlur = 4;
      ctx.beginPath();
      let x = r() * w, y = 0;
      ctx.moveTo(x, y);
      while (y < h) { x += (r() - 0.45) * 50; y += 20 + r() * 40; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
}

// Shōji: washi paper behind a light wooden kumiko lattice.
function shojiCanvas() {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#6b4a2c"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#efe6d0"; ctx.fillRect(18, 18, w - 36, h - 36);
    const r = seeded(12);
    for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(150,120,80,${r() * 0.06})`; ctx.fillRect(18 + r() * (w - 36), 18 + r() * (h - 36), 1 + r() * 6, 1); }
    ctx.fillStyle = "#a57a4c";
    for (const fx of [1 / 3, 2 / 3]) ctx.fillRect(18 + fx * (w - 36) - 3, 18, 6, h - 36);
    for (const fy of [1 / 4, 2 / 4, 3 / 4]) ctx.fillRect(18, 18 + fy * (h - 36) - 3, w - 36, 6);
    ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 3; ctx.strokeRect(18, 18, w - 36, h - 36);
  });
}

function spineCanvas(variant) {
  const r = seeded(100 + variant * 17);
  return makeCanvas(32, 512, (ctx, w, h) => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
    const blocks = 2 + Math.floor(r() * 3);
    let y = 20 + r() * 60;
    for (let i = 0; i < blocks; i++) {
      const len = 30 + r() * 110;
      ctx.fillStyle = `rgba(0,0,0,${0.18 + r() * 0.25})`;
      ctx.fillRect(w * 0.3, y, w * 0.4, len);
      y += len + 20 + r() * 60;
    }
    ctx.fillStyle = "rgba(0,0,0,0.2)"; ctx.fillRect(w * 0.35, h - 40, w * 0.3, 22);
    for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(0,0,0,${r() * 0.05})`; ctx.fillRect(r() * w, r() * h, 1, 3); }
  });
}

function coverCanvas(seed) {
  const r = seeded(seed * 31 + 7);
  const pick = () => COVER_COLORS[Math.floor(r() * COVER_COLORS.length)];
  const words = ["NIGHT TALES", "SEA SIDE", "RAINY DAY", "MIDNIGHT", "PACIFIC", "SUMMER", "MOONLIGHT", "CITY LIGHTS", "WIND CITY", "FOR YOU", "SPRING", "TOKYO"];
  return makeCanvas(512, 512, (ctx, s) => {
    const bg = pick();
    let fg = pick();
    if (fg === bg) fg = "#e9e1d0";
    ctx.fillStyle = bg; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = fg;
    const style = Math.floor(r() * 5);
    if (style === 0) { ctx.beginPath(); ctx.arc(s * 0.5, s * 0.56, s * 0.28, 0, 7); ctx.fill(); }
    if (style === 1) for (let i = 0; i < 9; i++) ctx.fillRect(0, s * 0.22 + i * s * 0.07, s, s * 0.03);
    if (style === 2) { const g = ctx.createLinearGradient(0, 0, 0, s); g.addColorStop(0, bg); g.addColorStop(1, fg); ctx.fillStyle = g; ctx.fillRect(0, s * 0.3, s, s * 0.7); }
    if (style === 3) { ctx.font = `italic 600 ${s * 0.5}px "Brygada 1918", serif`; ctx.fillText(words[Math.floor(r() * words.length)][0], s * 0.12, s * 0.8); }
    if (style === 4) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (r() < 0.5) ctx.fillRect(s * 0.12 + i * s * 0.2, s * 0.2 + j * s * 0.18, s * 0.16, s * 0.14);
    ctx.fillStyle = style === 1 ? bg : fg;
    ctx.globalAlpha = 0.9;
    ctx.font = `600 ${s * 0.065}px "Brygada 1918", serif`;
    ctx.fillText(words[Math.floor(r() * words.length)], s * 0.07, s * 0.12);
    ctx.globalAlpha = 0.12;                       // ring wear, like a sleeve that's been played
    ctx.strokeStyle = "#000"; ctx.lineWidth = s * 0.02;
    ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.44, 0, 7); ctx.stroke();
    ctx.globalAlpha = 1;
    for (let i = 0; i < 1500; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${r() * 0.05})`; ctx.fillRect(r() * s, r() * s, 2, 2); }
  });
}

// A vinyl record (top view). Used for the deck record and the wall records.
function drawRecord(ctx, s, { color = "#111111", marble, label = "#c2362b", labelImg, title, sub } = {}) {
  const c = s / 2;
  ctx.clearRect(0, 0, s, s);
  ctx.save();
  ctx.beginPath(); ctx.arc(c, c, s * 0.495, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = color; ctx.fillRect(0, 0, s, s);
  if (marble) {
    const r = seeded(9);
    ctx.fillStyle = marble;
    for (let i = 0; i < 40; i++) {
      ctx.globalAlpha = 0.25 + r() * 0.6;
      ctx.beginPath();
      ctx.ellipse(r() * s, r() * s, 8 + r() * s * 0.08, 6 + r() * s * 0.05, r() * 3, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  for (let rad = s * 0.49; rad > s * 0.17; rad -= 1.4) {
    const band = rad < s * 0.2 || Math.abs(rad - s * 0.36) < 3 || Math.abs(rad - s * 0.27) < 2;
    ctx.strokeStyle = band ? "rgba(0,0,0,0.25)" : `rgba(255,255,255,${0.02 + 0.03 * Math.abs(Math.sin(rad * 0.37))})`;
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.arc(c, c, rad, 0, Math.PI * 2); ctx.stroke();
  }
  const sheen = ctx.createConicGradient(0.6, c, c);
  for (const [stop, a] of [[0, 0], [0.08, 0.16], [0.16, 0], [0.5, 0], [0.58, 0.16], [0.66, 0], [1, 0]]) sheen.addColorStop(stop, `rgba(255,255,255,${a})`);
  ctx.fillStyle = sheen; ctx.fillRect(0, 0, s, s);
  ctx.restore();
  // label
  ctx.save();
  ctx.beginPath(); ctx.arc(c, c, s * 0.165, 0, Math.PI * 2); ctx.clip();
  if (labelImg) {
    const k = labelImg.width * 0.42;
    ctx.drawImage(labelImg, labelImg.width / 2 - k / 2, labelImg.height / 2 - k / 2, k, k, c - s * 0.165, c - s * 0.165, s * 0.33, s * 0.33);
  } else {
    ctx.fillStyle = label; ctx.fillRect(0, 0, s, s);
  }
  if (title) {
    ctx.fillStyle = "rgba(20,10,8,0.85)";
    ctx.textAlign = "center";
    ctx.font = `italic ${s * 0.034}px "Brygada 1918", serif`;
    ctx.fillText(title.slice(0, 22), c, c - s * 0.06);
    ctx.font = `600 ${s * 0.018}px "Brygada 1918", serif`;
    ctx.fillText(sub || "SIDE A  ·  33⅓", c, c + s * 0.085);
  }
  ctx.restore();
  ctx.fillStyle = "#0b0b0b";
  ctx.beginPath(); ctx.arc(c, c, s * 0.011, 0, Math.PI * 2); ctx.fill();
}

function vuCanvas() {
  return makeCanvas(256, 136, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#f7dca6"); g.addColorStop(1, "#e9b96c");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 1.25, R = h * 1.02;
    ctx.lineWidth = 2; ctx.strokeStyle = "#2a1a10";
    ctx.beginPath(); ctx.arc(cx, cy, R, -2.25, -0.95); ctx.stroke();
    ctx.strokeStyle = "#c2271d"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, R - 2, -1.2, -0.95); ctx.stroke();
    ctx.fillStyle = "#2a1a10"; ctx.font = "14px 'Brygada 1918', serif"; ctx.textAlign = "center";
    const marks = ["20", "10", "7", "5", "3", "0", "+3"];
    marks.forEach((m, i) => {
      const a = -2.25 + (i / (marks.length - 1)) * 1.3;
      ctx.strokeStyle = i >= 5 ? "#c2271d" : "#2a1a10"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.lineTo(cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10)); ctx.stroke();
      ctx.fillStyle = i >= 5 ? "#c2271d" : "#2a1a10";
      ctx.fillText(m, cx + Math.cos(a) * (R + 22), cy + Math.sin(a) * (R + 22) + 4);
    });
    ctx.fillStyle = "#2a1a10"; ctx.font = "italic 22px 'Brygada 1918', serif"; ctx.fillText("VU", cx, h - 16);
  });
}

// The "now playing" card a jazz kissa props up next to the record that is playing.
function plateCanvas(text) {
  return makeCanvas(512, 96, (ctx, w, h) => {
    ctx.fillStyle = "#efe4cc"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#c63a21"; ctx.lineWidth = 6; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = "#c63a21"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "600 40px 'Brygada 1918', serif";
    ctx.fillText(text.split("").join(" "), w / 2, h / 2 + 3);
  });
}

function softCanvas(round) {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.filter = "blur(22px)";
    ctx.fillStyle = "rgba(0,0,0,1)";
    if (round) { ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.3, 0, 7); ctx.fill(); }
    else ctx.fillRect(w * 0.18, h * 0.18, w * 0.64, h * 0.64);
  });
}

function leafCanvas(seed) {
  const r = seeded(seed);
  return makeCanvas(128, 256, (ctx, w, h) => {
    ctx.beginPath();
    ctx.moveTo(w / 2, h);
    ctx.bezierCurveTo(w * 0.02, h * 0.75, w * 0.02, h * 0.18, w / 2, 0);
    ctx.bezierCurveTo(w * 0.98, h * 0.18, w * 0.98, h * 0.75, w / 2, h);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, `hsl(${100 + r() * 20}, 38%, ${26 + r() * 8}%)`);
    g.addColorStop(1, `hsl(${95 + r() * 20}, 45%, ${16 + r() * 6}%)`);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "rgba(220,240,190,0.45)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(w / 2, h); ctx.lineTo(w / 2, h * 0.04); ctx.stroke();
    ctx.lineWidth = 1;
    for (let y = h * 0.18; y < h * 0.9; y += h * 0.09) {
      ctx.beginPath(); ctx.moveTo(w / 2, y + 12); ctx.quadraticCurveTo(w * 0.3, y, w * 0.12, y - 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w / 2, y + 12); ctx.quadraticCurveTo(w * 0.7, y, w * 0.88, y - 8); ctx.stroke();
    }
  });
}

// The paper sleeve the questions are printed on. The page uses the same picture behind
// its HTML card, so the 3D sleeve and the card match exactly.
export function sleeveArt(side) {
  return makeCanvas(1024, 1024, (ctx, s) => {
    ctx.fillStyle = "#efe4cc"; ctx.fillRect(0, 0, s, s);
    const r = seeded(side === "front" ? 3 : 4);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = `rgba(${r() < 0.6 ? "120,90,60" : "255,255,255"},${r() * 0.07})`;
      ctx.fillRect(r() * s, r() * s, 1 + r() * 2.5, 1 + r() * 2.5);
    }
    const o = s * 0.04, i2 = o + s * 0.018;
    ctx.strokeStyle = "#c63a21";
    ctx.lineWidth = s * 0.009; ctx.strokeRect(o, o, s - 2 * o, s - 2 * o);
    ctx.lineWidth = s * 0.0028; ctx.strokeRect(i2, i2, s - 2 * i2, s - 2 * i2);
    if (side === "front") {                 // a striped setting sun in the corner, city-pop style
      ctx.save();
      ctx.beginPath(); ctx.rect(i2, i2, s - 2 * i2, s - 2 * i2); ctx.clip();
      ctx.fillStyle = "#c63a21";
      ctx.beginPath(); ctx.arc(s * 0.86, s * 0.87, s * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#efe4cc";
      [[0.79, 0.008], [0.845, 0.013], [0.9, 0.019], [0.955, 0.026]].forEach(([y, h]) => ctx.fillRect(s * 0.6, s * y, s * 0.4, s * h));
      ctx.restore();
    }
  });
}

// ---------------------------------------------------------------------------
// The scene
// ---------------------------------------------------------------------------
export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.2;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.14;

  // --- Materials --------------------------------------------------------------
  const walnutTex = tex(woodGrain("#5b3521", "#2a150a", 3), { repeat: [1, 1] });
  const M = {
    walnut: std({ map: walnutTex, roughness: 0.5 }),
    walnutDark: std({ map: tex(woodGrain("#3a2014", "#160a04", 8)), roughness: 0.6 }),
    teak: std({ map: tex(woodGrain("#8a5330", "#4a2510", 12)), roughness: 0.55 }),
    section: std({ color: 0x2a1714, roughness: 0.95 }),
    brass: std({ color: 0xc9a062, metalness: 1, roughness: 0.3 }),
    alu: std({ color: 0xd9d7d2, metalness: 1, roughness: 0.32 }),
    black: std({ color: 0x151313, roughness: 0.45 }),
    rubber: std({ color: 0x0d0c0c, roughness: 0.95 }),
    satinBlack: std({ color: 0x1b1918, roughness: 0.32, metalness: 0.2 }),
    paper: std({ color: 0xe8e1d2, roughness: 0.8 }),
    leather: new THREE.MeshPhysicalMaterial({ color: 0x7a391c, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45 }),
    velvetRust: new THREE.MeshPhysicalMaterial({ color: 0x8a2b1b, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0xff8f72), sheenRoughness: 0.45 }),
    velvetMustard: new THREE.MeshPhysicalMaterial({ color: 0x9a6a1e, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0xffd38a), sheenRoughness: 0.45 }),
    terracotta: std({ color: 0xa65a3a, roughness: 0.85 }),
    glazeIndigo: std({ color: 0x23345a, roughness: 0.22 }),
    glazeCream: std({ color: 0xe6dcc6, roughness: 0.3 }),
    lacquer: new THREE.MeshPhysicalMaterial({ color: 0x5a1a12, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
    zabutonIndigo: new THREE.MeshPhysicalMaterial({ color: 0x263a63, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0x8ea6d6), sheenRoughness: 0.5 }),
    zabutonRed: new THREE.MeshPhysicalMaterial({ color: 0x8e2416, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0xff9a7a), sheenRoughness: 0.5 }),
    washi: std({ color: 0xf4e7cc, emissive: 0xffb466, emissiveIntensity: 0.85, roughness: 0.8, side: THREE.DoubleSide }),
    glass: std({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, envMapIntensity: 2 }),
  };
  const leatherBump = tex(makeCanvas(256, 256, (ctx, w, h) => {
    const r = seeded(31);
    ctx.fillStyle = "#808080"; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},0.08)`; ctx.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3); }
  }), { srgb: false, repeat: [4, 4] });
  M.leather.bumpMap = leatherBump;
  M.leather.bumpScale = 0.6;

  const softRect = tex(softCanvas(false), { srgb: false });
  const softRound = tex(softCanvas(true), { srgb: false });
  function contact(parent, w, d, x, z, opacity = 0.5, round = false, rotY = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({
      color: 0x000000, alphaMap: round ? softRound : softRect, transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false,
    }));
    m.rotation.set(-Math.PI / 2, 0, rotY);
    m.position.set(x, 0.009, z);
    m.renderOrder = 1;
    parent.add(m);
    return m;
  }

  // --- Camera -------------------------------------------------------------------
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  const view = { target: V(0, 1.0, 0.1), dir: V(1, 0.84, 1).normalize(), zoom: 1 };
  let current = "room";
  let moving = false;
  let frame = null;          // the box (CSS px) the room should fill, from the page grid

  // --- Lights -------------------------------------------------------------------
  scene.add(new THREE.HemisphereLight(0xffb49c, 0x2a0d08, 0.5));
  const key = new THREE.DirectionalLight(0xffd0a6, 1.5);
  key.position.set(5.5, 9, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 25 });
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.012;
  scene.add(key, key.target);

  const shelfWash = new THREE.SpotLight(0xffa874, 12, 0, 0.8, 0.9, 2);
  shelfWash.position.set(1.0, 3.4, 0.7);
  shelfWash.target.position.set(X0, 1.4, -0.1);
  scene.add(shelfWash, shelfWash.target);

  // warm red light off the record wall (steady, like an old bulb)
  const neonLight = new THREE.PointLight(0xff2a18, 2.6, 0, 2);
  neonLight.position.set(STATION.x, 2.6, Z0 + 0.7);
  scene.add(neonLight);

  // --- The room shell -------------------------------------------------------------
  const floor = mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), std({ map: tex(floorCanvas()), roughness: 0.6 }), { cast: false });
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  box(ROOM.w + ROOM.wall, ROOM.slab, ROOM.d + ROOM.wall, M.section, (ROOM.wall * -1 + 0) / 2, -ROOM.slab / 2 - 0.002, -ROOM.wall / 2, scene);
  box(ROOM.w + ROOM.wall, ROOM.h, ROOM.wall, M.section, -ROOM.wall / 2, ROOM.h / 2, Z0 - ROOM.wall / 2, scene);
  box(ROOM.wall, ROOM.h, ROOM.d, M.section, X0 - ROOM.wall / 2, ROOM.h / 2, 0, scene);
  const wallRed = "#57160f";
  const backFace = mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), std({ map: tex(plaster(wallRed, "left")), roughness: 0.93 }), { cast: false });
  place(backFace, 0, ROOM.h / 2, Z0 + 0.002, scene);
  const leftFace = mesh(new THREE.PlaneGeometry(ROOM.d, ROOM.h), std({ map: tex(plaster(wallRed, "right")), roughness: 0.93 }), { cast: false });
  leftFace.rotation.y = Math.PI / 2;
  place(leftFace, X0 + 0.002, ROOM.h / 2, 0, scene);

  // Wainscoting on the back wall: panels, chair rail, skirting
  box(ROOM.w, 0.95, 0.012, M.walnutDark, 0, 0.475, Z0 + 0.008, scene);
  for (let x = X0 + 0.46; x < -X0 - 0.3; x += 0.72) rbox(0.6, 0.56, 0.018, 0.006, M.walnut, x, 0.53, Z0 + 0.02, scene);
  rbox(ROOM.w, 0.045, 0.045, 0.01, M.walnut, 0, 0.975, Z0 + 0.024, scene);
  box(ROOM.w, 0.13, 0.028, M.walnutDark, 0, 0.065, Z0 + 0.016, scene);
  const skirtL = box(0.028, 0.13, ROOM.d, M.walnutDark, X0 + 0.016, 0.065, 0, scene);
  skirtL.receiveShadow = true;

  // --- Record shelf on the left wall ------------------------------------------------
  const spineMats = [0, 1, 2].map((v) => std({ map: tex(spineCanvas(v)), roughness: 0.75 }));
  const shelf = buildShelf();
  shelf.group.rotation.y = Math.PI / 2;
  const SHELF_Z = Z0 + (SHELF.cols * SHELF.cellW) / 2 + 0.02;
  shelf.group.position.set(X0 + SHELF.depth / 2, 0, SHELF_Z);
  scene.add(shelf.group);

  function buildShelf() {
    const S = SHELF, g = new THREE.Group();
    const W = S.cols * S.cellW, H = S.kick + S.cab + S.rows * S.cellH;
    const r = seeded(42);
    for (let c = 0; c <= S.cols; c++) box(S.t, H - S.kick, S.depth, M.walnut, -W / 2 + c * S.cellW, S.kick + (H - S.kick) / 2, 0, g);
    const levels = [S.kick, S.kick + S.cab];
    for (let i = 1; i <= S.rows; i++) levels.push(S.kick + S.cab + i * S.cellH);
    for (const y of levels) box(W + S.t, S.t, S.depth, M.walnut, 0, y, 0, g);
    rbox(W + 0.08, 0.04, S.depth + 0.05, 0.01, M.walnut, 0, H + S.t / 2 + 0.02, 0.012, g);
    box(W - 0.02, S.kick, S.depth - 0.05, M.walnutDark, 0, S.kick / 2, -0.025, g);
    box(W, H - S.kick, 0.012, M.walnutDark, 0, S.kick + (H - S.kick) / 2, -S.depth / 2 + 0.006, g);

    // shōji doors along the bottom
    const cane = std({ map: tex(shojiCanvas()), roughness: 0.85, emissive: 0x6a4020, emissiveIntensity: 0.12 });
    for (let c = 0; c < S.cols; c++) {
      const dx = -W / 2 + c * S.cellW + S.cellW / 2;
      box(S.cellW - S.t - 0.008, S.cab - S.t - 0.008, 0.018, [M.walnut, M.walnut, M.walnut, M.walnut, cane, M.walnut], dx, S.kick + S.cab / 2, S.depth / 2 - 0.009, g);
      const side = c % 2 ? -1 : 1;
      const knob = cyl(0.009, 0.012, 0.022, M.brass, dx + side * (S.cellW / 2 - 0.055), S.kick + S.cab * 0.62, S.depth / 2 + 0.01, g, 20);
      knob.rotation.x = Math.PI / 2;
    }

    // records in the cubbies (three spine prints, instanced)
    const buckets = [[], [], []];
    const faceouts = [], objects = [];
    const kinds = ["stack", "plant", "books", "vase", "frame", "stack", "books"];
    let k = 0;
    for (let row = 0; row < S.rows; row++) {
      for (let c = 0; c < S.cols; c++) {
        const x0 = -W / 2 + c * S.cellW + S.t / 2, inner = S.cellW - S.t, y0 = S.kick + S.cab + row * S.cellH + S.t / 2;
        const roll = r();
        if (roll < 0.06 && row !== 3) { objects.push({ x: x0 + inner / 2, y: y0, kind: kinds[k++ % kinds.length], seed: row * 31 + c }); continue; }
        const faceout = roll < 0.14;
        const fill = faceout ? 0.96 : 0.45 + r() * 0.55;
        const front = S.depth / 2 - 0.012 - (faceout ? 0.045 : 0);
        let x = x0 + 0.003;
        const stop = x0 + inner * fill;
        while (x < stop - 0.004) {
          const th = r() < 0.08 ? 0.009 : 0.0035 + r() * 0.0035;
          const h = 0.304 + (r() - 0.5) * 0.008;
          buckets[Math.floor(r() * 3)].push({ x: x + th / 2, y: y0 + h / 2, z: front - 0.155 - r() * 0.012, th, h, lean: 0, color: weighted(SPINES, r) });
          x += th + 0.0006;
        }
        if (!faceout && fill < 0.93) {
          const n = 3 + Math.floor(r() * 5);
          const th = 0.005;
          const free = x0 + inner - x - n * th - 0.01;
          const a = Math.min(0.75, Math.asin(Math.max(0, Math.min(0.95, free / 0.305))));
          for (let i = 0; i < n; i++) {
            const xb = x + i * (th / Math.cos(a));
            const h = 0.305;
            buckets[Math.floor(r() * 3)].push({
              x: xb + Math.sin(a) * h / 2 + Math.cos(a) * th / 2, y: y0 + Math.cos(a) * h / 2 + Math.sin(a) * th / 2,
              z: front - 0.16, th, h, lean: a, color: weighted(SPINES, r),
            });
          }
        }
        if (faceout) faceouts.push({ x: x0 + inner / 2, y: y0, z: S.depth / 2 - 0.02, seed: row * 13 + c });
      }
    }
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const records = buckets.map((list, v) => {
      const im = new THREE.InstancedMesh(unit, spineMats[v], list.length);
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
      list.forEach((p, i) => {
        q.setFromEuler(e.set(0, 0, -p.lean));
        m.compose(V(p.x, p.y, p.z), q, V(p.th, p.h, 0.31));
        im.setMatrixAt(i, m);
        im.setColorAt(i, col.set(p.color));
      });
      g.add(im);
      return { mesh: im, list };
    });

    for (const f of faceouts) {
      const front = std({ map: tex(coverCanvas(f.seed)), roughness: 0.65 });
      const cover = box(0.31, 0.31, 0.005, [M.paper, M.paper, M.paper, M.paper, front, M.paper], f.x, f.y + 0.156, f.z - 0.02, g);
      cover.rotation.x = -0.09;
    }
    for (const o of objects) shelfObject(g, o, S.depth);
    return { group: g, records };
  }

  function shelfObject(g, o, depth) {
    const r = seeded(o.seed + 3);
    const z = 0;
    if (o.kind === "stack") {
      for (let i = 0; i < 6 + Math.floor(r() * 4); i++) {
        const s = box(0.31, 0.005, 0.31, std({ color: weighted(SPINES, r), roughness: 0.7 }), o.x + (r() - 0.5) * 0.02, o.y + 0.003 + i * 0.0058, z, g);
        s.rotation.y = (r() - 0.5) * 0.08;
      }
      const top = box(0.31, 0.002, 0.31, std({ map: tex(coverCanvas(o.seed)), roughness: 0.6 }), o.x, o.y + 0.065, z, g);
      top.rotation.y = 0.04;
    } else if (o.kind === "plant") {
      const pot = lathe([[0, 0], [0.05, 0], [0.065, 0.11], [0.07, 0.12], [0.064, 0.12], [0.06, 0.112], [0, 0.112]], M.terracotta, 32);
      place(pot, o.x, o.y, z, g);
      const leaf = std({ color: 0x3f6b33, roughness: 0.7 });
      for (let i = 0; i < 9; i++) {
        const l = place(mesh(new THREE.SphereGeometry(0.035 + r() * 0.02, 12, 8), leaf), o.x + (r() - 0.5) * 0.12, o.y + 0.13 + r() * 0.1, z + (r() - 0.5) * 0.1, g);
        l.scale.set(1, 0.55, 1.6);
        l.rotation.set(r(), r() * 3, r());
      }
    } else if (o.kind === "books") {
      let x = o.x - 0.15;
      for (let i = 0; i < 7; i++) {
        const w = 0.025 + r() * 0.025, h = 0.2 + r() * 0.08;
        box(w, h, 0.2, std({ color: ["#6d2a20", "#1f2e3d", "#c7b48d", "#3c4a2e", "#8f6a2a"][i % 5], roughness: 0.8 }), x + w / 2, o.y + h / 2, z, g);
        x += w + 0.002;
      }
      box(0.012, 0.16, 0.12, M.brass, x + 0.008, o.y + 0.08, z, g);
    } else if (o.kind === "vase") {
      const vase = lathe([[0, 0], [0.045, 0], [0.07, 0.07], [0.06, 0.15], [0.03, 0.2], [0.035, 0.23], [0.03, 0.23], [0, 0.21]], std({ color: 0xd8cbb4, roughness: 0.4 }), 32);
      place(vase, o.x, o.y, z, g);
      const stem = std({ color: 0xb08a55, roughness: 0.9 });
      for (let i = 0; i < 6; i++) {
        const st = cyl(0.002, 0.002, 0.2, stem, o.x + (r() - 0.5) * 0.04, o.y + 0.31, z + (r() - 0.5) * 0.04, g, 6);
        st.rotation.set((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.6);
        const tip = place(mesh(new THREE.SphereGeometry(0.014, 8, 6), stem), 0, 0.1, 0, st);
        tip.scale.y = 1.6;
      }
    } else if (o.kind === "frame") {
      const photo = std({ map: tex(makeCanvas(128, 160, (ctx, w, h) => {
        const gr = ctx.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, "#d98b5f"); gr.addColorStop(0.6, "#7a2f2a"); gr.addColorStop(1, "#2a1414");
        ctx.fillStyle = "#efe6d6"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = gr; ctx.fillRect(10, 10, w - 20, h - 34);
      })), roughness: 0.5 });
      const f = box(0.17, 0.21, 0.012, [M.black, M.black, M.black, M.black, photo, M.black], o.x, o.y + 0.11, z + 0.05, g);
      f.rotation.x = -0.14;
    }
  }

  // Rolling library ladder and its brass rail
  const railX = X0 + SHELF.depth + 0.07;
  const RAIL_Y = SHELF.kick + SHELF.cab + SHELF.rows * SHELF.cellH + 0.12;
  const rail = cyl(0.014, 0.014, SHELF.cols * SHELF.cellW + 0.05, M.brass, railX, RAIL_Y, SHELF_Z, scene, 20);
  rail.rotation.x = Math.PI / 2;
  for (const z of [-1.5, 0, 1.3]) box(0.08, 0.02, 0.02, M.brass, railX - 0.04, RAIL_Y, SHELF_Z + z, scene);
  {
    const zL = 0.75, bottom = V(X0 + SHELF.depth + 0.66, 0.04, zL), top = V(railX + 0.02, RAIL_Y - 0.02, zL);
    const L = bottom.distanceTo(top);
    const lad = new THREE.Group();
    lad.position.copy(bottom);
    lad.rotation.z = Math.atan2(bottom.x - top.x, top.y - bottom.y);
    scene.add(lad);
    for (const s of [-1, 1]) box(0.045, L, 0.028, M.teak, 0, L / 2, s * 0.22, lad);
    for (let y = 0.3; y < L - 0.1; y += 0.3) { const rung = cyl(0.016, 0.016, 0.44, M.teak, 0, y, 0, lad, 16); rung.rotation.x = Math.PI / 2; }
    for (const s of [-1, 1]) {
      const wheel = cyl(0.03, 0.03, 0.02, M.black, 0.02, 0.0, s * 0.22, lad, 20);
      wheel.rotation.x = Math.PI / 2;
      const hook = cyl(0.02, 0.02, 0.03, M.brass, -0.01, L - 0.01, s * 0.22, lad, 16);
      hook.rotation.x = Math.PI / 2;
    }
    contact(scene, 0.25, 0.7, bottom.x, zL, 0.35);
  }

  // A few records leaning against the cane doors
  for (let i = 0; i < 4; i++) {
    const a = 0.16 + i * 0.015;
    const front = std({ map: tex(coverCanvas(90 + i)), roughness: 0.6 });
    const s = box(0.005, 0.31, 0.31, [front, M.paper, M.paper, M.paper, M.paper, M.paper], 0, 0, 0, scene);
    const xb = X0 + SHELF.depth + 0.012 + Math.sin(a) * 0.31 + i * 0.008;
    s.position.set(xb - Math.sin(a) * 0.155, Math.cos(a) * 0.155, -0.55 - i * 0.02);
    s.rotation.z = a;
  }

  // --- The record wall (back wall) ----------------------------------------------------
  const loader = new THREE.TextureLoader();
  const gallery = new THREE.Group();
  scene.add(gallery);
  const GAL = { cx: STATION.x, cols: [-0.98, 0, 0.98], rows: [2.63, 1.67], size: 0.86 };
  for (const rec of WALL_RECORDS) {
    const x = GAL.cx + GAL.cols[rec.col], y = GAL.rows[rec.row];
    const coverMat = std({ color: 0xe8e2dc, roughness: 0.7, envMapIntensity: 0.3 });
    loader.load(new URL(`../covers/${rec.file}.jpg`, import.meta.url).href, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; coverMat.map = t; coverMat.needsUpdate = true; });
    const sleeve = box(GAL.size, GAL.size, 0.006, [M.paper, M.paper, M.paper, M.paper, coverMat, M.paper], x, y, Z0 + 0.03, gallery);
    sleeve.rotation.z = (rec.col - 1) * 0.004;
    for (const px of [-0.33, 0.33]) { const pin = cyl(0.008, 0.008, 0.012, M.brass, x + px * GAL.size, y + GAL.size / 2 - 0.02, Z0 + 0.036, gallery, 12); pin.rotation.x = Math.PI / 2; }
  }
  // Brass picture light along the top of the record wall
  {
    const PY = ROOM.h - 0.11, len = 2.9;
    const bar = cyl(0.02, 0.02, len, M.brass, GAL.cx, PY, Z0 + 0.18, scene, 24);
    bar.rotation.z = Math.PI / 2;
    const glow = box(len - 0.1, 0.004, 0.012, std({ color: 0xfff0d8, emissive: 0xffc68a, emissiveIntensity: 2.2 }), GAL.cx, PY - 0.021, Z0 + 0.18, scene);
    glow.castShadow = false;
    for (const sx of [-0.9, 0, 0.9]) { const arm = cyl(0.007, 0.007, 0.17, M.brass, GAL.cx + sx, PY, Z0 + 0.09, scene, 12); arm.rotation.x = Math.PI / 2; }
    const pl = new THREE.SpotLight(0xffc690, 7, 0, 1.2, 1, 2);
    pl.position.set(GAL.cx, PY - 0.03, Z0 + 0.6);
    pl.target.position.set(GAL.cx, 1.7, Z0);
    scene.add(pl, pl.target);
  }

  // --- The listening console ------------------------------------------------------------
  const station = new THREE.Group();
  station.position.set(STATION.x, 0, STATION.z);
  scene.add(station);
  buildConsole(station);
  const deck = buildTurntable();
  deck.group.position.set(DECK_AT, STATION.top, 0);
  deck.group.scale.setScalar(DS);
  station.add(deck.group);
  // its own pool of light
  const deckLight = new THREE.SpotLight(0xffd2a0, 5, 0, 0.42, 0.7, 2);
  deckLight.position.set(0.25, 2.4, 0.9);
  deckLight.target.position.set(DECK_AT, STATION.top, 0);
  deckLight.castShadow = true;
  deckLight.shadow.mapSize.set(1024, 1024);
  deckLight.shadow.bias = -0.0004;
  station.add(deckLight, deckLight.target);
  const amp = buildAmp();
  amp.group.position.set(-0.64, STATION.top, -0.01);
  station.add(amp.group);
  const lamp = buildLamp();
  lamp.position.set(-1.0, STATION.top, -0.06);
  station.add(lamp);
  const stand = buildStand();
  stand.group.position.set(0.76, STATION.top, -0.17);
  stand.group.scale.setScalar(DS);
  station.add(stand.group);
  for (const sx of [-1.4, 1.4]) {
    const sp = buildSpeaker();
    sp.position.set(sx, 0, -0.02);
    station.add(sp);
    contact(station, 0.55, 0.55, sx, -0.02, 0.6);
  }
  contact(station, 2.75, 0.85, 0, 0, 0.55);

  function buildConsole(g) {
    for (const [x, z] of [[-1.1, -0.22], [1.1, -0.22], [-1.1, 0.22], [1.1, 0.22]]) {
      const leg = cyl(0.026, 0.016, 0.2, M.walnut, x, 0.1, z, g, 16);
      leg.rotation.set(z > 0 ? 0.08 : -0.08, 0, x > 0 ? -0.06 : 0.06);
      cyl(0.017, 0.017, 0.025, M.brass, x + (x > 0 ? 0.006 : -0.006), 0.0125, z + (z > 0 ? 0.008 : -0.008), g, 16);
    }
    box(2.4, 0.025, 0.58, M.walnut, 0, 0.2125, 0, g);
    rbox(2.44, 0.026, 0.62, 0.008, M.walnut, 0, STATION.top - 0.013, 0, g);
    for (const x of [-1.1875, 1.1875]) box(0.025, 0.56, 0.58, M.walnut, x, 0.49, 0, g);
    box(2.35, 0.54, 0.015, M.walnutDark, 0, 0.49, -0.282, g);
    for (const x of [-0.6, 0, 0.6]) box(0.02, 0.54, 0.56, M.walnut, x, 0.49, 0, g);
    // slatted doors on three bays, brass pulls
    for (const cx of [-0.3, 0.3, 0.9]) {
      box(0.58, 0.52, 0.012, M.walnutDark, cx, 0.49, 0.284, g);
      for (let i = 0; i < 17; i++) rbox(0.026, 0.5, 0.014, 0.004, M.walnut, cx - 0.272 + i * 0.034, 0.49, 0.296, g);
      const pull = cyl(0.006, 0.006, 0.09, M.brass, cx + (cx === 0.9 ? -0.24 : 0.24), 0.62, 0.318, g, 12);
      pull.rotation.z = 0;
    }
    // open bay with records
    const r = seeded(5);
    let x = -1.17;
    while (x < -0.62) {
      const th = 0.004 + r() * 0.004;
      box(th, 0.305, 0.31, std({ color: weighted(SPINES, r), roughness: 0.75 }), x + th / 2, 0.23 + 0.155, 0.08, g);
      x += th + 0.0008;
    }
  }

  function buildTurntable() {
    const d = new THREE.Group();
    for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) {
      cyl(0.024, 0.026, 0.018, M.black, x, 0.009, z, d);
      cyl(0.0255, 0.0255, 0.004, M.alu, x, 0.016, z, d);
    }
    rbox(0.48, 0.085, 0.37, 0.008, M.walnut, 0, 0.018 + 0.0425, 0, d);
    box(0.47, 0.004, 0.36, M.satinBlack, 0, 0.103, 0, d);
    box(0.06, 0.012, 0.002, M.brass, 0.15, 0.06, 0.186, d);
    const platter = new THREE.Group();
    platter.position.set(PLATTER.x, DECK_TOP, 0);
    d.add(platter);
    cyl(PLATTER.r, PLATTER.r - 0.003, 0.024, M.alu, 0, 0.012, 0, platter, 96);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const dot = box(0.006, 0.014, 0.0015, M.black, Math.cos(a) * (PLATTER.r + 0.0004), 0.012, Math.sin(a) * (PLATTER.r + 0.0004), platter);
      dot.rotation.y = -a + Math.PI / 2;
      dot.castShadow = false;
    }
    const matTex = tex(makeCanvas(512, 512, (ctx, s) => {
      ctx.fillStyle = "#151414"; ctx.fillRect(0, 0, s, s);
      for (let rad = 8; rad < s / 2; rad += 3) { ctx.strokeStyle = `rgba(255,255,255,${0.02 + (rad % 9 === 2 ? 0.03 : 0)})`; ctx.beginPath(); ctx.arc(s / 2, s / 2, rad, 0, 7); ctx.stroke(); }
    }));
    cyl(PLATTER.r - 0.004, PLATTER.r - 0.004, 0.003, [M.rubber, std({ map: matTex, roughness: 0.95 }), M.rubber], 0, 0.0255, 0, platter, 96);
    cyl(0.0036, 0.0036, 0.03, M.alu, 0, 0.032, 0, platter, 12);

    cyl(0.03, 0.032, 0.012, M.alu, ARM.x, DECK_TOP + 0.006, ARM.z, d);
    cyl(0.018, 0.018, 0.03, M.black, ARM.x, DECK_TOP + 0.027, ARM.z, d);
    const arm = new THREE.Group();
    arm.position.set(ARM.x, DECK_TOP + 0.048, ARM.z);
    d.add(arm);
    const lift = new THREE.Group();
    arm.add(lift);
    const tube = cyl(0.0036, 0.0036, ARM.length + 0.02, M.alu, 0, 0, ARM.length / 2 - 0.01, lift, 12);
    tube.rotation.x = Math.PI / 2;
    cyl(0.012, 0.012, 0.024, M.alu, 0, 0, 0, lift, 16).rotation.z = Math.PI / 2;
    const cw = cyl(0.017, 0.017, 0.035, M.black, 0, 0, -0.065, lift, 24);
    cw.rotation.x = Math.PI / 2;
    const cwRing = cyl(0.0175, 0.0175, 0.004, M.alu, 0, 0, -0.046, lift, 24);
    cwRing.rotation.x = Math.PI / 2;
    const shell = box(0.022, 0.004, 0.046, M.alu, -0.005, -0.006, ARM.length + 0.008, lift);
    shell.rotation.y = 0.35;
    const cart = box(0.016, 0.014, 0.026, std({ color: 0xb3241c, roughness: 0.4 }), -0.007, -0.015, ARM.length + 0.01, lift);
    cart.rotation.y = 0.35;
    const finger = box(0.002, 0.002, 0.022, M.alu, 0.008, -0.004, ARM.length + 0.024, lift);
    finger.rotation.y = 0.9;
    cyl(0.005, 0.005, 0.032, M.alu, ARM.x, DECK_TOP + 0.016, ARM.z + ARM.length - 0.035, d, 12);
    box(0.018, 0.006, 0.008, M.black, ARM.x, DECK_TOP + 0.034, ARM.z + ARM.length - 0.035, d);
    cyl(0.004, 0.004, 0.024, M.alu, ARM.x + 0.045, DECK_TOP + 0.012, ARM.z + 0.035, d, 10);
    box(0.014, 0.004, 0.006, M.black, ARM.x + 0.045, DECK_TOP + 0.026, ARM.z + 0.035, d);
    for (const x of [-0.195, -0.15]) rbox(0.034, 0.008, 0.016, 0.003, M.alu, x, DECK_TOP + 0.004, 0.155, d);
    const led = place(mesh(new THREE.SphereGeometry(0.004, 12, 8), std({ color: 0x401010, emissive: 0x000000 })), -0.105, DECK_TOP + 0.002, 0.16, d);
    return { group: d, platter, arm, lift, led };
  }

  function buildAmp() {
    const a = new THREE.Group();
    rbox(0.44, 0.13, 0.3, 0.006, M.walnut, 0, 0.065, 0, a);
    const brushed = std({ color: 0xd0cdc6, metalness: 1, roughness: 0.38, map: tex(makeCanvas(256, 64, (ctx, w, h) => {
      const r = seeded(2);
      ctx.fillStyle = "#c8c5bd"; ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y++) { ctx.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${r() * 0.12})`; ctx.fillRect(0, y, w, 1); }
    })) });
    box(0.43, 0.118, 0.006, brushed, 0, 0.064, 0.152, a);
    const vu = tex(vuCanvas());
    const vuMat = std({ map: vu, emissiveMap: vu, emissive: 0xffb45c, emissiveIntensity: 0.55, roughness: 0.4 });
    const needles = [];
    for (const s of [-1, 1]) {
      box(0.118, 0.064, 0.004, M.black, s * 0.095, 0.086, 0.155, a);
      place(new THREE.Mesh(new THREE.PlaneGeometry(0.108, 0.056), vuMat), s * 0.095, 0.086, 0.1575, a);
      const pivot = place(new THREE.Group(), s * 0.095, 0.061, 0.158, a);
      box(0.0012, 0.046, 0.0006, std({ color: 0x1a0c08 }), 0, 0.023, 0, pivot).castShadow = false;
      pivot.rotation.z = 0.62;
      needles.push(pivot);
    }
    for (const x of [-0.17, -0.1, 0.1, 0.17]) {
      const kb = cyl(0.013, 0.014, 0.016, M.alu, x, 0.028, 0.162, a, 28);
      kb.rotation.x = Math.PI / 2;
      const cap = cyl(0.009, 0.009, 0.004, M.black, x, 0.028, 0.171, a, 20);
      cap.rotation.x = Math.PI / 2;
    }
    const toggle = cyl(0.002, 0.003, 0.018, M.alu, 0, 0.03, 0.163, a, 10);
    toggle.rotation.x = Math.PI / 2 - 0.4;
    place(mesh(new THREE.SphereGeometry(0.004, 10, 8), std({ color: 0xffb040, emissive: 0xff9a2a, emissiveIntensity: 2 })), 0.04, 0.03, 0.156, a);
    for (let i = 0; i < 9; i++) box(0.3, 0.001, 0.007, M.black, 0, 0.1305, -0.1 + i * 0.022, a);
    return { group: a, needles };
  }

  function buildLamp() {
    const l = new THREE.Group();
    place(lathe([[0, 0], [0.065, 0], [0.067, 0.006], [0.035, 0.02], [0.012, 0.026], [0, 0.026]], M.brass), 0, 0, 0, l);
    cyl(0.008, 0.008, 0.2, M.brass, 0, 0.125, 0, l, 12);
    const shadeMat = std({ color: 0xf2dfc4, emissive: 0xffa552, emissiveIntensity: 0.9, roughness: 0.5, side: THREE.DoubleSide });
    const shade = place(lathe([[0, 0.32], [0.05, 0.314], [0.09, 0.295], [0.115, 0.265], [0.125, 0.232], [0.12, 0.222]], shadeMat), 0, 0, 0, l);
    shade.castShadow = false;
    const bulb = new THREE.PointLight(0xffb066, 1.6, 0, 2);
    bulb.position.set(0, 0.2, 0);
    l.add(bulb);
    return l;
  }

  function buildStand() {
    const s = new THREE.Group();
    box(0.34, 0.006, 0.08, M.brass, 0, 0.003, 0, s);
    box(0.34, 0.016, 0.004, M.brass, 0, 0.011, 0.038, s);
    for (const x of [-0.11, 0.11]) {
      const rod = cyl(0.003, 0.003, 0.27, M.brass, x, 0.13, -0.035, s, 8);
      rod.rotation.x = -0.2;
    }
    const plateTex = tex(plateCanvas("NOW PLAYING"));
    const plate = box(0.15, 0.028, 0.002, [M.brass, M.brass, M.brass, M.brass, std({ map: plateTex, roughness: 0.7 }), M.brass], 0, 0.016, 0.041, s);
    plate.rotation.x = -0.12;
    const anchor = place(new THREE.Object3D(), 0, 0.166, -0.006, s);
    return { group: s, anchor, plateTex };
  }

  function buildSpeaker() {
    const sp = new THREE.Group();
    box(0.34, 0.03, 0.36, M.black, 0, 0.035, 0, sp);
    for (const [x, z] of [[-0.14, -0.15], [0.14, -0.15], [-0.14, 0.15], [0.14, 0.15]]) {
      const spike = place(mesh(new THREE.ConeGeometry(0.012, 0.02, 12), M.brass), x, 0.01, z, sp);
      spike.rotation.x = Math.PI;
    }
    rbox(0.3, 0.98, 0.33, 0.016, M.walnut, 0, 0.05 + 0.49, 0, sp);
    rbox(0.282, 0.96, 0.012, 0.005, std({ color: 0x1a1817, roughness: 0.7 }), 0, 0.54, 0.162, sp);
    const coneMat = std({ color: 0x23211f, roughness: 0.9 });
    const driver = (r, y) => {
      const g = new THREE.Group();
      g.position.set(0, y, 0.168);
      sp.add(g);
      const k = r / 0.1;
      const cone = lathe([[0, -0.012], [0.02, -0.015], [0.03, -0.022], [0.034, -0.03], [0.085, -0.004], [0.088, 0.003], [0.094, 0.006], [0.1, 0]].map(([a, b]) => [a * k, b * k]), coneMat, 40);
      cone.rotation.x = Math.PI / 2;
      g.add(cone);
      const ring = place(mesh(new THREE.TorusGeometry(r + 0.006, 0.005, 10, 48), M.alu), 0, 0, 0, g);
      ring.castShadow = false;
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const sc = cyl(0.003, 0.003, 0.004, M.alu, Math.cos(a) * (r + 0.016), Math.sin(a) * (r + 0.016), 0.001, g, 8);
        sc.rotation.x = Math.PI / 2;
      }
    };
    driver(0.1, 0.31);
    driver(0.062, 0.62);
    const tw = cyl(0.042, 0.042, 0.004, M.alu, 0, 0.84, 0.17, sp, 32);
    tw.rotation.x = Math.PI / 2;
    const dome = place(mesh(new THREE.SphereGeometry(0.018, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x2a2826, roughness: 0.3, metalness: 0.3 })), 0, 0.84, 0.172, sp);
    dome.rotation.x = Math.PI / 2;
    place(mesh(new THREE.TorusGeometry(0.026, 0.005, 10, 32), M.black), 0, 0.12, 0.169, sp);
    cyl(0.024, 0.024, 0.002, M.rubber, 0, 0.12, 0.167, sp, 24).rotation.x = Math.PI / 2;
    box(0.05, 0.009, 0.002, M.brass, 0, 0.075, 0.1695, sp);
    return sp;
  }

  // --- The tatami side of the room ----------------------------------------------------------
  const lounge = new THREE.Group();
  scene.add(lounge);

  // a zabuton: a square floor cushion with a little tuft in the middle
  function zabuton(parent, x, z, mat, rot = 0, y = 0.006) {
    const c = rbox(0.56, 0.075, 0.6, 0.035, mat, x, y + 0.0375, z, parent);
    c.rotation.y = rot;
    const tuft = place(mesh(new THREE.SphereGeometry(0.012, 10, 8), mat), x, y + 0.076, z, parent);
    tuft.scale.y = 0.5;
    return c;
  }

  // chabudai: a round low table, with a teapot and two cups
  {
    const t = new THREE.Group();
    t.position.set(-0.08, 0, 0.42);
    lounge.add(t);
    cyl(0.44, 0.44, 0.03, M.teak, 0, 0.315, 0, t, 64);
    cyl(0.43, 0.43, 0.04, M.walnutDark, 0, 0.29, 0, t, 64);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      box(0.045, 0.27, 0.045, M.walnutDark, Math.cos(a) * 0.3, 0.135, Math.sin(a) * 0.3, t);
    }
    const top = 0.33;
    // dobin teapot with a bamboo handle
    const pot = place(lathe([[0, 0], [0.06, 0], [0.085, 0.04], [0.082, 0.08], [0.05, 0.11], [0.03, 0.112], [0, 0.112]], M.glazeIndigo, 40), 0.12, top, -0.08, t);
    pot.castShadow = true;
    const spout = cyl(0.008, 0.014, 0.07, M.glazeIndigo, 0.2, top + 0.065, -0.08, t, 12);
    spout.rotation.z = -0.9;
    const handle = place(mesh(new THREE.TorusGeometry(0.07, 0.005, 8, 32, Math.PI), std({ color: 0xa47a43, roughness: 0.6 })), 0.12, top + 0.11, -0.08, t);
    handle.rotation.y = Math.PI / 2;
    // yunomi cups
    for (const [x, z] of [[-0.12, 0.1], [0.02, 0.18]]) place(lathe([[0, 0], [0.026, 0], [0.032, 0.07], [0.028, 0.07], [0.024, 0.008], [0, 0.008]], M.glazeCream, 28), x, top, z, t);
    // an LP sleeve left on the table
    const lp = box(0.31, 0.004, 0.31, [M.paper, M.paper, std({ map: tex(coverCanvas(61)), roughness: 0.6 }), M.paper, M.paper, M.paper], -0.12, top + 0.002, -0.12, t);
    lp.rotation.y = 0.5;
    contact(t, 1.1, 1.1, 0, 0, 0.45, true);
    zabuton(lounge, -0.72, 0.62, M.zabutonRed, 0.25);
    zabuton(lounge, -0.18, 1.18, M.zabutonRed, -0.1);
  }

  // zaisu: a legless floor chair on a zabuton, facing the turntable
  {
    const ch = new THREE.Group();
    ch.position.set(0.82, 0, 0.98);
    ch.rotation.y = Math.atan2(STATION.x - 0.82, STATION.z - 0.98);
    lounge.add(ch);
    rbox(0.5, 0.04, 0.52, 0.012, M.lacquer, 0, 0.02, 0, ch);
    zabuton(ch, 0, 0.02, M.zabutonIndigo, 0, 0.04);
    const back = new THREE.Group();
    back.position.set(0, 0.04, -0.25);
    back.rotation.x = -0.42;
    ch.add(back);
    rbox(0.5, 0.56, 0.035, 0.012, M.lacquer, 0, 0.28, 0, back);
    rbox(0.42, 0.42, 0.06, 0.025, M.zabutonIndigo, 0, 0.3, 0.045, back);
    for (const sx of [-1, 1]) { const arm = rbox(0.04, 0.14, 0.36, 0.01, M.lacquer, sx * 0.24, 0.1, -0.06, ch); arm.rotation.x = 0.1; }
    contact(ch, 0.85, 0.85, 0, -0.05, 0.5);
  }

  // andon: a standing paper lantern in the far corner
  {
    const a = new THREE.Group();
    a.position.set(1.42, 0, 0.12);
    lounge.add(a);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.03, 0.82, 0.03, M.lacquer, x * 0.15, 0.41, z * 0.15, a);
    for (const y of [0.18, 0.79]) for (const s of [-1, 1]) { box(0.32, 0.025, 0.025, M.lacquer, 0, y, s * 0.15, a); box(0.025, 0.025, 0.32, M.lacquer, s * 0.15, y, 0, a); }
    const paper = box(0.27, 0.58, 0.27, M.washi, 0, 0.485, 0, a);
    paper.castShadow = false;
    for (const y of [0.34, 0.5, 0.65]) for (const s of [-1, 1]) {   // thin ribs over the paper
      box(0.28, 0.006, 0.006, M.lacquer, 0, y, s * 0.137, a);
      box(0.006, 0.006, 0.28, M.lacquer, s * 0.137, y, 0, a);
    }
    const glow = new THREE.PointLight(0xffaa5c, 1.4, 0, 2);
    glow.position.set(0, 0.5, 0);
    a.add(glow);
    contact(a, 0.5, 0.5, 0, 0, 0.45);
  }

  // fiddle-leaf fig in an indigo-glazed pot, back right corner
  {
    const p = new THREE.Group();
    p.position.set(-1.02, 0, 1.38);
    lounge.add(p);
    place(lathe([[0, 0], [0.16, 0], [0.2, 0.36], [0.225, 0.4], [0.2, 0.4], [0.19, 0.38], [0, 0.37]], M.glazeIndigo, 40), 0, 0, 0, p);
    cyl(0.188, 0.188, 0.01, std({ color: 0x2a1b12, roughness: 1 }), 0, 0.37, 0, p, 32);
    const bark = std({ color: 0x5a4433, roughness: 0.9 });
    const trunk = cyl(0.018, 0.026, 1.25, bark, 0.02, 0.98, 0, p, 10);
    trunk.rotation.z = -0.05;
    const r = seeded(8);
    const leafMats = [1, 2, 3].map((sd) => {
      const t = tex(leafCanvas(sd));
      const m = std({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55 });
      m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5 });
      return m;
    });
    const leafGeo = new THREE.PlaneGeometry(0.2, 0.3);
    leafGeo.translate(0, 0.15, 0);
    for (let i = 0; i < 46; i++) {
      const h = 0.75 + (i / 46) * 1.0 + r() * 0.08;
      const a = i * 2.4 + r() * 0.5;
      const g = new THREE.Group();
      g.position.set(0.02 + Math.cos(a) * 0.03, h, Math.sin(a) * 0.03);
      g.rotation.set(0.8 + r() * 0.6, a, (r() - 0.5) * 0.4, "YXZ");
      const mat = leafMats[i % 3];
      const leaf = mesh(leafGeo, mat);
      leaf.customDepthMaterial = mat.userData.depth;
      leaf.scale.setScalar(0.8 + r() * 0.5);
      g.add(leaf);
      p.add(g);
    }
    contact(p, 0.8, 0.8, 0, 0, 0.5, true);
  }

  // crate of records by the console
  {
    const c = new THREE.Group();
    c.position.set(-0.98, 0, 0.0);
    c.rotation.y = -0.35;
    lounge.add(c);
    for (const s of [-1, 1]) {
      box(0.012, 0.28, 0.36, M.teak, s * 0.2, 0.14, 0, c);
      for (const y of [0.05, 0.14, 0.23]) box(0.4, 0.06, 0.012, M.teak, 0, y, s * 0.18, c);
    }
    box(0.4, 0.012, 0.36, M.teak, 0, 0.006, 0, c);
    const r = seeded(40);
    for (let i = 0; i < 16; i++) {
      const rec = box(0.31, 0.31, 0.006, [M.paper, M.paper, M.paper, M.paper, std({ map: i > 12 ? tex(coverCanvas(70 + i)) : null, color: i > 12 ? 0xffffff : weighted(SPINES, r), roughness: 0.7 }), M.paper], 0, 0.17, -0.15 + i * 0.019, c);
      rec.rotation.x = -0.3 + i * 0.025;
    }
    contact(c, 0.6, 0.6, 0, 0, 0.5);
  }

  // --- The record that gets played -------------------------------------------------------
  const labelCanvas = makeCanvas(1024, 1024, () => {});
  const labelTex = tex(labelCanvas);
  const setLabel = (title) => {
    drawRecord(labelCanvas.getContext("2d"), 1024, { color: "#111111", label: "#c2362b", title: title || "Encore" });
    labelTex.needsUpdate = true;
  };
  setLabel("Encore");
  const vinylTop = new THREE.MeshPhysicalMaterial({ map: labelTex, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25, transparent: true, alphaTest: 0.5 });
  const record = mesh(new THREE.CylinderGeometry(0.149, 0.149, 0.0025, 96), [M.black, vinylTop, vinylTop]);
  record.visible = false;
  scene.add(record);

  // Fonts may arrive after the first draw; repaint the type that needs them.
  document.fonts.load("600 20px 'Brygada 1918'").then(() => { stand.plateTex.image = plateCanvas("NOW PLAYING"); stand.plateTex.needsUpdate = true; });

  // --- Stickers ------------------------------------------------------------------------------
  // Every sticker goes on the turntable itself, in its own units (it is drawn DS times larger):
  // ["top", x, z, size] on the top plate round the platter, ["front", x, y, size] on the
  // plinth's front, ["side", z, y, size] on its right side. Both sides face the 45° camera.
  const PLINTH = { x: 0.24, z: 0.185 };
  const SLOTS = [
    ["top", -0.195, -0.145, 0.085], ["top", 0.205, -0.02, 0.075], ["front", -0.17, 0.06, 0.072], ["side", 0.08, 0.06, 0.072],
    ["top", 0.07, -0.155, 0.068], ["front", -0.055, 0.06, 0.072], ["side", -0.04, 0.06, 0.072], ["top", 0.205, 0.15, 0.068],
    ["front", 0.055, 0.058, 0.066], ["side", -0.14, 0.06, 0.066], ["top", 0.09, 0.155, 0.066], ["top", -0.205, 0.105, 0.07],
  ];
  const stickers = [];
  function clearStickers() {
    for (const s of stickers) { s.parent.remove(s); s.material.map.dispose(); s.material.dispose(); }
    stickers.length = 0;
  }
  async function addStickers(canvases) {
    clearStickers();
    const n = Math.min(canvases.length, SLOTS.length);
    for (let i = 0; i < n; i++) {
      const [where, x, z, size] = SLOTS[i];
      const t = new THREE.CanvasTexture(canvases[i]);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      const sticker = new THREE.Mesh(new THREE.PlaneGeometry(size, size), std({
        map: t, transparent: true, alphaTest: 0.4, roughness: 0.85, envMapIntensity: 0.4,
        polygonOffset: true, polygonOffsetFactor: -2 - i, polygonOffsetUnits: -2,
      }));
      const tilt = (Math.random() - 0.5) * 0.7;
      sticker.receiveShadow = true;
      if (where === "top") { sticker.rotation.set(-Math.PI / 2, 0, tilt); place(sticker, x, DECK_TOP + 0.0012, z, deck.group); }
      else if (where === "front") { sticker.rotation.set(0, 0, tilt * 0.5); place(sticker, x, z, PLINTH.z + 0.0015, deck.group); }
      else { sticker.rotation.set(0, Math.PI / 2, tilt * 0.5); place(sticker, PLINTH.x + 0.0015, z, x, deck.group); }
      sticker.scale.setScalar(0.001);
      stickers.push(sticker);
      tween(0.55, (k) => sticker.scale.setScalar(Math.max(0.001, backOut(k))), (k) => k);
      await wait(0.16);
    }
  }

  // --- Camera stops ------------------------------------------------------------------------------
  scene.updateMatrixWorld(true);
  const worldOf = (obj, local) => obj.localToWorld(local.clone());
  // Close-ups keep the room's own isometric angle and only glide in: the target moves to
  // the thing that matters and the zoom is a multiple of the whole-room fit, so they
  // scale with the frame on any screen.
  const CLOSE_ZOOM = 3.0;   // "close": the middle of the room, zoomed until it fills the screen (behind the card)
  function resolveView(name) {
    const room = roomView();
    if (name === "close") return { target: room.target, dir: room.dir, zoom: room.zoom * CLOSE_ZOOM };
    if (name === "deck") {
      // straight in front of the console, a little above table height: the record player and the
      // cover on its stand beside it. Zoomed so the cover is big enough to print the shows on.
      const platter = worldOf(deck.group, V(0, DECK_TOP, 0));
      const cover = stand.anchor.getWorldPosition(V());
      const w = container.clientWidth || 1, h = container.clientHeight || 1;
      const coverPx = Math.min(h * 0.62, w * 0.4);   // big enough to read the whole list printed on it
      return { target: platter.lerp(cover, 0.5), dir: FRONT_DIR.clone(), zoom: coverPx / (SLEEVE * DS) / (h / FRUSTUM) };
    }
    if (name === "cover") {   // phones: the same angle, close on the cover so the shows are readable
      const w = container.clientWidth || 1, h = container.clientHeight || 1;
      return { target: stand.anchor.getWorldPosition(V()), dir: FRONT_DIR.clone(), zoom: (w * 0.88) / (SLEEVE * DS) / (h / FRUSTUM) };
    }
    if (name === "behind") return { target: room.target, dir: room.dir, zoom: room.zoom * 1.45 };   // fills the screen behind the sleeve
    const close = closeView(name);
    if (!close) return room;
    return { target: close.target, dir: (close.dir || room.dir).clone(), zoom: room.zoom * close.k };
  }
  function closeView(name) {
    const deckTop = worldOf(deck.group, V(0, DECK_TOP, 0));
    if (name === "table") return { target: deckTop.clone().add(V(0, 0.4, 0)), k: 1.6 };   // console + record wall
    if (name === "pick") return { target: V(X0 + 0.55, 1.15, -0.85), k: 1.9 };            // the shelf, record coming out
    // playing and results: look down on the record player at 45°, from the room's corner
    if (name === "top" || name === "results") return { target: deckTop.clone().add(V(0.02, -0.04, 0.02)), dir: DECK_DIR, k: 5.4 };
    return null;
  }

  // Fit the whole cut-away room into the frame: project its 8 corners onto the
  // screen axes for this camera angle, then centre on them and zoom to fit.
  const ROOM_DIR = V(1, 0.84, 1).normalize();
  const DECK_DIR = V(1, Math.SQRT2, 1).normalize();   // 45° down, 45° round: the record player from above
  const FRONT_DIR = V(0, Math.tan(THREE.MathUtils.degToRad(22)), 1).normalize();   // straight in front of the console, 22° down: table height
  const corners = [];
  for (const x of [X0 - ROOM.wall, -X0]) for (const y of [-ROOM.slab, ROOM.h]) for (const z of [Z0 - ROOM.wall, -Z0]) corners.push(V(x, y, z));
  function roomView() {
    const zAxis = ROOM_DIR.clone();
    const xAxis = V(0, 1, 0).cross(zAxis).normalize();
    const yAxis = zAxis.clone().cross(xAxis);
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const p of corners) {
      const u = p.dot(xAxis), v = p.dot(yAxis);
      minU = Math.min(minU, u); maxU = Math.max(maxU, u);
      minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const target = xAxis.clone().multiplyScalar((minU + maxU) / 2).addScaledVector(yAxis, (minV + maxV) / 2);
    const h = container.clientHeight || 1;
    const f = frame || { width: container.clientWidth, height: h };
    const pxPerUnit = h / FRUSTUM;   // at zoom 1
    const zoom = 0.92 * Math.min(f.width / ((maxU - minU) * pxPerUnit), f.height / ((maxV - minV) * pxPerUnit));   // 8% breathing room
    return { target, dir: zAxis, zoom };
  }

  function goTo(name, duration = 2.4) {
    current = name;
    moving = true;
    const to = resolveView(name);
    const t0 = view.target.clone(), d0 = view.dir.clone(), z0 = view.zoom;
    return tween(duration, (t) => {
      view.target.lerpVectors(t0, to.target, t);
      view.dir.lerpVectors(d0, to.dir, t).normalize();
      view.zoom = z0 * Math.pow(to.zoom / z0, t);
    }).then(() => { moving = false; });
  }

  // put the camera's centre in the middle of the frame
  function applyOffset() {
    const w = container.clientWidth, h = container.clientHeight;
    const f = frame || { x: 0, y: 0, width: w, height: h };
    camera.setViewOffset(w, h, w / 2 - (f.x + f.width / 2), h / 2 - (f.y + f.height / 2), w, h);
    camera.updateProjectionMatrix();
  }
  // move the frame: at once, or gliding over `duration` seconds while the camera moves
  let frameTween = 0;
  function setFrame(rect, duration = 0) {
    const to = { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
    if (!duration || !frame) { frame = to; resize(); return; }
    const from = { ...frame }, id = ++frameTween;
    tween(duration, (t) => {
      if (id !== frameTween) return;
      frame = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t,
                width: from.width + (to.width - from.width) * t, height: from.height + (to.height - from.height) * t };
      applyOffset();
    }).then(() => { if (id === frameTween) resize(); });
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h);
    const aspect = w / h;
    camera.left = (-FRUSTUM * aspect) / 2;
    camera.right = (FRUSTUM * aspect) / 2;
    camera.top = FRUSTUM / 2;
    camera.bottom = -FRUSTUM / 2;
    applyOffset();
    if (!moving) {   // keep whatever view we're resting on fitted to the new frame
      const r = resolveView(current);
      view.target.copy(r.target); view.dir.copy(r.dir); view.zoom = r.zoom;
    }
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);

  // --- The sleeve that carries the questions ---------------------------------------------------
  // A record comes off the shelf and floats to the front of the screen. Its front cover asks
  // "Where are you tonight?"; its back lists the shows, like a tracklist. While parked it is
  // pinned to the middle of the screen at exactly the pixel size of the HTML card laid over it,
  // so the page can fade the real form in on top without a seam.
  const UP = V(0, 1, 0);
  const SLEEVE = 0.31;
  const artMat = (c) => new THREE.MeshBasicMaterial({ map: tex(c), toneMapped: false });
  const sleeveEdge = std({ color: 0xe2d6bc, roughness: 0.8 });
  const sleeve = mesh(new THREE.BoxGeometry(SLEEVE, SLEEVE, 0.006), [sleeveEdge, sleeveEdge, sleeveEdge, sleeveEdge, artMat(sleeveArt("front")), artMat(sleeveArt("back"))]);
  sleeve.visible = false;
  scene.add(sleeve);
  const peek = new THREE.Group();          // holds the record when it peeks out of the sleeve
  sleeve.add(peek);
  let cardRect = { x: 0, y: 0, size: 420, w: 420, h: 420 };   // where the HTML card sits, in CSS px
  let onStand = false;                         // the sleeve is on its "now playing" stand beside the record player
  const card = { parked: false, flip: 0 }; // flip 0: front faces you; PI: back faces you
  let peeking = false, played = false;
  const park = { p: V(), q: new THREE.Quaternion(), s: 1 };
  const flipQ = new THREE.Quaternion();

  function parkPose() {
    camera.updateMatrixWorld();
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    park.p.set((cardRect.x / w) * 2 - 1, -(cardRect.y / h) * 2 + 1, -0.8).unproject(camera);   // the card's centre, in front of the room
    const pxPerUnit = (h / FRUSTUM) * camera.zoom;
    park.s = cardRect.size / pxPerUnit / SLEEVE;
    park.q.copy(camera.quaternion).multiply(flipQ.setFromAxisAngle(UP, card.flip));
    return park;
  }
  function dim(on) {                       // the room sinks back while the card is up
    const e0 = renderer.toneMappingExposure, e1 = on ? 1.05 : 1.2;
    return tween(0.9, (t) => { renderer.toneMappingExposure = e0 + (e1 - e0) * t; });
  }
  function pose() { return { p: sleeve.position.clone(), q: sleeve.quaternion.clone(), s: sleeve.scale.x }; }

  function pickFromShelf() {
    scene.updateMatrixWorld(true);
    const goal = V(X0, 1.3, -0.95);        // an upright record at chest height, near the console
    let best = null, bestScore = Infinity;
    const m = new THREE.Matrix4(), p = V(), q = new THREE.Quaternion(), s = V();
    for (const { mesh: im, list } of shelf.records) {
      list.forEach((rec, i) => {
        if (rec.lean || rec.taken) return;
        im.getMatrixAt(i, m);
        m.premultiply(im.matrixWorld).decompose(p, q, s);
        const score = Math.abs(p.y - goal.y) * 3 + Math.abs(p.z - goal.z);
        if (score < bestScore) { bestScore = score; best = { im, i, pos: p.clone(), quat: q.clone(), rec }; }
      });
    }
    best.rec.taken = true;
    best.im.setMatrixAt(best.i, new THREE.Matrix4().makeScale(0, 0, 0));
    best.im.instanceMatrix.needsUpdate = true;
    return best;
  }

  function flyToPark(from, duration) {
    card.parked = false;
    return tween(duration, (t) => {
      const pk = parkPose();
      sleeve.position.lerpVectors(from.p, pk.p, t);
      sleeve.quaternion.slerpQuaternions(from.q, pk.q, t);
      sleeve.scale.setScalar(from.s * Math.pow(pk.s / from.s, t));
    }).then(() => { card.parked = true; });
  }

  // Loading: the camera drifts to the shelf, a sleeve slides out and floats to the front.
  async function pullSleeve() {
    const best = pickFromShelf();
    const q0 = best.quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2));
    sleeve.position.copy(best.pos);
    sleeve.quaternion.copy(q0);
    sleeve.scale.setScalar(1);
    sleeve.visible = true;
    card.flip = 0;
    onStand = false;
    goTo("close", 5.0);                    // one continuous push-in, no stops, while the sleeve comes off the shelf
    await wait(0.9);
    const out = best.pos.clone().add(V(0.42, 0.02, 0));
    await tween(1.1, (t) => sleeve.position.lerpVectors(best.pos, out, t), easeOut);
    dim(true);
    await flyToPark({ p: out, q: q0, s: 1 }, 3.0);
  }
  // ...and while Spotify answers, its record peeks out and turns.
  function peekRecord(on) {
    if (on) {
      record.visible = true;
      peek.add(record);
      record.position.set(0, 0, -0.0004);
      record.rotation.set(Math.PI / 2, 0, 0);
      record.scale.setScalar(1);
      peeking = true;
      return tween(1.0, (t) => { peek.position.x = 0.15 * t; }, easeOut);
    }
    const x0 = peek.position.x;
    return tween(0.7, (t) => { peek.position.x = x0 * (1 - t); }).then(() => { peeking = false; record.visible = false; });
  }
  function flipCard(side) {                // turn the parked sleeve over: "front" or "back"
    if (onStand) return Promise.resolve();   // on its stand the page just prints the other side
    const f0 = card.flip, f1 = side === "back" ? Math.PI : 0;
    return tween(1.0, (t) => { card.flip = f0 + (f1 - f0) * t; });
  }
  async function dropSleeve() {            // something failed: the sleeve slips away
    const from = pose();
    card.parked = false;
    dim(false);
    await tween(0.7, (t) => sleeve.scale.setScalar(from.s * (1 - t) + 0.001));
    sleeve.visible = false;
  }
  // after the search: the sleeve comes off the stand and shows its back (the shows) or its front again
  // (the back keeps the camera over the turntable, so the stickers stay in view)
  async function sleeveToCard(side = "back") {
    if (onStand) {                         // the cover stays on its stand: the page prints on it
      const phone = container.clientWidth <= 600 && container.clientWidth < container.clientHeight;
      const stop = phone ? "cover" : "deck";
      if (current !== stop) await goTo(stop, phone ? 1.6 : 2.4);
      coverOnStand();
      return;
    }
    const from = pose();
    card.flip = side === "back" ? Math.PI : 0;
    goTo("close", 2.4);
    dim(true);
    await flyToPark(from, 2.4);
  }
  // Lay the card exactly over the cover on its stand, as the camera sees it now.
  function coverOnStand() {
    camera.updateMatrixWorld();
    sleeve.updateMatrixWorld();
    const w = container.clientWidth || 1, h = container.clientHeight || 1, half = SLEEVE / 2;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const v = sleeve.localToWorld(V(cx * half, cy * half, 0.003)).project(camera);
      const px = ((v.x + 1) / 2) * w, py = ((1 - v.y) / 2) * h;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    Object.assign(cardRect, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 });
  }

  // --- Step 5: the sleeve carries its record to the turntable ------------------------------------
  let spin = 0, targetSpin = 0;
  const stationQ = () => station.getWorldQuaternion(new THREE.Quaternion());
  function standPose() {
    return { p: stand.anchor.getWorldPosition(V()), q: stationQ().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0))), s: DS };
  }

  async function playRecord(title = "Encore") {
    setLabel(title);
    const from = pose();
    card.parked = false;
    dim(false);
    if (played && onStand) { goTo("deck", 1.2); targetSpin = SPIN; return; }   // already there
    if (played) {                          // the record is already spinning: just put the sleeve back
      goTo("deck", 2.6);
      const to = standPose();
      await tween(1.8, (t) => {
        sleeve.position.lerpVectors(from.p, to.p, t);
        sleeve.quaternion.slerpQuaternions(from.q, to.q, t);
        sleeve.scale.setScalar(from.s * Math.pow(to.s / from.s, t));
      });
      targetSpin = SPIN;
      return;
    }
    played = true;
    const sq = stationQ();
    const front = V(0, 0, 1).applyQuaternion(sq);
    goTo("deck", 2.8);
    // B: carry it over the turntable and lay it flat
    const deckPos = worldOf(deck.group, V(PLATTER.x, DECK_TOP, 0));
    const above = deckPos.clone().add(V(0, 0.42, 0));
    const curve = new THREE.QuadraticBezierCurve3(from.p, from.p.clone().lerp(above, 0.6).add(V(0, 0.5, 0)), above);
    const qFlat = sq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));
    await tween(2.0, (t) => {
      sleeve.position.copy(curve.getPoint(t));
      sleeve.quaternion.slerpQuaternions(from.q, qFlat, t);
      sleeve.scale.setScalar(from.s * Math.pow(DS / from.s, t));
    });
    // C: the record slides out of the sleeve
    scene.add(record);
    record.visible = true;
    record.rotation.set(0, 0, 0);
    record.scale.setScalar(DS);
    const r0 = above.clone().add(V(0, -0.002, 0)), r1 = r0.clone().addScaledVector(front, 0.3 * DS);
    await tween(1.0, (t) => record.position.lerpVectors(r0, r1, t), easeOut);
    // D: the sleeve goes on the "now playing" stand, the record drops onto the platter
    const to = standPose();
    const sFrom = sleeve.position.clone(), sqFrom = sleeve.quaternion.clone();
    const onPlatter = worldOf(deck.platter, V(0, 0.0285, 0));
    const recFrom = record.position.clone();
    await tween(1.3, (t) => {
      sleeve.position.lerpVectors(sFrom, to.p, t);
      sleeve.position.y += Math.sin(t * Math.PI) * 0.16;
      sleeve.quaternion.slerpQuaternions(sqFrom, to.q, t);
      record.position.lerpVectors(recFrom, onPlatter, t);
      record.position.y += Math.sin(t * Math.PI) * 0.05;
    });
    onStand = true;
    deck.platter.attach(record);
    record.position.set(0, 0.0285, 0);
    record.rotation.set(0, 0, 0);
    record.scale.set(1, 1, 1);
    // E: power on, tonearm up, over and down; the platter spins up
    deck.led.material.emissive.set(0xff2a1a);
    deck.led.material.emissiveIntensity = 3;
    targetSpin = SPIN;
    await tween(0.35, (t) => { deck.lift.rotation.x = -0.12 * t; });
    await tween(1.0, (t) => { deck.arm.rotation.y = ARM.play * t; });
    await tween(0.45, (t) => { deck.lift.rotation.x = -0.12 * (1 - t); });
  }

  // --- Render loop -------------------------------------------------------------------------------
  const clock = new THREE.Clock();
  // Hover: while the cursor is over the room, it swivels a little toward it (like turning
  // a model on a turntable), then eases back when the cursor leaves.
  const pointer = { x: 0, y: 0, inside: false };
  window.addEventListener("pointermove", (e) => {
    const f = frame || { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
    const nx = (e.clientX - (f.x + f.width / 2)) / (f.width / 2);
    const ny = (e.clientY - (f.y + f.height / 2)) / (f.height / 2);
    pointer.inside = Math.abs(nx) <= 1 && Math.abs(ny) <= 1;
    pointer.x = THREE.MathUtils.clamp(nx, -1, 1);
    pointer.y = THREE.MathUtils.clamp(ny, -1, 1);
  });
  document.addEventListener("pointerleave", () => { pointer.inside = false; });
  const turn = { yaw: 0, pitch: 0 };
  const YAW = 0.2, PITCH = 0.1;        // radians at the frame's edge
  const dirNow = V(), yAxis = V(0, 1, 0);

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;
    const now = performance.now();
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      const k = Math.min(1, (now - tw.start) / tw.duration);
      tw.onUpdate(tw.easing(k));
      if (k >= 1) { tweens.splice(i, 1); tw.resolve(); }
    }
    spin += (targetSpin - spin) * Math.min(1, dt * 1.5);
    deck.platter.rotation.y -= spin * dt;

    const level = spin / SPIN;
    amp.needles.forEach((n, i) => {
      const beat = 0.5 + 0.25 * Math.sin(time * 7.3 + i) + 0.15 * Math.sin(time * 13.1 + i * 2) + 0.1 * Math.sin(time * 2.1);
      n.rotation.z = 0.62 - level * beat * 1.0;
    });

    const strength = current === "room" ? 1 : 0;      // zoomed in: the room holds still under the card
    const k = Math.min(1, dt * 3.5);
    turn.yaw += ((pointer.inside ? -pointer.x * YAW * strength : 0) - turn.yaw) * k;
    turn.pitch += ((pointer.inside ? pointer.y * PITCH * strength : 0) - turn.pitch) * k;
    dirNow.copy(view.dir).applyAxisAngle(yAxis, turn.yaw + Math.sin(time * 0.25) * 0.012 * strength);   // slow idle drift, start screen only
    dirNow.y += turn.pitch;
    dirNow.normalize();
    camera.zoom = view.zoom;
    camera.position.copy(view.target).addScaledVector(dirNow, 30);
    camera.lookAt(view.target);
    camera.updateProjectionMatrix();
    if (card.parked) {
      const pk = parkPose();
      sleeve.position.copy(pk.p); sleeve.quaternion.copy(pk.q); sleeve.scale.setScalar(pk.s);
    }
    if (peeking) record.rotation.y -= SPIN * dt;
    renderer.render(scene, camera);
  });

  resize();
  return {
    goTo,
    pullSleeve,
    peekRecord,
    flipCard,
    dropSleeve,
    sleeveToCard,
    playRecord,
    setCard: (r) => { cardRect = { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width, w: r.width, h: r.height }; },
    cardBox: () => ({ ...cardRect }),      // where (and how big) the page should lay the HTML card
    art: { front: sleeveArt("front").toDataURL(), back: sleeveArt("back").toDataURL() },
    addStickers,
    clearStickers,
    setLabel,
    stopSpin: () => { targetSpin = 0; },
    setFrame,
    resize,
  };
}
