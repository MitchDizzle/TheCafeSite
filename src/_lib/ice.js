// A bar frozen over, with icicles hanging from it (Mitch 2026-12-30: under
// the red bar, the bar iced too, and nothing like a row of teeth). Drawn
// here once for the weekly post's Ice look (the iceBar shortcode in
// post-decor.njk) and the specials counter sign (sign-festive.js).
//
// What keeps it natural: the icicles come in clumps with bare stretches of
// ice between them, one long one and its smaller neighbours; each has its
// own width, lean, ripples and blunt tip; and the ice they grow from is
// uneven. It is random but seeded, so every build draws the same ice: try
// another `seed` for another arrangement. Solid colours, no gradients or
// ids, so it prints the same everywhere.
//
//   width  the bar's length, px        bar   its thickness, px
//   seed   any whole number            room  [[x, longest icicle there], ...],
//          by x: how far the ice may hang before it reaches the words

const f = (v) => Math.round(v * 10) / 10;

// A closed smooth path through points (their midpoints, curved at each).
function smooth(pts) {
  const mid = (a, b) => `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
  let d = `M${mid(pts[pts.length - 1], pts[0])}`;
  pts.forEach((p, i) => { d += `Q${f(p[0])} ${f(p[1])} ${mid(p, pts[(i + 1) % pts.length])}`; });
  return `${d}Z`;
}

function iceBar({ width, bar, seed = 1, room }) {
  let s = (seed * 7919) % 2147483647;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) rnd();
  const between = (a, b) => a + rnd() * (b - a);
  const roomAt = (x) => {
    const i = room.findIndex(([rx]) => rx >= x);
    if (i <= 0) return room[i < 0 ? room.length - 1 : 0][1];
    const [[x0, a], [x1, b]] = [room[i - 1], room[i]];
    return a + (b - a) * (x - x0) / (x1 - x0);
  };

  // The ice's uneven lower edge, just under the bar.
  const waves = [[between(90, 140), 2.2], [between(37, 55), 1.6], [between(15, 23), 0.9]]
    .map(([len, amp]) => [len, amp, rnd() * 7]);
  const lip = (x) => bar + 3.2 + waves.reduce((y, [len, amp, at]) => y + amp * Math.sin((x / len) * 6.283 + at), 0);

  // Where the icicles hang: clumps, with bare ice between.
  const icicles = [];
  let x = between(3, 12);
  while (x < width - 4) {
    const max = roomAt(x);
    const n = rnd() < 0.3 ? 1 : Math.round(between(2, max > 50 ? 5.4 : 3.4));
    const lead = Math.floor(rnd() * n);
    const longest = max * (rnd() < 0.35 ? between(0.8, 1) : between(0.3, 0.75));
    for (let i = 0; i < n && x < width - 4; i++) {
      const len = Math.min(roomAt(x), i === lead ? longest : longest * between(0.12, 0.62));
      const half = (1.6 + Math.sqrt(len) * 0.62) * between(0.75, 1.35);
      if (len > 5) icicles.push({ x, len, half });
      x += half * between(1.1, 3.1) + 2;
    }
    x += rnd() < 0.4 ? between(26, 64) : between(6, 24);
  }

  const bodies = [], shade = [], shine = [], drops = [];
  for (const { x: at, len, half } of icicles) {
    const lean = between(-0.045, 0.045) * len, bend = between(-1.3, 1.3), turn = rnd() * 6.283;
    const ripple = len > 22 ? between(0.05, 0.13) : 0, every = between(2.4, 4);
    const top = lip(at) - 3, steps = Math.max(5, Math.round(len / 5));
    const left = [], right = [], inner = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, down = t * (len - 1);
      const c = at + lean * Math.pow(t, 1.5) + bend * Math.sin(t * 3.2 + turn) * t;
      const w = Math.max(1.1, half * (0.66 * Math.pow(1 - t, 0.7) + 0.8 * Math.exp(-down / (half * 0.6)))
        * (1 + ripple * Math.sin(down / every + turn)));
      left.push([c - w, top + down]); right.push([c + w, top + down]); inner.push([c + w * 0.25, top + down]);
    }
    // Drawn the same way round as the bar: the other way, the overlap is a hole.
    bodies.push(smooth([...right, ...left.slice().reverse()]));
    if (len > 12) {
      // Both start below where it flares into the bar, or its top reads as a
      // nail head stuck on.
      const root = Math.min(steps - 2, Math.ceil(((half * 1.1 + 4) / len) * steps));
      shade.push(smooth([...inner.slice(root), ...right.slice(root).reverse()]));
      const from = root, to = Math.max(root + 1, Math.round(steps * between(0.5, 0.82)));
      shine.push(left.slice(from, to + 1).map(([lx, y], i) => `${i ? "L" : "M"}${f(lx + (inner[from + i][0] - lx) * 0.45)} ${f(y)}`).join(""));
    }
    // A drip about to fall, off a few of the long ones.
    if (len > 34 && len + 9 < roomAt(at) && rnd() < 0.3) drops.push([right[steps][0] - 1.1, top + len + 6]);
  }

  // The bar: a frosted top edge, a little uneven, over the lip.
  const upper = [], lower = [];
  for (let px = 0; px <= width; px += 9) {
    upper.push([px, -0.8 - 1.6 * Math.abs(Math.sin(px / 31 + seed)) - rnd() * 1.4]);
    lower.push([px, lip(px)]);
  }
  upper.push([width, -1]); lower.push([width, lip(width)]);
  const frozen = smooth([...upper, ...lower.slice().reverse()]);
  const frost = smooth([...upper, ...upper.slice().reverse().map(([px]) => [px, bar * 0.42 + 1.2 * Math.sin(px / 13) + rnd()])]);

  const all = bodies.join("") + frozen;
  return `<path d="${all}" fill="none" stroke="#58AFC8" stroke-width="2.2" stroke-linejoin="round"/>`
    + `<path d="${all}" fill="#CDEBF2"/>`
    + `<path d="${shade.join("")}" fill="#93CFDE" opacity=".7"/>`
    + `<path d="${frost}" fill="#FFFFFF" opacity=".9"/>`
    + `<path d="${shine.join("")}" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`
    + drops.map(([cx, cy]) => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="1.7" ry="2.6" fill="#CDEBF2" stroke="#58AFC8" stroke-width="1"/>`).join("");
}

// The weekly post's, across its top band's foot. `short`: a piece with words
// right under the bar (fb-weekly-combo).
function postIce(short) {
  const room = short ? [[0, 24], [1080, 24]]
    : [[0, 128], [165, 118], [200, 66], [365, 58], [395, 24], [690, 24], [718, 56], [925, 60], [960, 112], [1080, 128]];
  return `<svg viewBox="0 0 1080 160" width="1080" height="160">${iceBar({ width: 1080, bar: 10, seed: 4, room })}</svg>`;
}

// The specials counter sign's, in place of the rule under the logo (700px
// across, clear of the dates in the middle).
function signIceBar() {
  const room = [[0, 104], [88, 96], [128, 25], [572, 25], [612, 96], [700, 104]];
  return `<div class="sign-ice" aria-hidden="true"><svg viewBox="0 0 700 130" width="700" height="130">${iceBar({ width: 700, bar: 4, seed: 9, room })}</svg></div>`;
}

module.exports = { iceBar, postIce, signIceBar };
