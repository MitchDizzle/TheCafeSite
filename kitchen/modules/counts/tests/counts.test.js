// Manage -> Counts (counts.js, Mitch 2026-12-02): one count for every
// size of a dish, taken down as orders come in, every size's count in Square
// set from what's left. Demo mode: Square is the stand-in catalog.
// Run: npm test
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const board = require("../../../tests/board.js");
const counts = require("../counts");
const { mockStock } = require("../../../lib/mock");

const li = (uid, quantity, name, extra = {}) => ({ uid, quantity: String(quantity), name, ...extra });
const order = (id, lines, extra = {}) => ({ id, state: "COMPLETED", created_at: board.minutesFromNow(1), line_items: lines, ...extra });
const bg = (o) => counts.countsView().find((p) => p.key === o);

beforeEach(() => counts._reset());

test("a Full takes 2 biscuits, a Half 1; Square's Full and Half counts follow what's left", async () => {
  await counts.saveCounts([{ key: "bg", left: 6 }]);
  assert.equal(mockStock.get("VAR-BG-F"), 3);
  assert.equal(mockStock.get("VAR-BG-H"), 6);
  await counts.fromOrders([order("A", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })])]);
  assert.equal(bg("bg").left, 4);
  assert.equal(mockStock.get("VAR-BG-F"), 0, "the last 4 are Halves only");
  assert.equal(mockStock.get("VAR-BG-H"), 4);
  assert.equal(counts.countLine(bg("bg")), "Biscuits & Gravy: 4 biscuits left (Half only)");
  // Seen again on the next poll: not taken off twice.
  await counts.fromOrders([order("A", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })])]);
  assert.equal(bg("bg").left, 4);
  await counts.fromOrders([order("A", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })]), order("B", [li("1", 3, "Biscuit & Gravy", { variation_name: "Half" })])]);
  assert.equal(bg("bg").left, 1);
  assert.equal(mockStock.get("VAR-BG-F"), 0, "not enough for a Full: sold out");
  assert.equal(mockStock.get("VAR-BG-H"), 1);
  assert.equal(counts.countLine(bg("bg")), "Biscuits & Gravy: 1 biscuit left (Half only)");
});

test("one order for more than is left goes below zero, and the front's line says so", async () => {
  await counts.saveCounts([{ key: "bg", left: 6 }]);
  await counts.fromOrders([order("C", [li("1", 3, "Biscuit & Gravy", { variation_name: "Full" }), li("2", 3, "Biscuit & Gravy", { variation_name: "Half" })])]);
  assert.equal(bg("bg").left, -3);
  assert.equal(counts.countLine(bg("bg")), "Biscuits & Gravy: 3 biscuits more sold than counted");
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

test("the last 4 biscuits: a Full rung at the till still takes 2; making more puts Fulls back", async () => {
  await counts.saveCounts([{ key: "bg", left: 5 }]);
  assert.equal(mockStock.get("VAR-BG-F"), 2);
  await counts.saveCounts([{ key: "bg", left: 4 }]);
  assert.equal(mockStock.get("VAR-BG-F"), 0);
  await counts.fromOrders([order("TILL", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })])]);
  assert.equal(bg("bg").left, 2);
  assert.equal(mockStock.get("VAR-BG-H"), 2);
  await counts.saveCounts([{ key: "bg", left: 12 }]);
  assert.equal(mockStock.get("VAR-BG-F"), 6);
});

test("the kitchen's button: sets the biscuits without a PIN, on this PC only, and nothing else", async () => {
  const mod = require("../module");
  const route = mod.routes.find((r) => r.path === "/api/kitchen-count");
  assert.equal(route.pin, false);
  assert.equal(route.network, false);
  const shown = () => mod.onBoard(new Date(2026, 11, 29, 9, 0));
  assert.deepEqual(shown().map((p) => p.key), ["bg"]);
  assert.equal((await route.handle({ key: "bg", left: 8 })).ok, true);
  assert.equal(shown()[0].left, 8);
  assert.equal((await route.handle({ key: "soup", left: 8 })).ok, false);
  assert.equal((await route.handle({ key: "bg", left: "abc" })).ok, false);
  assert.equal((await route.handle({ key: "bg", left: null })).ok, true);
  assert.equal(shown()[0].left, null);
});

test("a Biscuit on a sandwich, toast, Big Breakfast or Omelet takes one; other bread doesn't", async () => {
  await counts.saveCounts([{ key: "bg", left: 12 }]);
  const on = (name) => ({ modifiers: [{ name }] });
  // As DoorDash sent one: 2 Breakfast Toast with Biscuit and a Side of Gravy.
  await counts.fromOrders([order("DD", [li("1", 2, "Breakfast Toast", on("Biscuit")), li("2", 1, "Side of Gravy")])]);
  assert.equal(bg("bg").left, 10);
  await counts.fromOrders([order("MIX", [li("1", 1, "Breakfast Sandwich", on("Biscuit")), li("2", 1, "Big Breakfast", on("Biscuit")),
    li("3", 1, "Omelet", { variation_name: "2 Egg", ...on("Biscuit") }), li("4", 1, "Breakfast Sandwich", on("Croissant")), li("5", 1, "Biscuit & Gravy", { variation_name: "Full" })])]);
  assert.equal(bg("bg").left, 5);
  assert.equal(mockStock.get("VAR-BG-H"), 5);
});

test("a new day starts at 20, a guess: it counts down but nothing sells out until someone counts", async () => {
  mockStock.set("VAR-BG-F", 77);
  Object.assign(counts._state(), { date: "2000-01-01", pools: {} });
  const eighteen = order("RUSH", [li("1", 9, "Biscuit & Gravy", { variation_name: "Full" })], { created_at: new Date().toISOString() });
  await counts.fromOrders([eighteen]);
  assert.equal(bg("bg").left, 2);
  assert.equal(bg("bg").guess, true);
  assert.equal(mockStock.get("VAR-BG-F"), 77, "Square left alone");
  assert.equal(counts.countLine(bg("bg")), "Biscuits & Gravy: about 2 biscuits left, not counted yet");
  assert.equal(bg("soup").left, null, "the soup starts with no count");
  await counts.saveCounts([{ key: "bg", left: 14 }]);
  assert.equal(bg("bg").guess, false);
  assert.equal(mockStock.get("VAR-BG-F"), 7, "counted: Square follows");
});

test("the kitchen's button goes away at noon; the count carries on", async () => {
  const mod = require("../module");
  await counts.saveCounts([{ key: "bg", left: 6 }]);
  assert.equal(mod.onBoard(new Date(2026, 11, 29, 11, 59)).length, 1);
  assert.equal(mod.onBoard(new Date(2026, 11, 29, 12, 0)).length, 0);
  await counts.fromOrders([order("LATE", [li("1", 1, "Biscuit & Gravy", { variation_name: "Full" })])]);
  assert.equal(bg("bg").left, 4);
  assert.equal(mockStock.get("VAR-BG-F"), 0);
});
