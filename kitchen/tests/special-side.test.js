// The Special Side (cfg.specialSideItem) is sold out in Square on a day with
// no side for it, and for sale again on one with a side (Mitch 2026-12-28:
// ordered on DoorDash on a choice-of-side day).
// Run: node --test kitchen/tests/
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const board = require("./board.js");

const { applySides, plan } = board;
const { mockItems, mockStock } = require("../lib/mock");

const DATE = "2026-12-28";
const day = (extra) => ({ items: { "Lunch Special": { today: "BBQ Beef Sandwich", prices: {} } }, ...extra });
const apply = async (d) => {
  const r = await applySides(DATE, d);
  assert.equal(r.error, undefined);
};
const listOn = () => (mockItems.get("ITEM-Special Side").item_data.modifier_list_info || []).some((i) => i.enabled);

beforeEach(async () => {
  mockStock.delete("VAR-SS");
  await board.loadCatalog();
  plan.sidesApplied = {}; plan.extraSides = {}; plan.frontExtra = {}; plan.counterOnly = {}; plan.swapSides = ["Tossed Salad"];
});

test("sold out on a choice-of-side day, even before its list was ever made", async () => {
  await apply(day({ anySide: true }));
  assert.equal(mockStock.get("VAR-SS"), 0);
  assert.equal(mockItems.get("ITEM-Special Side").item_data.variations[0].item_variation_data.track_inventory, true);
});

test("for sale on a day with a side, sold out again after, with a default side too", async () => {
  await apply(day({ sides: ["Rice", "Beans"] }));
  assert.equal(mockStock.get("VAR-SS"), 999);
  assert.equal(listOn(), true);
  await apply(day({ anySide: true, defaultSide: "Mac & Cheese" }));
  assert.equal(mockStock.get("VAR-SS"), 0);
  assert.equal(listOn(), false);
});

test("a choice-of-side day with an extra side has one to sell", async () => {
  await apply(day({ anySide: true }));
  plan.extraSides = { [DATE]: ["Cheesy Potatoes"] };
  await apply(day({ anySide: true }));
  assert.equal(mockStock.get("VAR-SS"), 999);
});

test("sold out with no side on the plate, and with nothing planned", async () => {
  await apply(day({ sides: ["Corn"] }));
  await apply(day({}));
  assert.equal(mockStock.get("VAR-SS"), 0);
  await apply(day({ sides: ["Corn"] }));
  await apply(null);
  assert.equal(mockStock.get("VAR-SS"), 0);
});

test("a count set by hand on a day with a side isn't written over", async () => {
  await apply(day({ sides: ["Corn"] }));
  mockStock.set("VAR-SS", 12);
  await apply(day({ sides: ["Green Beans"] }));
  assert.equal(mockStock.get("VAR-SS"), 12);
});

test("only counter-only sides: sold out, its list still on for the till; one sold online too: for sale", async () => {
  plan.extraSides = { [DATE]: ["Cheesy Potatoes"] };
  plan.counterOnly = { [DATE]: ["Cheesy Potatoes"] };
  await apply(day({ sides: ["Corn"] }));
  assert.equal(mockStock.get("VAR-SS"), 999);
  await apply(day({ anySide: true }));
  assert.equal(mockStock.get("VAR-SS"), 0);
  assert.equal(listOn(), true);
});
