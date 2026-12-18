// The lights on the Christmas profile picture (fb-profile-christmas.njk):
// a string hooked to the guide ring across the top, sagging between hooks,
// a bulb at each hook and at the bottom of each sag. Worked out here because
// Nunjucks has no trig.
const C = 540;          // the canvas centre
const R = 496;          // the guide ring's radius (inset 44px)
const SAG = 34;         // how far each scallop dips toward the centre
const FROM = -146, TO = -34, HOOKS = 9;

const pt = (deg, r) => {
    const a = (deg * Math.PI) / 180;
    return [C + r * Math.cos(a), C + r * Math.sin(a)];
};
const f = (n) => Math.round(n * 10) / 10;

const step = (TO - FROM) / (HOOKS - 1);
const hooks = Array.from({ length: HOOKS }, (_, i) => pt(FROM + i * step, R));
let wire = `M${f(hooks[0][0])} ${f(hooks[0][1])}`;
const bulbs = [];
const cols = ["r", "g", "r", "g", "y"];   // red and green, a gold now and then
const tilt = [-8, 6, -4, 9, -6, 3, -9, 5];

hooks.forEach((h, i) => {
    bulbs.push([f(h[0]), f(h[1])]);
    if (i === hooks.length - 1) return;
    const mid = FROM + (i + 0.5) * step;
    const ctrl = pt(mid, R - SAG * 2);
    const next = hooks[i + 1];
    wire += ` Q${f(ctrl[0])} ${f(ctrl[1])} ${f(next[0])} ${f(next[1])}`;
    // the bottom of the sag, t = 0.5 on the curve
    bulbs.push([f((h[0] + 2 * ctrl[0] + next[0]) / 4), f((h[1] + 2 * ctrl[1] + next[1]) / 4)]);
});

module.exports = {
    lights: {
        wire,
        bulbs: bulbs.map((b, i) => ({ x: b[0], y: b[1], col: cols[i % cols.length], tilt: tilt[i % tilt.length] })),
    },
};
