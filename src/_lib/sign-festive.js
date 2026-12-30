// A light Christmas on the week's specials counter sign (Mitch 2026-12-18):
// a string of lights across the top of the sheet and a few snowflakes either
// side of the logo. Drawn here once for both copies of the sign: the
// website's piece (the signFestive shortcode in sign-specials.njk, on by
// itself in site.json's seasonal.christmas dates) and the kitchen board's
// (weekSign in kitchen/lib/signs.js, a tick on Manage -> Signs). Placed and
// shown by sign.css (.sign-xmas). Solid colours, no gradients or ids, so it
// prints the same from both and nothing clashes with the other pages.
//
// New Year's week wears fireworks in place of the lights, and more snow
// (Mitch 2026-12-28, after the week's sign printed with Christmas lights).
// Which week that is comes from the weekly post's calendar (postThemes.json,
// the new-year holiday), so the sign and the post change together.
//
// The drawing is in the sheet's own pixels (96 to the inch, 816 across), the
// top 2.1in of it. The wire sits clear of the printer's edge (0.23in down)
// and the bulbs hang into the sign's top margin, which sign.css deepens.

// The other winter weeks follow the post too (Mitch 2026-12-30): blue snow
// in a week whose post has snow, icicles as well in its Ice week. Any other
// week, nothing.

const { holidays } = require("../_data/postThemes.json");
const { seasonal } = require("../_data/site.json");
const { postTheme } = require("./post-theme.js");

const W = 816;
const GAP = 68; // one scallop of wire, a bulb at the bottom of each
const WIRE = 22; // the wire's high points
const SAG = 46; // the scallops' control point: the low point is halfway
const LOW = (WIRE + SAG) / 2;
const COLOURS = ["#E0473B", "#F0C64E", "#3FAE6A", "#5BB8D4"]; // the website's lights
const TILT = [-8, 5, -3, 9, -6, 3];

function lights() {
  const n = Math.round(W / GAP);
  let wire = `M0 ${WIRE}`;
  for (let i = 0; i < n; i++) wire += ` Q${i * GAP + GAP / 2} ${SAG} ${(i + 1) * GAP} ${WIRE}`;
  const bulbs = [];
  for (let i = 0; i < n; i++) {
    const c = COLOURS[i % COLOURS.length];
    bulbs.push(`<g transform="translate(${i * GAP + GAP / 2} ${LOW}) rotate(${TILT[i % TILT.length]})">`
      + `<circle cy="17" r="15" fill="${c}" opacity=".22"/>`
      + `<rect x="-3.5" y="-2" width="7" height="8" rx="1.5" fill="#1C3326"/>`
      + `<path d="M0 5C-7 8 -8 20 0 28C8 20 7 8 0 5Z" fill="${c}"/>`
      + `<ellipse cx="-2.2" cy="12" rx="1.4" ry="3" fill="#fff" opacity=".7"/></g>`);
  }
  return `<path d="${wire}" fill="none" stroke="#1C3326" stroke-width="2"/>${bulbs.join("")}`;
}

// [x, y, size, colour, opacity, turn]: three by each side of the logo, kept
// above the dates.
const FLAKES = [
  [92, 112, 30, "#8ED9D4", 1, 0], [150, 158, 18, "#2C5E70", 0.35, 15], [200, 96, 14, "#8ED9D4", 0.9, 8],
  [724, 108, 30, "#8ED9D4", 1, 10], [666, 156, 18, "#2C5E70", 0.35, 0], [616, 94, 14, "#8ED9D4", 0.9, 20],
];

function flake([x, y, size, colour, opacity, turn]) {
  const arm = "M0 0V-44M0 -27l-12 -11M0 -27l12 -11M0 -13l-8 -8M0 -13l8 -8";
  const arms = [0, 60, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a})" d="${arm}"/>`).join("");
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size / 100})" opacity="${opacity}" fill="none" stroke="${colour}" stroke-width="7" stroke-linecap="round">${arms}</g>`;
}

// New Year's: [centre x, centre y, radius, rays, colour, turn], a big burst
// in each top corner with smaller ones beside it, clear of the logo
// and of the rule under it (184 down).
const BURSTS = [
  [112, 98, 66, 16, "#D9A520", 0], [206, 58, 32, 12, "#E0473B", 8], [37, 148, 19, 10, "#5BB8D4", 4],
  [704, 98, 66, 16, "#E0473B", 6], [610, 58, 32, 12, "#5BB8D4", 0], [779, 148, 19, 10, "#D9A520", 10],
];
const NY_FLAKES = [
  [40, 50, 22, "#8ED9D4", 1, 0], [226, 106, 16, "#8ED9D4", 1, 12], [196, 132, 22, "#8ED9D4", 1, 20],
  [776, 50, 22, "#8ED9D4", 1, 10], [590, 106, 16, "#8ED9D4", 1, 0], [620, 132, 22, "#8ED9D4", 1, 5],
  [320, 40, 14, "#2C5E70", 0.35, 0], [408, 46, 20, "#8ED9D4", 1, 15], [496, 40, 14, "#2C5E70", 0.35, 10],
];

// One firework: rays from an open middle, every other one shorter, a spark
// at each tip.
function burst([x, y, r, n, colour, turn]) {
  const f = (v) => Math.round(v * 10) / 10;
  let rays = "", sparks = "";
  for (let i = 0; i < n; i++) {
    const a = ((i * 360) / n + turn) * Math.PI / 180;
    const len = i % 2 ? r * 0.72 : r;
    const at = (d) => `${f(Math.cos(a) * d)} ${f(Math.sin(a) * d)}`;
    rays += `M${at(r * 0.26)}L${at(len * 0.84)}`;
    const [cx, cy] = at(len).split(" ");
    sparks += `<circle cx="${cx}" cy="${cy}" r="${f(Math.max(1.6, r / 24))}"/>`;
  }
  return `<g transform="translate(${x} ${y})" fill="${colour}"><path d="${rays}" fill="none" stroke="${colour}" stroke-width="${f(Math.max(1.8, r / 24))}" stroke-linecap="round"/>${sparks}</g>`;
}

// Snow: blue flakes either side of the logo and a few small ones above it.
const SNOW_FLAKES = [
  [62, 62, 40, "#5BB8D4", 1, 0], [136, 104, 26, "#8ED9D4", 1, 14], [58, 142, 22, "#2C5E70", 0.4, 8], [196, 58, 20, "#5BB8D4", 1, 20], [186, 146, 30, "#5BB8D4", 0.85, 5], [112, 166, 14, "#8ED9D4", 1, 0],
  [754, 62, 40, "#5BB8D4", 1, 10], [680, 104, 26, "#8ED9D4", 1, 0], [758, 142, 22, "#2C5E70", 0.4, 18], [620, 58, 20, "#5BB8D4", 1, 5], [630, 146, 30, "#5BB8D4", 0.85, 12], [704, 166, 14, "#8ED9D4", 1, 25],
  [292, 44, 16, "#8ED9D4", 1, 10], [368, 56, 12, "#2C5E70", 0.4, 0], [440, 40, 18, "#5BB8D4", 1, 15], [524, 52, 14, "#8ED9D4", 1, 0],
];
// Under the icicles: only the ones clear of them.
const ICE_FLAKES = SNOW_FLAKES.filter(([, y]) => y > 135);

// Icicles along the top, from a lip of ice clear of the printer's edge: long
// at the sides, short over the logo. Uneven, but the same every time (a
// small seeded sequence, not Math.random).
function icicles() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const f = (v) => Math.round(v * 10) / 10;
  const TOP = 24, LEFT = 24, RIGHT = W - 24;
  let ice = "", shine = "";
  for (let x = LEFT; x < RIGHT - 6;) {
    const w = Math.min(12 + rnd() * 16, RIGHT - x);
    const c = x + w / 2;
    const side = Math.max(0, Math.min(1, (Math.abs(c - W / 2) - 170) / 190));
    const len = Math.max(7, (28 + side * 72) * (0.25 + 0.75 * Math.pow(rnd(), 1.2)));
    ice += `M${f(x)} ${TOP}C${f(x + w * 0.25)} ${f(TOP + len * 0.2)} ${f(c - w * 0.15)} ${f(TOP + len * 0.55)} ${f(c)} ${f(TOP + len)}C${f(c + w * 0.15)} ${f(TOP + len * 0.55)} ${f(x + w * 0.75)} ${f(TOP + len * 0.2)} ${f(x + w)} ${TOP}Z`;
    if (len > 18) shine += `M${f(x + w * 0.4)} ${f(TOP + 3)}L${f(c - w * 0.04)} ${f(TOP + len * 0.6)}`;
    x += w * 0.92;
  }
  return `<path d="${ice}" fill="#CDEBF1" stroke="#5BB8D4" stroke-width="1.2" stroke-linejoin="round"/>`
    + `<path d="${shine}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`
    + `<rect x="${LEFT - 2}" y="${TOP - 5}" width="${RIGHT - LEFT + 4}" height="8" rx="4" fill="#E6F5F8" stroke="#5BB8D4" stroke-width="1.2"/>`;
}

// Whether a week, by its first day, is the post's New Year's week.
function isNewYear(date) {
  return holidays.some((h) => h.theme === "new-year" && inSeason(date, h));
}

// What a week's sign wears, by its first day: "ny", "xmas" (lights), "ice",
// "snow", or "" for nothing.
function signLook(date) {
  if (!date) return "";
  if (isNewYear(date)) return "ny";
  const { id, decor } = postTheme(date);
  if (inSeason(date, seasonal && seasonal.christmas) || /^christmas/.test(id)) return "xmas";
  return decor.includes("ice") ? "ice" : decor.includes("snow") ? "snow" : "";
}

const ART = {
  ny: () => BURSTS.map(burst).join("") + NY_FLAKES.map(flake).join(""),
  xmas: () => lights() + FLAKES.map(flake).join(""),
  ice: () => icicles() + ICE_FLAKES.map(flake).join(""),
  snow: () => SNOW_FLAKES.map(flake).join(""),
};

// The decoration's markup: one SVG, placed by sign.css, or "" for a week
// with none. `date`: the week's first day.
function signFestive(date) {
  const look = signLook(date);
  if (!look) return "";
  const art = ART[look]();
  return `<div class="sign-xmas${look === "xmas" ? "" : ` sign-xmas--${look}`}" aria-hidden="true"><svg viewBox="0 0 ${W} 200" width="${W}" height="200">${art}</svg></div>`;
}

// Whether a day ("YYYY-MM-DD") is in a { from, to } of "MM-DD" (site.json's
// seasonal.christmas), across the new year too.
function inSeason(date, season) {
  if (!date || !season || !season.from || !season.to) return false;
  const md = String(date).slice(5, 10);
  return season.from <= season.to ? md >= season.from && md <= season.to : md >= season.from || md <= season.to;
}

module.exports = { signFestive, signLook, inSeason, isNewYear };
