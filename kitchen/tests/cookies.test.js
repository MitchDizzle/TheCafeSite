// Manage -> Cookies (lib/cookies.js, Mitch 2026-12-16): baked typed in,
// sold from the day's orders (a bag of 2 is 2), left over and where it went,
// kept-for-tomorrow carried to the next day, and the history's waste.
// Run: node --test kitchen/tests/
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
require("./board.js");
const cookies = require("../lib/cookies");
const { localDate } = require("../lib/util");

const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return localDate(d); };
const rec = (items) => ({ items: items.map(([variation, qty]) => ({ name: "Homemade Cookies", variation, qty })) });
const kinds = ["Triple Chocolate Chip", "Snicker Doodle"];

beforeEach(() => cookies._reset());

test("a kind ending in (2) is a bag of 2 of that kind", () => {
  assert.deepEqual(cookies.kindOf("Snicker Doodle (2)"), { kind: "Snicker Doodle", per: 2 });
  assert.deepEqual(cookies.kindOf("Triple Chocolate Chip"), { kind: "Triple Chocolate Chip", per: 1 });
  assert.deepEqual(cookies.kindOf(null), { kind: "Homemade Cookies", per: 1 });
  const sold = cookies.soldIn([rec([["Snicker Doodle (2)", 2], ["snicker doodle", 1]]), { items: [{ name: "Cheesecake", variation: "Plain", qty: 3 }] }], kinds);
  assert.deepEqual(sold, { "Snicker Doodle": 5 });
});

test("left over is baked less sold; kept for tomorrow is added to the next day", () => {
  const d1 = ago(3), d2 = ago(2);
  cookies.saveCookies({ date: d1, baked: { "Snicker Doodle": "12", "Triple Chocolate Chip": "6" }, went: { "Snicker Doodle": "kept", "Triple Chocolate Chip": "tossed" } });
  cookies.saveCookies({ date: d2, baked: { "Snicker Doodle": "6" }, went: { "Snicker Doodle": "tossed" } });
  const days = cookies.worked(kinds, {
    [d1]: { orders: [rec([["Snicker Doodle (2)", 3], ["Triple Chocolate Chip", 4]])] },
    [d2]: { orders: [rec([["Snicker Doodle", 9]])] },
  });
  const row = (date, kind) => days.find((d) => d.date === date).kinds.find((k) => k.kind === kind);
  assert.deepEqual(row(d1, "Snicker Doodle"), { kind: "Snicker Doodle", carried: 0, baked: 12, sold: 6, left: 6, went: "kept" });
  assert.equal(row(d1, "Triple Chocolate Chip").left, 2);
  assert.deepEqual(row(d2, "Snicker Doodle"), { kind: "Snicker Doodle", carried: 6, baked: 6, sold: 9, left: 3, went: "tossed" });
  assert.equal(row(d2, "Triple Chocolate Chip"), undefined, "nothing baked, kept or sold: not listed");
});

test("the view: today's sales from the demo orders, and the history's waste by kind", async () => {
  cookies.saveCookies({ date: ago(1), baked: { "Snicker Doodle": "10" }, went: { "Snicker Doodle": "tossed" } });
  cookies.saveCookies({ date: localDate(), baked: { "Snicker Doodle": "8", "Triple Chocolate Chip": "" } });
  const v = await cookies.cookiesView();
  assert.deepEqual(v.kinds, ["Triple Chocolate Chip", "Snicker Doodle"]);
  const sd = v.day.kinds.find((k) => k.kind === "Snicker Doodle");
  assert.equal(sd.baked, 8);
  assert.ok(sd.sold >= 0 && sd.left === 8 - sd.sold);
  assert.equal(v.day.kinds.find((k) => k.kind === "Triple Chocolate Chip").baked, null, "blank: not counted");
  const k = v.history.kinds.find((x) => x.name === "Snicker Doodle");
  assert.equal(k.baked, 10);
  assert.equal(k.tossed, 10 - k.sold);
  assert.equal(v.history.tossedCost, null, "no costs in config: no price");
});

test("only the last two weeks, whole numbers, known choices", () => {
  assert.throws(() => cookies.saveCookies({ date: ago(20), baked: { "Snicker Doodle": "1" } }), /two weeks/);
  assert.throws(() => cookies.saveCookies({ date: localDate(), baked: { "Snicker Doodle": "1.5" } }), /0 to 999/);
  assert.throws(() => cookies.saveCookies({ date: localDate(), baked: { "Snicker Doodle": "1" }, went: { "Snicker Doodle": "eaten" } }), /choices/);
});
