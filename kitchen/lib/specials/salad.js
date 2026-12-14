// The deli salad that changes every few days (Mitch 2026-12-14): one item in
// Square's Sides, cfg.saladItem ("Deli Salad of the Day"), put on Square
// Online once by hand, so a new salad never needs a new item. Specials writes
// what it is into its variation name (daily.js, like the soup), which is what
// the ticket prints; this keeps it sold out while that's empty:
//   - empty: Square counts it, at 0, so the till and online ordering show it
//     sold out.
//   - a salad: counted at cfg.saladCount, put back only when it's at 0, so a
//     count set by hand in Square isn't written over.
// plan.saladNow is what it is now ("" when sold out), for the swap lists on
// Lunch Special and the hot sandwiches' list (sides.js) and its description
// (descriptions.js). Runs after the specials are put in Square (today.js).
const { cfg } = require("../config");
const { cleanText } = require("../util");
const { catalog, readyCatalog, readItem, writeItem } = require("../catalog");
const { readCounts, setCounts } = require("../inventory");
const { plan, savePlan } = require("./plan");

const isSaladKey = (name) => !!cfg.saladItem && String(name || "").trim().toLowerCase() === cfg.saladItem.trim().toLowerCase();

// What the salad is, from its variation name ("Regular" is none).
function saladOf(item) {
  const vars = item.item_data.variations || [];
  const n = cleanText((vars[0] && vars[0].item_variation_data.name) || "");
  return vars.length === 1 && n !== "Regular" ? n : "";
}

// Counted in stock: Square's own flag, or the location's override of it.
function tracked(v) {
  const d = v.item_variation_data;
  const o = (d.location_overrides || []).find((x) => x.track_inventory != null);
  return o ? !!o.track_inventory : !!d.track_inventory;
}

async function applySalad() {
  if (!cfg.saladItem) return null;
  await readyCatalog();
  const id = catalog.itemIds.get(cfg.saladItem.trim().toLowerCase());
  if (!id) {
    if (plan.saladNow) { plan.saladNow = ""; savePlan(); }
    return null;
  }
  let item = await readItem(id);
  const now = saladOf(item);
  const vars = item.item_data.variations || [];
  // Counted, so it can be sold out: switched on once.
  if (vars.some((v) => !tracked(v))) {
    for (const v of vars) {
      const d = v.item_variation_data;
      d.track_inventory = true;
      for (const o of d.location_overrides || []) if (o.track_inventory != null) o.track_inventory = true;
    }
    await writeItem(item);
    item = await readItem(id);
  }
  const ids = (item.item_data.variations || []).map((v) => v.id);
  const counts = await readCounts(ids);
  // Sold out is always written (Square leaves an unchanged count alone): one
  // never counted reads as 0 here, and Square may not see it that way.
  const want = ids.filter((v) => !now || counts.get(v) === 0).map((v) => ({ id: v, count: now ? Math.max(1, Number(cfg.saladCount) || 99) : 0 }));
  await setCounts(want);
  if (ids.some((v) => (now ? counts.get(v) === 0 : counts.get(v) !== 0))) console.log(now ? `${cfg.saladItem}: ${now}, for sale (${new Date().toLocaleTimeString()}).` : `${cfg.saladItem}: none, sold out (${new Date().toLocaleTimeString()}).`);
  if (plan.saladNow !== now) { plan.saladNow = now; savePlan(); }
  return now;
}

module.exports = { applySalad, isSaladKey, saladOf };
