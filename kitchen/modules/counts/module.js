// Manage -> Counts as a board module (lib/modules.js): one count shared by
// every size of a dish, taken down as orders come in, each size's count in
// Square set from what's left (counts.js); its tile, screen and line at the
// top of the front page (front.js, front.css).
const counts = require("./counts");

async function handle(body, url) {
  try {
    if (url.pathname === "/api/front-counts") return { ok: true, pools: counts.countsView() };
    const said = await counts.saveCounts(body.changes);
    return { ok: true, message: said.length ? `${said.join(". ")}. Square shows each size sold out once there isn't enough left for it.` : "Nothing changed." };
  } catch (err) {
    console.error(`Counts: ${err.message}`);
    if (err.plain) return { ok: false, message: err.message };
    return { ok: false, message: /may not be changed in place/i.test(err.message)
      ? "Square won't take that change from here. If it's marked sold out on the iPad, take the mark off there and save again."
      : `Square didn't take it: ${err.message}` };
  }
}

module.exports = {
  name: "counts",
  // Behind the PIN: what's counted and what's left, and a count set,
  // changed or stopped.
  routes: [
    { path: "/api/front-counts", handle },
    { path: "/api/front-counts-save", handle },
  ],
  // What sold comes off the counts (real orders only, after each check of Square).
  orders: (real) => counts.fromOrders(real),
  // One line each that's counted today ("Biscuits & Gravy: 6 halves left (3 Full)").
  snapshot: () => counts.countsView().map(counts.countLine).filter(Boolean),
};
