// An item for sale or sold out, by Square's stock count (Mitch 2026-12-14 for
// the deli salad, salad.js; 2026-12-28 for the Special Side, sides.js):
//   - sold out: counted at 0, so the till and online ordering (DoorDash too)
//     show it sold out.
//   - for sale: counted at `count`, put back only when it's at 0, so a count
//     set by hand in Square isn't written over.
const { readItem, writeItem } = require("../catalog");
const { readCounts, setCounts } = require("../inventory");

// Counted in stock: Square's own flag, or the location's override of it.
function tracked(v) {
  const d = v.item_variation_data;
  const o = (d.location_overrides || []).find((x) => x.track_inventory != null);
  return o ? !!o.track_inventory : !!d.track_inventory;
}

// Returns whether that changed anything, for the log.
async function setForSale(id, forSale, count) {
  let item = await readItem(id);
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
  const want = ids.filter((v) => !forSale || counts.get(v) === 0).map((v) => ({ id: v, count: forSale ? Math.max(1, Number(count) || 99) : 0 }));
  await setCounts(want);
  return ids.some((v) => (forSale ? counts.get(v) === 0 : counts.get(v) !== 0));
}

module.exports = { setForSale };
