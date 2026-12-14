// The deli salad that changes every few days (Mitch 2026-12-14): one item in
// Square (cfg.saladItem), sold out while its box on Specials is empty, and a
// swap side on Lunch Special and the hot sandwiches while there is one.
// Run: node --test kitchen/tests/
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const board = require("./board.js");

const { swapsFor, hotSideWords, dayDescription, applySalad, savePlanDays, plan, cfg } = board;
const { mockItems, mockStock } = require("../lib/mock");
const { localDate } = require("../lib/util");

beforeEach(() => { plan.saladNow = ""; plan.extraSides = {}; plan.frontExtra = {}; plan.soupSide = false; plan.swapSides = ["Cucumber Salad", "Cottage Cheese"]; plan.swapKinds = {}; });

test("the deli salad is a daily item, so Specials has a box for it", () => {
  assert.ok(cfg.dailyItems.includes("Deli Salad of the Day"));
});

test("an empty box is kept as typed, so it can make the salad sold out", () => {
  const today = localDate();
  savePlanDays({ [today]: { items: { "Lunch Special": { today: "Meatloaf" }, "Deli Salad of the Day": { today: "" } } } });
  assert.deepEqual(plan.days[today].items["Deli Salad of the Day"], { today: "", prices: {} });
  savePlanDays({ [today]: { items: { "Lunch Special": { today: "Meatloaf" }, "Soup of the Day": { today: "" } } } });
  assert.equal(plan.days[today].items["Soup of the Day"], undefined, "any other empty box still leaves Square alone");
});

test("sold out at 0 while it's Regular; for sale once it's a salad, and on the swap lists", async () => {
  await board.loadCatalog();
  await applySalad();
  assert.equal(mockStock.get("VAR-DSD"), 0);
  assert.equal(plan.saladNow, "");
  assert.deepEqual(swapsFor("2026-12-14", null), ["Cucumber Salad", "Cottage Cheese"]);

  const item = mockItems.get("ITEM-Deli Salad of the Day");
  item.item_data.variations[0].item_variation_data.name = "Twice Baked Potato Salad";
  await applySalad();
  assert.equal(mockStock.get("VAR-DSD"), 99);
  assert.equal(plan.saladNow, "Twice Baked Potato Salad");
  assert.deepEqual(swapsFor("2026-12-14", null), ["Twice Baked Potato Salad", "Cucumber Salad", "Cottage Cheese"]);
  assert.deepEqual(hotSideWords(null, "2026-12-14"), ["Twice Baked Potato Salad"]);
  assert.equal(dayDescription("Deli Salad of the Day", null), "Twice Baked Potato Salad. Our deli salad changes every few days.");

  mockStock.set("VAR-DSD", 12);
  await applySalad();
  assert.equal(mockStock.get("VAR-DSD"), 12, "a count set by hand isn't written over");

  mockItems.get("ITEM-Deli Salad of the Day").item_data.variations[0].item_variation_data.name = "Regular";
  await applySalad();
  assert.equal(mockStock.get("VAR-DSD"), 0);
  assert.deepEqual(hotSideWords(null, "2026-12-14"), []);
  assert.equal(dayDescription("Deli Salad of the Day", null), "Our deli salad changes every few days.");
});
