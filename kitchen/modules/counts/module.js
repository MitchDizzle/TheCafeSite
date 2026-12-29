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

// The kitchen's button: only the counts marked for it, and no PIN, as this
// PC's board is the only one that can reach it (network: false).
const forKitchen = () => counts.countsView().filter((p) => p.kitchen);
// The buttons up now: one with a time goes away then. Its count carries on,
// and a box left open across it still saves.
function onBoard(now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  return forKitchen().filter((p) => {
    const [, h, m] = /^(\d{1,2}):(\d\d)$/.exec(p.until || "") || [];
    return h === undefined || mins < Number(h) * 60 + Number(m);
  });
}
async function handleKitchen(body) {
  const pool = forKitchen().find((p) => p.key === body.key);
  if (!pool) return { ok: false, message: "That isn't counted from the kitchen." };
  return handle({ changes: [{ key: pool.key, left: body.left === null ? null : body.left,
    sizes: Object.fromEntries(pool.sizes.map((z) => [z.name, z.share])) }] }, { pathname: "/api/front-counts-save" });
}

module.exports = {
  name: "counts",
  // Behind the PIN: what's counted and what's left, and a count set,
  // changed or stopped.
  routes: [
    { path: "/api/front-counts", handle },
    { path: "/api/front-counts-save", handle },
    { path: "/api/kitchen-count", handle: handleKitchen, pin: false, network: false },
  ],
  // What sold comes off the counts (real orders only, after each check of Square).
  orders: (real) => counts.fromOrders(real),
  // One line each that's counted today ("Biscuits & Gravy: 6 biscuits left (3 Full)").
  snapshot: () => counts.countsView().map(counts.countLine).filter(Boolean),
  board: () => onBoard(),
  onBoard,
};
