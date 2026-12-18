// The fireworks on the New Year's profile picture (fb-profile-new-year.njk):
// a few bursts in the open ground above the wordmark, each a ring of rays
// with a spark at the tip. Worked out here because Nunjucks has no trig.
const f = (n) => Math.round(n * 10) / 10;

// [centre x, centre y, radius, rays, colour, turn]
const BURSTS = [
    // kept inside the guide ring and clear of the wordmark
    [330, 215, 96, 16, "#E8C872", 0],
    [752, 208, 90, 14, "#C0392F", 8],
    [542, 148, 54, 12, "#8ED9D4", 4],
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
        return { x, y, r, col, rays, w: f(Math.max(3, r / 22)) };
    }),
};
