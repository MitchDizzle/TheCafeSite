// Manage -> Counts: one count shared by the sizes of a dish (Mitch
// 2026-12-02). Square counts each size on its own, so with 3 Full Biscuits &
// Gravy left it would still sell 6 Halves as well. Here the count is kept in
// the smallest size (halves; cups of soup): a Full takes 2, a Half 1, a Bowl
// 2 cups, and a Cup of Soup picked as a side 1. As each order comes in the
// board takes what it sold off the count and sets every size's count in
// Square from what's left (3 halves left: Half 3, Full 1), so the till and
// online ordering show a size sold out once there isn't enough for it.
//
// What it can't do: Square checks each size on its own while an order is
// being rung, so one order for more than is left (3 Full and 3 Half with 6
// halves left) still goes through; the count shows it as below zero, and the
// front page says so. A side (a modifier) can't be marked sold out by a
// program (Square's API only reads that), so it's counted but not stopped.
//
// A count is for one day: the next morning it's off, and Square stops
// counting those sizes, until someone counts again.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK, cfg } = require("../../lib/config");
const { localDate } = require("../../lib/util");
const { catalog, readyCatalog, readObject, upsertObject } = require("../../lib/catalog");
const { setCounts } = require("../../lib/inventory");

const FILE = path.join(DATA, MOCK ? "counts-mock.json" : "counts.json");

// The dishes counted, with each size's share in the smallest one and the
// sides (modifiers, by name) that use it. Names as in Square; matched without
// case, "&" or a plural s ("Biscuit & Gravy" is "Biscuits and Gravy").
// lastOnes: at this many or fewer, only the smallest size is for sale in
// Square, so the last 4 biscuits are 4 Halves, not 2 Fulls (Mitch 2026-12-28).
// A bigger one the till still rings comes off the count as ever.
// kitchen: the kitchen sets this one too, from a button on the board (board.js),
// there until `until` ("12:00"; none = all day).
// start: what a new day begins at. Until someone saves a count that day it's
// a guess: shown and taken down as it sells, but Square is left alone, so
// nothing goes sold out that isn't.
// The Biscuit picked on a Breakfast Sandwich, Breakfast Toast, Big Breakfast or
// Omelet is one of the same biscuits (Mitch 2026-12-28).
const POOLS = cfg.countPools || [
  { key: "bg", name: "Biscuits & Gravy", unit: "biscuit", units: "biscuits",
    item: "Biscuits & Gravy", sizes: { Full: 2, Half: 1 }, sides: { Biscuit: 1 }, lastOnes: 4, kitchen: true, until: cfg.biscuitsUntil, start: cfg.biscuitsStart },
  { key: "soup", name: "Soup", unit: "cup", units: "cups",
    item: "Soup of the Day", sizes: { Cup: 1, Bowl: 2 }, sides: { "Cup of Soup": 1, "Soup of the Day": 1 } },
];

const norm = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z ]+/g, " ")
  .split(/\s+/).filter(Boolean).map((w) => w.replace(/s$/, "")).join(" ");
const lower = (s) => String(s || "").trim().toLowerCase();

// { date, pools: { key: { left, setAt, sizes, counted: { "order:line:what": units } } } }
let state = { date: null, pools: {} };
try { state = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(state, null, 2)); } catch (err) { console.error(`Counts: ${err.message}`); } };

const poolOf = (key) => POOLS.find((p) => p.key === key);
const sizesOf = (p) => ({ ...p.sizes, ...((state.pools[p.key] || {}).sizes || {}) });
const shareOf = (sizes, name) => {
  const hit = Object.entries(sizes).find(([n]) => lower(n) === lower(name));
  return hit ? Number(hit[1]) || 0 : 0;
};

// How many of a size are for sale with `left` left: whole servings, and none
// of a bigger size once it's down to the last ones.
const smallest = (sizes) => Math.min(...Object.values(sizes).map(Number));
const held = (p, sizes, share, left) => !!p.lastOnes && left <= p.lastOnes && share > smallest(sizes);
const forSale = (p, sizes, share, left) => (held(p, sizes, share, left) ? 0 : Math.max(0, Math.floor(left / share)));

// A new day: yesterday's counts are off, and Square stops counting those sizes.
async function newDayCheck() {
  const today = localDate();
  if (state.date === today) return;
  const wasOn = Object.entries(state.pools || {}).filter(([, s]) => s && s.left != null && !s.guess).map(([k]) => k);
  state = { date: today, pools: {} };
  const morning = new Date(); morning.setHours(0, 0, 0, 0);
  for (const p of POOLS) if (Number(p.start) > 0) state.pools[p.key] = { left: Number(p.start), setAt: morning.toISOString(), sizes: {}, counted: {}, guess: true };
  save();
  for (const key of wasOn) {
    try { await squareTracking(poolOf(key), false); } catch (err) { console.error(`Counts, a new day: ${err.message}`); }
  }
}

// The dish's sizes in Square: [{ id, name }]. Throws a plain error when the
// dish isn't there.
async function sizesInSquare(p) {
  await readyCatalog();
  const id = [...catalog.itemIds].find(([name]) => norm(name) === norm(p.item));
  if (!id) throw Object.assign(new Error(`${p.item} isn't in Square under that name.`), { plain: true });
  const item = await readObject(id[1]);
  return { item, sizes: (item.item_data.variations || []).map((v) => ({ id: v.id, name: v.item_variation_data.name })) };
}

const tracked = (v) => {
  const d = v.item_variation_data;
  const o = (d.location_overrides || []).find((x) => x.track_inventory != null);
  return o ? !!o.track_inventory : !!d.track_inventory;
};

// Square counting the dish's sizes on or off. Returns a note when Square
// won't let the board change it (a location's own setting, as with desserts).
async function squareTracking(p, on) {
  if (!p) return "";
  const { item } = await sizesInSquare(p);
  let changed = false;
  const stuck = [];
  for (const v of item.item_data.variations || []) {
    if (tracked(v) === on) continue;
    if ((v.item_variation_data.location_overrides || []).some((o) => o.track_inventory != null)) { stuck.push(v.item_variation_data.name); continue; }
    v.item_variation_data.track_inventory = on;
    changed = true;
  }
  if (changed) await upsertObject(item);
  return stuck.length ? `turn Track stock ${on ? "on" : "off"} for ${p.item} (${stuck.join(", ")}) in Square once: the board can't` : "";
}

// Every size's count in Square from what's left: whole servings only.
async function pushToSquare(p) {
  const s = state.pools[p.key];
  if (!s || s.left == null || s.guess) return;
  const sizes = sizesOf(p);
  const { sizes: inSquare } = await sizesInSquare(p);
  const counts = inSquare.map((v) => {
    const share = shareOf(sizes, v.name);
    return share ? { id: v.id, count: forSale(p, sizes, share, s.left) } : null;
  }).filter(Boolean);
  await setCounts(counts);
}

// What each order sold, taken off the counts. Each line is counted once, by
// its order, line and what it was; a line changed later counts the change,
// and a canceled order gives its share back. Only orders rung after the
// count was set.
let running = null;
function fromOrders(orders) {
  if (!running) running = fromOrdersOnce(orders).catch((err) => console.error(`Counts: ${err.message}`)).finally(() => { running = null; });
  return running;
}
async function fromOrdersOnce(orders) {
  await newDayCheck();
  const on = POOLS.filter((p) => state.pools[p.key] && state.pools[p.key].left != null);
  if (!on.length) return;
  const changed = new Set();
  for (const p of on) {
    const s = state.pools[p.key];
    const sizes = sizesOf(p);
    const sides = Object.entries(p.sides || {});
    for (const o of orders || []) {
      if (!o.created_at || Date.parse(o.created_at) < Date.parse(s.setAt)) continue;
      const gone = o.state === "CANCELED";
      for (const li of o.line_items || []) {
        const qty = Number(li.quantity) || 1;
        const uses = [];
        if (norm(li.name) === norm(p.item)) {
          const share = shareOf(sizes, li.variation_name) || (Object.keys(sizes).length === 1 ? Object.values(sizes)[0] : 0);
          if (share) uses.push(["size", qty * share]);
        }
        for (const m of li.modifiers || []) {
          const side = sides.find(([n]) => lower(n) === lower(m.name));
          if (side) uses.push([`side:${lower(m.name)}`, qty * (Number(m.quantity) || 1) * Number(side[1])]);
        }
        for (const [what, units] of uses) {
          const key = `${o.id}:${li.uid || li.name}:${what}`;
          const want = gone ? 0 : units;
          const had = s.counted[key] || 0;
          if (want === had) continue;
          s.left -= want - had;
          if (want) s.counted[key] = want; else delete s.counted[key];
          changed.add(p.key);
        }
      }
    }
  }
  if (!changed.size) return;
  save();
  for (const key of changed) await pushToSquare(poolOf(key));
}

// For Manage -> Counts and the front page's line.
function countsView() {
  if (state.date !== localDate()) return POOLS.map((p) => view(p, null));
  return POOLS.map((p) => view(p, state.pools[p.key] || null));
}
function view(p, s) {
  const sizes = sizesOf(p);
  const left = s && s.left != null ? s.left : null;
  return {
    key: p.key, name: p.name, unit: p.unit, units: p.units, item: p.item, sides: Object.keys(p.sides || {}),
    sizes: Object.entries(sizes).map(([name, share]) => ({ name, share, left: left == null ? null : forSale(p, sizes, share, left) })),
    lastOnes: p.lastOnes || null, kitchen: !!p.kitchen, until: p.until || null, guess: !!(s && s.guess && left != null),
    left, setAt: s ? s.setAt : null,
  };
}

// "Biscuits & Gravy: 6 biscuits left (3 Full)", "4 biscuits left (Half only)";
// below zero, said plainly.
function countLine(v) {
  if (v.left == null) return null;
  if (v.guess) return `${v.name}: ${v.left > 0 ? `about ${v.left} ${v.left === 1 ? v.unit : v.units} left, not counted yet` : "count the " + v.units}`;
  const last = v.lastOnes && v.left > 0 && v.left <= v.lastOnes;
  const sizes = last ? `${v.sizes.reduce((a, z) => (z.share < a.share ? z : a)).name} only`
    : v.sizes.filter((z) => z.share > 1).map((z) => `${z.left} ${z.name}`).join(", ");
  if (v.left < 0) return `${v.name}: ${-v.left} ${-v.left === 1 ? v.unit : v.units} more sold than counted`;
  return `${v.name}: ${v.left} ${v.left === 1 ? v.unit : v.units} left${sizes ? ` (${sizes})` : ""}`;
}

// changes: [{ key, left: number | null, sizes?: { Bowl: 2 } }]. A number
// starts (or restarts) the count from now; null stops it.
async function saveCounts(changes) {
  await newDayCheck();
  const said = [];
  for (const c of changes || []) {
    const p = poolOf(c.key);
    if (!p) continue;
    if (c.left === null) {
      if (!state.pools[p.key] || state.pools[p.key].left == null) continue;
      state.pools[p.key] = { ...state.pools[p.key], left: null };
      save();
      const note = await squareTracking(p, false);
      said.push(`${p.name} not counted${note ? `; ${note}` : ""}`);
      continue;
    }
    const left = Math.round(Number(c.left));
    if (!Number.isFinite(left) || left < 0 || left > 999) throw Object.assign(new Error(`${p.name}: type how many ${p.units} are left, 0 to 999.`), { plain: true });
    const sizes = {};
    for (const [name, share] of Object.entries((c.sizes && typeof c.sizes === "object") ? c.sizes : {})) {
      const n = Math.round(Number(share));
      if (p.sizes[name] !== undefined && n >= 1 && n <= 20) sizes[name] = n;
    }
    // From now: orders rung before this count aren't taken off it.
    state.pools[p.key] = { left, setAt: new Date().toISOString(), sizes, counted: {} };
    save();
    const note = await squareTracking(p, true);
    await pushToSquare(p);
    said.push(`${countLine(view(p, state.pools[p.key]))}${note ? `; ${note}` : ""}`);
  }
  return said;
}

module.exports = { fromOrders, countsView, countLine, saveCounts, POOLS, _state: () => state, _reset: () => { state = { date: localDate(), pools: {} }; } };
