// The fireworks on the New Year's card (email-new-year-card.njk), each a ring
// of rays with a spark at the tip, like the New Year's profile picture's.
// Worked out here because Nunjucks has no trig.
const f = (n) => Math.round(n * 10) / 10;

// [centre x, centre y, radius, rays, colour, turn]: kept off the words
const BURSTS = [
    [172, 178, 98, 16, "#E8C872", 0],
    [1022, 176, 96, 14, "#C0392F", 8],
    [604, 112, 56, 12, "#8ED9D4", 4],
    [172, 1212, 92, 16, "#8ED9D4", 6],
    [1028, 1212, 92, 16, "#E8C872", 3],
    [330, 1330, 50, 12, "#C0392F", 10],
    [872, 1330, 50, 12, "#C0392F", 0],
];

module.exports = {
    bursts: BURSTS.map(([x, y, r, n, col, turn]) => {
        const rays = [];
        for (let i = 0; i < n; i++) {
            const a = ((i * 360) / n + turn) * Math.PI / 180;
            const c = Math.cos(a), s = Math.sin(a);
            rays.push({
                x1: f(x + c * r * 0.3), y1: f(y + s * r * 0.3),
                x2: f(x + c * r * 0.86), y2: f(y + s * r * 0.86),
                sx: f(x + c * r), sy: f(y + s * r),
            });
        }
        return { col, rays, w: f(Math.max(3, r / 22)) };
    }),
};
