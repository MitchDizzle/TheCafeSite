// Manage -> Counts (lib/counts.js, Mitch 2026-12-02): one count for every
// size of a dish, taken down as orders come in, every size's count in Square
// set from what's left. Demo mode: Square is the stand-in catalog.
// Run: node --test kitchen/tests/
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const board = require("./board.js");
const counts = require("../lib/counts");
const { mockStock } = require("../lib/mock");

const li = (uid, quantity, name, extra = {}) => ({ uid, quantity: String(quantity), name, ...extra });
const order = (id, lines, extra = {}) => ({ id, state: "COMPLETED", created_at: board.minutesFromNow(1), line_items: lines, ...extra });
const bg = (o) => counts.countsView().find((p) => p.key === o);

beforeEach(() => counts._reset());

test("a Full takes 2 halves, a Half 1; Square's Full and Half counts follow what's left", async () => {
  await counts.saveCounts([{ key: "bg", left: 6 }]);
  assert.equal(mockStock.get("VAR-BG-F"), 3);
  assert.equal(mockStock.get("VAR-BG-H"), 6);
  await counts.fromOrders([order("A", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })])]);
  assert.equal(bg("bg").left, 4);
  assert.equal(mockStock.get("VAR-BG-F"), 2);
  assert.equal(mockStock.get("VAR-BG-H"), 4);
  // Seen again on the next poll: not taken off twice.
  await counts.fromOrders([order("A", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })])]);
  assert.equal(bg("bg").left, 4);
  await counts.fromOrders([order("A", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })]), order("B", [li("1", 3, "Biscuit & Gravy", { variation_name: "Half" })])]);
  assert.equal(bg("bg").left, 1);
  assert.equal(mockStock.get("VAR-BG-F"), 0, "not enough for a Full: sold out");
  assert.equal(mockStock.get("VAR-BG-H"), 1);
  assert.equal(counts.countLine(bg("bg")), "Biscuits & Gravy: 1 half left (0 Full)");
});

test("one order for more than is left goes below zero, and the front's line says so", async () => {
  await counts.saveCounts([{ key: "bg", left: 6 }]);
  await counts.fromOrders([order("C", [li("1", 3, "Biscuit & Gravy", { variation_name: "Full" }), li("2", 3, "Biscuit & Gravy", { variation_name: "Half" })])]);
  assert.equal(bg("bg").left, -3);
  assert.equal(counts.countLine(bg("bg")), "Biscuits & Gravy: 3 halves more sold than counted");
  assert.equal(mockStock.get("VAR-BG-H"), 0);
});

test("a canceled order gives its share back; orders rung before the count aren't taken off", async () => {
  await counts.saveCounts([{ key: "bg", left: 6 }]);
  const early = { ...order("E", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })]), created_at: board.minutesFromNow(-30) };
  await counts.fromOrders([early, order("D", [li("1", 2, "Biscuit & Gravy", { variation_name: "Full" })])]);
  assert.equal(bg("bg").left, 2);
  await counts.fromOrders([early, order("D", [li("1", 2, "Biscuit & Gravy", { variation_name: "Full" })], { state: "CANCELED" })]);
  assert.equal(bg("bg").left, 6);
});

test("soup: a Bowl is 2 cups, a Cup of Soup side on a sandwich 1; a Bowl can be set to 3", async () => {
  await counts.saveCounts([{ key: "soup", left: 10 }]);
  await counts.fromOrders([order("S", [li("1", 1, "Soup of the Day", { variation_name: "Bowl" }), li("2", 2, "Patty Melt", { modifiers: [{ name: "Cup of Soup" }] })])]);
  assert.equal(bg("soup").left, 6);
  assert.equal(mockStock.get("VAR-SB"), 3);
  await counts.saveCounts([{ key: "soup", left: 9, sizes: { Bowl: 3 } }]);
  assert.equal(mockStock.get("VAR-SB"), 3);
  assert.equal(mockStock.get("VAR-SC"), 9);
});

test("Stop counting: the line goes and nothing more is taken off", async () => {
  await counts.saveCounts([{ key: "bg", left: 6 }]);
  await counts.saveCounts([{ key: "bg", left: null }]);
  assert.equal(bg("bg").left, null);
  assert.equal(counts.countLine(bg("bg")), null);
});
