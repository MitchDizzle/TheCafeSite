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
const { catalog, readyCatalog, readItem } = require("../catalog");
const { setForSale } = require("./for-sale");
const { plan, savePlan } = require("./plan");

const isSaladKey = (name) => !!cfg.saladItem && String(name || "").trim().toLowerCase() === cfg.saladItem.trim().toLowerCase();

// What the salad is, from its variation name ("Regular" is none).
function saladOf(item) {
  const vars = item.item_data.variations || [];
  const n = cleanText((vars[0] && vars[0].item_variation_data.name) || "");
  return vars.length === 1 && n !== "Regular" ? n : "";
}

async function applySalad() {
  if (!cfg.saladItem) return null;
  await readyCatalog();
  const id = catalog.itemIds.get(cfg.saladItem.trim().toLowerCase());
  if (!id) {
    if (plan.saladNow) { plan.saladNow = ""; savePlan(); }
    return null;
  }
  const now = saladOf(await readItem(id));
  if (await setForSale(id, !!now, cfg.saladCount)) console.log(now ? `${cfg.saladItem}: ${now}, for sale (${new Date().toLocaleTimeString()}).` : `${cfg.saladItem}: none, sold out (${new Date().toLocaleTimeString()}).`);
  if (plan.saladNow !== now) { plan.saladNow = now; savePlan(); }
  return now;
}

module.exports = { applySalad, isSaladKey, saladOf };
