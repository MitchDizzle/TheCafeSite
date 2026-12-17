// The cookie tally (lib/cookies.js, Mitch 2026-12-16): baked is the count
// set in Desserts (plus what sold before it was set), sold is from the day's
// orders (a bag of 2 is 2), and the rest is left over: baked fresh daily,
// nothing carries. In the report by day, and by kind and weekday.
// Run: node --test kitchen/tests/
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const board = require("./board.js");
const cookies = require("../lib/cookies");
const { localDate } = require("../lib/util");

const at = (date, h) => new Date(`${date}T${String(h).padStart(2, "0")}:00:00`);
const rec = (date, h, items) => ({ at: at(date, h).toISOString(), items: items.map(([variation, qty, money = null]) => ({ name: "Homemade Cookies", variation, qty, money })) });
const pick = (k) => ({ kind: k.kind, baked: k.baked, sold: k.sold, left: k.left });

beforeEach(() => cookies._reset());

test("a kind ending in (2) is a bag of 2 of that kind", () => {
  assert.deepEqual(cookies.kindOf("Snicker Doodle (2)"), { kind: "Snicker Doodle", per: 2 });
  assert.deepEqual(cookies.kindOf("Triple Chocolate Chip"), { kind: "Triple Chocolate Chip", per: 1 });
  assert.deepEqual(cookies.kindOf(null), { kind: "Homemade Cookies", per: 1 });
});

test("baked is the count set, plus what sold before it; the rest is left over", () => {
  const d = "2026-12-14";
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 12 }, { name: "Snicker Doodle (2)", count: 3 }], at(d, 7));
  cookies.noteCounts("Cheesecake", [{ name: "Plain", count: 4 }], at(d, 7));
  const records = [
    rec(d, 8, [["Snicker Doodle", 2], ["Snicker Doodle (2)", 1], ["Triple Chocolate Chip", 1]]),
    { at: at(d, 9).toISOString(), items: [{ name: "Cheesecake", variation: "Plain", qty: 1 }] },
  ];
  let t = cookies.dayTally(d, records);
  assert.deepEqual(pick(t.find((k) => k.kind === "Snicker Doodle")), { kind: "Snicker Doodle", baked: 18, sold: 4, left: 14 });
  assert.deepEqual(pick(t.find((k) => k.kind === "Triple Chocolate Chip")), { kind: "Triple Chocolate Chip", baked: null, sold: 1, left: null }, "no count set: sales only");
  assert.equal(t.length, 2, "not the cheesecake");
  // A second batch at noon, typed as what's in the case now.
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 20 }], at(d, 12));
  t = cookies.dayTally(d, [...records, rec(d, 13, [["Snicker Doodle", 5]])]);
  assert.deepEqual(pick(t.find((k) => k.kind === "Snicker Doodle")), { kind: "Snicker Doodle", baked: 22 + 6, sold: 9, left: 19 });
});

test("the report: a day's lines, and a stretch by kind and weekday", () => {
  const mon = "2026-12-07", tue = "2026-12-08";
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 10 }], at(mon, 7));
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 6 }], at(tue, 7));
  const all = { [mon]: { orders: [rec(mon, 9, [["Snicker Doodle", 8]])] }, [tue]: { orders: [rec(tue, 9, [["Snicker Doodle (2)", 2]])] } };
  const c = cookies.forReport([mon, tue], all);
  assert.deepEqual(c.kinds.map(({ name, days, baked, sold, left, leftShare }) => ({ name, days, baked, sold, left, leftShare })), [{ name: "Snicker Doodle", days: 2, baked: 16, sold: 12, left: 4, leftShare: 25 }]);
  assert.deepEqual(c.weekdays.map((w) => [w.name, w.left]), [["Monday", 2], ["Tuesday", 2]]);
  assert.equal(c.leftCost, null, "no costs in config: no price");
  assert.equal(cookies.forReport(["2026-12-01"], {}), null);
  const { buildReport, renderHtml, emailHtml } = require("../lib/report");
  const r = buildReport(mon, mon, all);
  assert.match(renderHtml(r), /<b>Snicker Doodle:<\/b> 10 baked, 8 sold, 2 left over/);
  assert.match(emailHtml(r), /Snicker Doodle: 10 baked, 8 sold, 2 left over/);
});

test("Desserts' Save keeps the cookie counts as baked", async () => {
  const { saveDesserts } = require("../lib/desserts");
  await saveDesserts({ kinds: [{ item: "ITEM-Homemade Cookies", counts: [{ id: "VAR-HC-TC", count: "9" }] }] });
  const t = cookies.dayTally(localDate(), []);
  assert.deepEqual(t.map(pick), [{ kind: "Triple Chocolate Chip", baked: 9, sold: 0, left: 9 }]);
  assert.ok(board);
});

test("how they sold, what for, and the profit with costs set", () => {
  const { cfg } = require("../lib/config");
  const d = "2026-12-15";
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 12 }], at(d, 7));
  const records = [rec(d, 9, [["Snicker Doodle (2)", 3, 9]]), rec(d, 10, [["Snicker Doodle", 1, 1.75]])];
  let k = cookies.dayTally(d, records)[0];
  assert.deepEqual(k.packs, { 1: 1, 2: 3 });
  assert.equal(k.sold, 7);
  assert.equal(k.money, 10.75);
  assert.equal(k.profit, null, "no cost set: no profit");
  cfg.cookieCosts = { "Snicker Doodle": 0.5 };
  cfg.cookieBagCost = 0.1;
  try {
    k = cookies.dayTally(d, records)[0];
    assert.equal(k.profit, 10.75 - 12 * 0.5 - 3 * 0.1, "every cookie baked, and a bag each");
    const { buildReport, renderHtml, emailHtml } = require("../lib/report");
    const r = buildReport(d, d, { [d]: { orders: records } });
    assert.match(renderHtml(r), /Sold as 3 bags of 2, 1 single for \$10\.75, profit \$4\.45/);
    assert.match(emailHtml(r), /Sold as 3 bags of 2, 1 single for \$10\.75/);
    const c = cookies.forReport([d], { [d]: { orders: records } });
    assert.equal(c.kinds[0].money, 10.75);
    assert.equal(c.kinds[0].profit, 4.45);
  } finally { cfg.cookieCosts = {}; cfg.cookieBagCost = 0; }
  // An order saved before the board kept what a line sold for: no total.
  assert.equal(cookies.dayTally(d, [rec(d, 9, [["Snicker Doodle", 1]])])[0].money, null);
});
