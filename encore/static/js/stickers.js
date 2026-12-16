// Genre sticker library.
// Every sticker is drawn on a <canvas>, so it can be used as a 3D texture,
// shown in the gallery, or exported as a PNG later.
//
//   genreFor(["tech house", "edm"])           -> "house"
//   renderSticker({ genre: "house", text: "John Summit", seed: 3 }) -> <canvas>
//
// Icons and shapes live in a 100 x 100 box.

// ---------------------------------------------------------------------------
// Shapes (the die-cut outline of the sticker)
// ---------------------------------------------------------------------------
function starPath(points, outer, inner, cx = 50, cy = 50, rot = -Math.PI / 2) {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = rot + (i * Math.PI) / points;
    d += `${i ? "L" : "M"}${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  }
  return d + "Z";
}

function scallopPath(bumps, r, depth) {
  let d = "";
  const steps = bumps * 12;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r - depth * (0.5 - 0.5 * Math.cos(a * bumps));
    d += `${i ? "L" : "M"}${(50 + rr * Math.cos(a)).toFixed(2)} ${(50 + rr * Math.sin(a)).toFixed(2)}`;
  }
  return d + "Z";
}

export const SHAPES = {
  circle: "M50 4a46 46 0 1 1 0 92a46 46 0 1 1 0-92Z",
  burst: starPath(16, 48, 41),
  scallop: scallopPath(12, 47, 5),
  star: starPath(5, 50, 24, 50, 54),
  square: "M18 6H82Q94 6 94 18V82Q94 94 82 94H18Q6 94 6 82V18Q6 6 18 6Z",
  pill: "M30 16H70A34 34 0 0 1 70 84H30A34 34 0 0 1 30 16Z",
  shield: "M50 4L90 16V48C90 72 72 88 50 96C28 88 10 72 10 48V16Z",
  heart: "M50 92C10 66 2 40 14 22C26 6 44 12 50 26C56 12 74 6 86 22C98 40 90 66 50 92Z",
  ticket: "M8 22H92V40A10 10 0 0 0 92 60V78H8V60A10 10 0 0 0 8 40Z",
  hexagon: "M50 4L90 27V73L50 96L10 73V27Z",
  cloud: "M26 80C10 80 4 66 12 56C4 42 18 28 32 34C36 18 58 14 66 28C80 22 94 36 88 50C98 58 92 80 76 80Z",
  bolt: "M58 2L14 58H44L36 98L86 38H56L66 2Z",
};

// ---------------------------------------------------------------------------
// Icons. Each op: [type, color, ...args]
//   c = circle (x, y, r)      e = ellipse (x, y, rx, ry, rotation)
//   r = rect (x, y, w, h, radius)   p = filled path (d)   s = stroked path (d, width)
// colors: f = icon color, a = accent, b = sticker background, i = ink
// ---------------------------------------------------------------------------
export const ICONS = {
  note: [["c", "f", 34, 72, 11], ["c", "f", 70, 64, 11], ["r", "f", 39, 24, 6, 48, 2], ["r", "f", 75, 16, 6, 48, 2],
    ["p", "f", "M39 24L81 14V27L39 37Z"]],
  guitar: [["p", "f", "M58 40L84 12L90 18L64 46Z"], ["c", "f", 42, 64, 22], ["c", "f", 56, 48, 14],
    ["c", "a", 46, 60, 7], ["r", "a", 26, 70, 18, 5, 2]],
  bolt: [["p", "f", "M58 6L22 56H46L38 94L80 40H54L64 6Z"]],
  mic: [["c", "f", 50, 32, 18], ["s", "a", "M36 28H64M36 36H64", 3], ["r", "f", 43, 48, 14, 30, 4], ["r", "f", 34, 80, 32, 7, 3]],
  boombox: [["s", "f", "M28 34L34 18H66L72 34", 6], ["r", "f", 10, 32, 80, 48, 8], ["c", "a", 30, 58, 12], ["c", "a", 70, 58, 12],
    ["c", "b", 30, 58, 5], ["c", "b", 70, 58, 5], ["r", "a", 42, 40, 16, 6, 2]],
  heart: [["p", "f", "M50 84C14 60 14 26 34 24C44 23 49 30 50 36C51 30 56 23 66 24C86 26 86 60 50 84Z"],
    ["e", "b", 36, 38, 6, 4, -0.6]],
  star: [["p", "f", starPath(5, 40, 17, 50, 54)], ["c", "b", 42, 44, 4]],
  discoball: [["s", "f", "M50 4V24", 3], ["c", "f", 50, 56, 30],
    ["s", "a", "M24 44H76M21 56H79M24 68H76M50 26V86M36 30Q28 56 36 82M64 30Q72 56 64 82", 2.5],
    ["c", "b", 40, 44, 5]],
  hat: [["p", "f", "M6 64Q50 90 94 64Q76 74 50 74Q24 74 6 64Z"], ["p", "f", "M28 66Q26 32 40 30Q50 38 60 30Q74 32 72 66Q50 72 28 66Z"],
    ["r", "a", 29, 56, 42, 6, 3]],
  sax: [["s", "f", "M38 12V58Q38 84 58 84Q74 84 74 66", 11], ["e", "f", 74, 60, 13, 7, 0], ["c", "a", 38, 30, 3], ["c", "a", 38, 42, 3],
    ["c", "a", 40, 54, 3], ["r", "f", 30, 6, 16, 8, 2]],
  headphones: [["s", "f", "M20 62Q20 16 50 16Q80 16 80 62", 8], ["r", "f", 12, 54, 18, 30, 7], ["r", "f", 70, 54, 18, 30, 7],
    ["r", "a", 18, 60, 6, 18, 3], ["r", "a", 76, 60, 6, 18, 3]],
  cassette: [["r", "f", 8, 22, 84, 56, 7], ["r", "a", 20, 30, 60, 24, 4], ["c", "f", 36, 42, 7], ["c", "f", 64, 42, 7],
    ["c", "a", 36, 42, 3], ["c", "a", 64, 42, 3], ["p", "a", "M28 78L34 64H66L72 78Z"]],
  flame: [["p", "f", "M50 94C22 94 16 66 30 50C32 62 38 66 42 62C36 44 46 24 58 8C60 28 82 40 82 64C82 84 68 94 50 94Z"],
    ["p", "a", "M50 92C38 92 34 80 40 70C42 76 46 78 48 74C46 66 50 56 56 50C58 62 66 66 66 76C66 86 60 92 50 92Z"]],
  skull: [["c", "f", 50, 42, 30], ["r", "f", 36, 58, 28, 24, 5], ["c", "b", 39, 44, 8], ["c", "b", 61, 44, 8],
    ["p", "b", "M50 54L45 63H55Z"], ["s", "b", "M43 72V82M50 72V82M57 72V82", 3]],
  sun: [["p", "f", starPath(14, 46, 32)], ["c", "a", 50, 50, 24], ["c", "b", 42, 44, 3], ["c", "b", 58, 44, 3],
    ["s", "b", "M40 56Q50 64 60 56", 3]],
  palm: [["p", "f", "M46 94Q42 62 52 36L58 38Q50 62 56 94Z"], ["p", "a", "M54 36Q34 18 10 28Q34 26 54 38Z"],
    ["p", "a", "M54 36Q70 14 92 22Q70 24 56 40Z"], ["p", "a", "M54 38Q30 36 16 54Q34 42 54 42Z"],
    ["p", "a", "M56 38Q80 36 90 56Q74 44 56 42Z"], ["c", "f", 52, 40, 4]],
  piano: [["r", "f", 10, 28, 80, 46, 5], ["r", "b", 14, 32, 72, 38, 2], ["s", "f", "M26 32V70M38 32V70M50 32V70M62 32V70M74 32V70", 2],
    ["r", "f", 22, 32, 8, 22, 1], ["r", "f", 34, 32, 8, 22, 1], ["r", "f", 58, 32, 8, 22, 1], ["r", "f", 70, 32, 8, 22, 1]],
  crown: [["p", "f", "M14 72L18 28L36 50L50 20L64 50L82 28L86 72Z"], ["r", "f", 14, 72, 72, 10, 3],
    ["c", "a", 18, 26, 5], ["c", "a", 50, 18, 5], ["c", "a", 82, 26, 5], ["c", "a", 50, 58, 5]],
  mountain: [["c", "a", 72, 28, 10], ["p", "f", "M4 84L36 34L52 56L64 42L96 84Z"], ["p", "b", "M36 34L30 44L36 48L42 43Z"]],
  wave: [["s", "f", "M8 40Q22 26 36 40T64 40T92 40", 7], ["s", "a", "M8 60Q22 46 36 60T64 60T92 60", 7],
    ["s", "f", "M8 80Q22 66 36 80T64 80T92 80", 7]],
  cross: [["p", "a", starPath(12, 46, 30)], ["r", "f", 43, 14, 14, 74, 3], ["r", "f", 24, 32, 52, 14, 3]],
  vinyl: [["c", "f", 50, 50, 42], ["s", "a", "M50 16A34 34 0 0 1 84 50M50 24A26 26 0 0 1 76 50M24 50A26 26 0 0 0 50 76", 2],
    ["c", "a", 50, 50, 14], ["c", "b", 50, 50, 3]],
  moon: [["c", "f", 46, 50, 34], ["c", "b", 62, 40, 28], ["p", "a", starPath(4, 10, 3, 74, 70)], ["p", "a", starPath(4, 7, 2, 84, 26)]],
  flower: [["c", "f", 50, 26, 15], ["c", "f", 73, 43, 15], ["c", "f", 64, 70, 15], ["c", "f", 36, 70, 15], ["c", "f", 27, 43, 15],
    ["c", "a", 50, 50, 13]],
  sparkle: [["p", "f", "M50 6Q54 46 94 50Q54 54 50 94Q46 54 6 50Q46 46 50 6Z"], ["p", "a", "M80 12Q81 19 88 20Q81 21 80 28Q79 21 72 20Q79 19 80 12Z"]],
  drum: [["s", "f", "M20 10L48 40M80 10L52 40", 5], ["r", "f", 16, 44, 68, 40, 6], ["e", "a", 50, 44, 34, 9, 0],
    ["s", "a", "M16 58L34 84M84 58L66 84M38 52L50 84M62 52L50 84", 2.5]],
  eye: [["p", "f", "M4 50Q50 4 96 50Q50 96 4 50Z"], ["c", "a", 50, 50, 20], ["c", "b", 50, 50, 9], ["c", "f", 56, 44, 4]],
  smiley: [["c", "f", 50, 50, 42], ["e", "i", 36, 40, 5, 9, 0], ["e", "i", 64, 40, 5, 9, 0], ["s", "i", "M28 58Q50 82 72 58", 6]],
  planet: [["c", "f", 50, 50, 26], ["s", "a", "M12 62Q50 30 88 38Q96 42 86 48Q60 66 14 70Q4 70 12 62Z", 4], ["c", "a", 42, 42, 5]],
  coffee: [["s", "a", "M38 10Q32 18 38 26M52 8Q46 18 52 28M66 10Q60 18 66 26", 3.5], ["r", "f", 22, 34, 48, 50, 8],
    ["s", "f", "M70 46Q88 46 86 60Q84 72 70 70", 7], ["r", "a", 26, 42, 40, 8, 3]],
  rose: [["c", "f", 50, 38, 24], ["s", "a", "M50 26Q40 36 52 42Q62 34 52 30M40 40Q50 56 62 42", 3], ["s", "a", "M50 62V96", 5],
    ["p", "a", "M50 78Q30 70 24 82Q38 84 50 80Z"]],
  lips: [["p", "f", "M6 50Q30 22 50 38Q70 22 94 50Q70 82 50 80Q30 82 6 50Z"], ["s", "b", "M14 50Q50 58 86 50", 3]],
  rocket: [["p", "f", "M50 6Q72 26 70 62H30Q28 26 50 6Z"], ["c", "b", 50, 36, 8], ["p", "a", "M30 50L16 74L30 70Z"],
    ["p", "a", "M70 50L84 74L70 70Z"], ["p", "a", "M38 64L50 94L62 64Z"]],
  violin: [["s", "f", "M50 4V30", 6], ["p", "f", "M50 28C34 28 36 44 42 48C30 50 30 74 40 80C46 84 54 84 60 80C70 74 70 50 58 48C64 44 66 28 50 28Z"],
    ["s", "b", "M44 56Q42 62 44 66M56 56Q58 62 56 66", 2.5], ["s", "a", "M24 92L76 52", 3]],
  mask: [["p", "f", "M10 30Q50 18 90 30Q92 62 70 74Q56 80 50 66Q44 80 30 74Q8 62 10 30Z"], ["e", "b", 33, 44, 10, 7, 0.2],
    ["e", "b", 67, 44, 10, 7, -0.2]],
  tape: [["c", "f", 50, 50, 40], ["c", "b", 50, 50, 15], ["s", "a", "M50 14V30M50 70V86M14 50H30M70 50H86", 4]],
  ufo: [["e", "a", 50, 40, 18, 16, 0], ["e", "f", 50, 54, 42, 13, 0], ["c", "b", 30, 54, 3], ["c", "b", 50, 57, 3], ["c", "b", 70, 54, 3],
    ["p", "a", "M38 66L30 94H70L62 66Z"]],
};

// ---------------------------------------------------------------------------
// Genres. `match` words are checked in order, so specific genres come first.
// colors: bg, fg (icon), a (accent), i (ink: banner + text)
// ---------------------------------------------------------------------------
export const GENRES = [
  { key: "kpop", label: "K-POP", match: ["k-pop", "kpop", "k pop", "korean"], shape: "star", icon: "crown",
    colors: { bg: "#ff7eb6", fg: "#fff4fa", a: "#ffd23f", i: "#3a0ca3" } },
  { key: "jpop", label: "J-POP", match: ["j-pop", "jpop", "anime", "j-rock", "city pop", "japanese"], shape: "scallop", icon: "flower",
    colors: { bg: "#ffd6e7", fg: "#ff5d8f", a: "#ffcf56", i: "#5b2a86" } },
  { key: "hyperpop", label: "HYPERPOP", match: ["hyperpop", "digicore", "glitchcore", "pc music"], shape: "burst", icon: "sparkle",
    colors: { bg: "#c6ff00", fg: "#ff00c8", a: "#00e5ff", i: "#1a1a1a" } },
  { key: "bedroompop", label: "BEDROOM POP", match: ["bedroom pop", "bedroom"], shape: "cloud", icon: "moon",
    colors: { bg: "#bde0fe", fg: "#fff8e7", a: "#ffafcc", i: "#3d405b" } },
  { key: "dreampop", label: "DREAM POP", match: ["dream pop", "shoegaze", "dreamgaze"], shape: "cloud", icon: "planet",
    colors: { bg: "#cdb4db", fg: "#fefae0", a: "#ffc8dd", i: "#3c2a4d" } },
  { key: "artpop", label: "ART POP", match: ["art pop", "chamber pop", "baroque pop"], shape: "hexagon", icon: "eye",
    colors: { bg: "#f4a261", fg: "#264653", a: "#e9c46a", i: "#1d3557" } },
  { key: "synthwave", label: "SYNTHWAVE", match: ["synthwave", "vaporwave", "retrowave", "outrun", "synth-pop", "synthpop", "new wave"],
    shape: "square", icon: "sun", colors: { bg: "#2b1055", fg: "#ff6ec7", a: "#ffd319", i: "#00f0ff" } },
  { key: "house", label: "HOUSE", match: ["house", "deep house", "tech house", "afro house", "garage", "uk garage"], shape: "circle",
    icon: "discoball", colors: { bg: "#111827", fg: "#e5e7eb", a: "#a3e635", i: "#a3e635" } },
  { key: "techno", label: "TECHNO", match: ["techno", "industrial", "minimal", "hard techno"], shape: "square", icon: "headphones",
    colors: { bg: "#0b0b0b", fg: "#f5f5f5", a: "#ff3b30", i: "#ff3b30" } },
  { key: "trance", label: "TRANCE", match: ["trance", "psytrance", "progressive"], shape: "hexagon", icon: "ufo",
    colors: { bg: "#3a86ff", fg: "#caf0f8", a: "#ff006e", i: "#ffffff" } },
  { key: "dnb", label: "DRUM & BASS", match: ["drum and bass", "drum & bass", "dnb", "jungle", "breakbeat"], shape: "bolt", icon: "bolt",
    colors: { bg: "#ffbe0b", fg: "#1b1b1b", a: "#fb5607", i: "#1b1b1b" } },
  { key: "dubstep", label: "DUBSTEP", match: ["dubstep", "riddim", "bass music", "brostep", "trap edm"], shape: "burst", icon: "skull",
    colors: { bg: "#7209b7", fg: "#f0f0f0", a: "#4cc9f0", i: "#4cc9f0" } },
  { key: "disco", label: "DISCO", match: ["disco", "nu disco", "nu-disco", "boogie"], shape: "burst", icon: "discoball",
    colors: { bg: "#ffd60a", fg: "#c0c0c0", a: "#ff5d8f", i: "#6a040f" } },
  { key: "edm", label: "EDM", match: ["edm", "electro", "dance", "electronic", "big room", "future bass", "electropop"], shape: "bolt",
    icon: "bolt", colors: { bg: "#00f5d4", fg: "#7b2cbf", a: "#f15bb5", i: "#240046" } },
  { key: "ambient", label: "AMBIENT", match: ["ambient", "new age", "drone", "meditation", "sleep"], shape: "circle", icon: "wave",
    colors: { bg: "#d8f3dc", fg: "#2d6a4f", a: "#74c69d", i: "#1b4332" } },
  { key: "lofi", label: "LO-FI", match: ["lo-fi", "lofi", "chillhop", "chill", "study"], shape: "square", icon: "coffee",
    colors: { bg: "#e9d8a6", fg: "#7f5539", a: "#bc6c25", i: "#3d2c1e" } },
  { key: "hiphop", label: "HIP-HOP", match: ["hip hop", "hip-hop", "rap", "trap", "drill", "grime", "boom bap"], shape: "square",
    icon: "boombox", colors: { bg: "#fca311", fg: "#14213d", a: "#e5e5e5", i: "#14213d" } },
  { key: "rnb", label: "R&B", match: ["r&b", "rnb", "rhythm and blues", "neo soul", "neo-soul", "alternative r&b"], shape: "heart",
    icon: "lips", colors: { bg: "#9d0208", fg: "#ffb3c1", a: "#ffd6a5", i: "#fff1e6" } },
  { key: "soul", label: "SOUL", match: ["soul", "motown", "quiet storm"], shape: "circle", icon: "rose",
    colors: { bg: "#6f1d1b", fg: "#ffe6a7", a: "#bb9457", i: "#ffe6a7" } },
  { key: "funk", label: "FUNK", match: ["funk", "p-funk", "g-funk"], shape: "star", icon: "star",
    colors: { bg: "#ff9f1c", fg: "#ffbf69", a: "#2ec4b6", i: "#3d0066" } },
  { key: "gospel", label: "GOSPEL", match: ["gospel", "christian", "worship", "ccm", "spiritual"], shape: "circle", icon: "cross",
    colors: { bg: "#fff3b0", fg: "#e09f3e", a: "#ffffff", i: "#540b0e" } },
  { key: "jazz", label: "JAZZ", match: ["jazz", "bebop", "swing", "big band", "smooth jazz", "bossa nova"], shape: "scallop", icon: "sax",
    colors: { bg: "#1d3557", fg: "#f1c453", a: "#a8dadc", i: "#f1faee" } },
  { key: "blues", label: "BLUES", match: ["blues", "delta blues"], shape: "shield", icon: "guitar",
    colors: { bg: "#023e8a", fg: "#90e0ef", a: "#caf0f8", i: "#caf0f8" } },
  { key: "bluegrass", label: "BLUEGRASS", match: ["bluegrass", "banjo", "old-time"], shape: "ticket", icon: "mountain",
    colors: { bg: "#7cb518", fg: "#2b2d42", a: "#fcbf49", i: "#2b2d42" } },
  { key: "country", label: "COUNTRY", match: ["country", "outlaw", "honky", "nashville", "red dirt"], shape: "shield", icon: "hat",
    colors: { bg: "#c08552", fg: "#4b2e2b", a: "#f3e9dc", i: "#3a1f04" } },
  { key: "americana", label: "AMERICANA", match: ["americana", "roots", "heartland"], shape: "ticket", icon: "hat",
    colors: { bg: "#b5838d", fg: "#2b2118", a: "#e5989b", i: "#2b2118" } },
  { key: "folk", label: "FOLK", match: ["folk", "singer-songwriter", "acoustic", "indie folk"], shape: "scallop", icon: "mountain",
    colors: { bg: "#a7c957", fg: "#386641", a: "#f2e8cf", i: "#283618" } },
  { key: "metal", label: "METAL", match: ["metal", "metalcore", "deathcore", "doom", "black metal", "thrash"], shape: "shield",
    icon: "skull", colors: { bg: "#212529", fg: "#e9ecef", a: "#c1121f", i: "#c1121f" } },
  { key: "punk", label: "PUNK", match: ["punk", "hardcore", "pop punk", "ska punk", "riot grrrl"], shape: "burst", icon: "flame",
    colors: { bg: "#ff0054", fg: "#ffbd00", a: "#390099", i: "#ffffff" } },
  { key: "emo", label: "EMO", match: ["emo", "screamo", "midwest emo", "post-hardcore"], shape: "heart", icon: "heart",
    colors: { bg: "#1b1b1e", fg: "#e63946", a: "#f1faee", i: "#f1faee" } },
  { key: "grunge", label: "GRUNGE", match: ["grunge", "post-grunge", "sludge"], shape: "square", icon: "flame",
    colors: { bg: "#606c38", fg: "#dda15e", a: "#fefae0", i: "#fefae0" } },
  { key: "psych", label: "PSYCH", match: ["psychedelic", "psych", "neo-psychedelia", "space rock", "stoner"], shape: "scallop",
    icon: "eye", colors: { bg: "#ff7b00", fg: "#3c096c", a: "#ffea00", i: "#3c096c" } },
  { key: "indierock", label: "INDIE ROCK", match: ["indie rock", "garage rock", "post-punk", "math rock", "slacker"], shape: "ticket",
    icon: "cassette", colors: { bg: "#e76f51", fg: "#fefae0", a: "#264653", i: "#fefae0" } },
  { key: "indie", label: "INDIE", match: ["indie", "alternative", "alt", "lo-fi indie"], shape: "pill", icon: "cassette",
    colors: { bg: "#2a9d8f", fg: "#fefae0", a: "#e9c46a", i: "#fefae0" } },
  { key: "rock", label: "ROCK", match: ["rock", "classic rock", "hard rock", "glam"], shape: "star", icon: "guitar",
    colors: { bg: "#d62828", fg: "#fcbf49", a: "#003049", i: "#fff3e0" } },
  { key: "reggaeton", label: "REGGAETON", match: ["reggaeton", "urbano", "latin trap", "dembow"], shape: "burst", icon: "palm",
    colors: { bg: "#06d6a0", fg: "#073b4c", a: "#ffd166", i: "#073b4c" } },
  { key: "latin", label: "LATIN", match: ["latin", "salsa", "bachata", "cumbia", "merengue", "regional mexican", "corridos", "mariachi"],
    shape: "scallop", icon: "rose", colors: { bg: "#ef476f", fg: "#ffd166", a: "#06d6a0", i: "#ffffff" } },
  { key: "reggae", label: "REGGAE", match: ["reggae", "dancehall", "dub", "ska", "rocksteady"], shape: "circle", icon: "sun",
    colors: { bg: "#2d6a4f", fg: "#ffd60a", a: "#d00000", i: "#ffd60a" } },
  { key: "afrobeats", label: "AFROBEATS", match: ["afrobeats", "afrobeat", "afro", "amapiano", "afropop", "highlife"], shape: "hexagon",
    icon: "drum", colors: { bg: "#ffb703", fg: "#023047", a: "#fb8500", i: "#023047" } },
  { key: "classical", label: "CLASSICAL", match: ["classical", "orchestra", "orchestral", "baroque", "romantic era", "chamber", "opera"],
    shape: "shield", icon: "violin", colors: { bg: "#f8f1e5", fg: "#5e3023", a: "#c9a227", i: "#5e3023" } },
  { key: "soundtrack", label: "SOUNDTRACK", match: ["soundtrack", "score", "film", "video game", "musical", "broadway", "show tunes"],
    shape: "ticket", icon: "mask", colors: { bg: "#ffcb05", fg: "#9b2226", a: "#001219", i: "#001219" } },
  { key: "piano", label: "PIANO", match: ["piano", "neoclassical", "modern classical"], shape: "pill", icon: "piano",
    colors: { bg: "#e0e1dd", fg: "#0d1b2a", a: "#778da9", i: "#0d1b2a" } },
  { key: "experimental", label: "EXPERIMENTAL", match: ["experimental", "avant", "noise", "glitch", "idm"], shape: "hexagon",
    icon: "rocket", colors: { bg: "#80ed99", fg: "#22223b", a: "#ff70a6", i: "#22223b" } },
  { key: "pop", label: "POP", match: ["pop", "dance pop", "teen pop", "electropop", "power pop"], shape: "star", icon: "heart",
    colors: { bg: "#ffafcc", fg: "#ff006e", a: "#ffffff", i: "#3a0ca3" } },
  { key: "music", label: "LIVE MUSIC", match: [], shape: "circle", icon: "vinyl",
    colors: { bg: "#e63946", fg: "#1b1b1b", a: "#f1faee", i: "#f1faee" } },
];

const BY_KEY = Object.fromEntries(GENRES.map((g) => [g.key, g]));

// Pick the best genre for a list of genre names (from Spotify or SeatGeek).
export function genreFor(genreNames = []) {
  const text = genreNames.map((g) => String(g).toLowerCase());
  for (const genre of GENRES) {
    for (const word of genre.match) {
      if (text.some((t) => t === word || t.includes(word))) return genre.key;
    }
  }
  return "music";
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function paint(ctx, colors, key) {
  return { f: colors.fg, a: colors.a, b: colors.bg, i: colors.i }[key] || key;
}

function drawIcon(ctx, ops, colors) {
  for (const [type, color, ...args] of ops) {
    const c = paint(ctx, colors, color);
    ctx.fillStyle = c;
    ctx.strokeStyle = c;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (type === "c") { ctx.arc(args[0], args[1], args[2], 0, Math.PI * 2); ctx.fill(); }
    else if (type === "e") { ctx.ellipse(args[0], args[1], args[2], args[3], args[4] || 0, 0, Math.PI * 2); ctx.fill(); }
    else if (type === "r") { ctx.roundRect(args[0], args[1], args[2], args[3], args[4] || 0); ctx.fill(); }
    else if (type === "p") { ctx.fill(new Path2D(args[0])); }
    else if (type === "s") { ctx.lineWidth = args[1]; ctx.stroke(new Path2D(args[0])); }
  }
}

function rng(seed) {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

function fitText(ctx, text, font, maxWidth, startSize) {
  let size = startSize;
  do {
    ctx.font = `${size}px ${font}`;
    size -= 1;
  } while (ctx.measureText(text).width > maxWidth && size > 5);
  return size + 1;
}

/**
 * Draw one sticker.
 * @param {object} o  genre (key), text (artist name, optional), seed (number), size (px)
 * @returns {HTMLCanvasElement}
 */
export function renderSticker({ genre = "music", text = "", seed = 1, size = 512 } = {}) {
  const g = BY_KEY[genre] || BY_KEY.music;
  const random = rng(seed + genre.length * 31);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const k = size / 120;                 // 100-unit sticker + room for the white border
  ctx.scale(k, k);
  ctx.translate(10, 10);

  const shape = new Path2D(SHAPES[g.shape]);

  // White die-cut border with a soft shadow.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.lineJoin = "round";
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#fbfaf6";
  ctx.stroke(shape);
  ctx.restore();
  ctx.lineWidth = 10;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#fbfaf6";
  ctx.stroke(shape);

  // Sticker face.
  ctx.fillStyle = g.colors.bg;
  ctx.fill(shape);

  // A little texture: random dots in the accent color, clipped to the shape.
  ctx.save();
  ctx.clip(shape);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = g.colors.a;
  for (let n = 0; n < 26; n++) {
    ctx.beginPath();
    ctx.arc(random() * 100, random() * 100, 0.8 + random() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Thin inner outline.
  ctx.save();
  ctx.translate(50, 50);
  ctx.scale(0.88, 0.88);
  ctx.translate(-50, -50);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = g.colors.i;
  ctx.globalAlpha = 0.45;
  ctx.stroke(shape);
  ctx.restore();

  // Icon (slightly tilted, different per seed).
  const hasText = Boolean(text);
  ctx.save();
  ctx.translate(50, hasText ? 42 : 46);
  ctx.rotate((random() - 0.5) * 0.35);
  const iconScale = hasText ? 0.46 : 0.56;
  ctx.scale(iconScale, iconScale);
  ctx.translate(-50, -50);
  drawIcon(ctx, ICONS[g.icon], g.colors);
  ctx.restore();

  // Banner with the artist name (or the genre label).
  const banner = hasText ? text.toUpperCase() : g.label;
  const sub = hasText ? g.label : "";
  ctx.save();
  ctx.translate(50, 72);
  ctx.rotate(-0.06 + random() * 0.04);
  ctx.fillStyle = g.colors.i;
  ctx.beginPath();
  ctx.roundRect(-34, -8, 68, 16, 3);
  ctx.fill();
  ctx.fillStyle = g.colors.bg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, banner, "Limelight, Georgia, serif", 62, 10);
  ctx.fillText(banner, 0, 0.6);
  if (sub) {
    ctx.fillStyle = g.colors.i;
    fitText(ctx, sub, "'Special Elite', 'Courier New', monospace", 56, 6.5);
    ctx.fillText(sub, 0, 14);
  }
  ctx.restore();
  return canvas;
}
