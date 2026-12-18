// A light Christmas on the week's specials counter sign (Mitch 2026-12-18):
// a string of lights across the top of the sheet and a few snowflakes either
// side of the logo. Drawn here once for both copies of the sign: the
// website's piece (the signFestive shortcode in sign-specials.njk, on by
// itself in site.json's seasonal.christmas dates) and the kitchen board's
// (weekSign in kitchen/lib/signs.js, a tick on Manage -> Signs). Placed and
// shown by sign.css (.sign-xmas). Solid colours, no gradients or ids, so it
// prints the same from both and nothing clashes with the other pages.
//
// The drawing is in the sheet's own pixels (96 to the inch, 816 across), the
// top 2.1in of it. The wire sits clear of the printer's edge (0.23in down)
// and the bulbs hang into the sign's top margin, which sign.css deepens.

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

// The decoration's markup: one SVG, placed by sign.css.
function signFestive() {
  return `<div class="sign-xmas" aria-hidden="true"><svg viewBox="0 0 ${W} 200" width="${W}" height="200">${lights()}${FLAKES.map(flake).join("")}</svg></div>`;
}

// Whether a day ("YYYY-MM-DD") is in a { from, to } of "MM-DD" (site.json's
// seasonal.christmas), across the new year too.
function inSeason(date, season) {
  if (!date || !season || !season.from || !season.to) return false;
  const md = String(date).slice(5, 10);
  return season.from <= season.to ? md >= season.from && md <= season.to : md >= season.from || md <= season.to;
}

module.exports = { signFestive, inSeason };
