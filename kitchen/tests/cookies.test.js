// The cookie tally (lib/cookies.js, Mitch 2026-12-16): baked is the count
// set in Desserts (plus what sold before it was set), sold is from the day's
// orders (a bag of 2 is 2), and the rest is left over, which the next
// morning's count takes back first (Mitch 2026-12-18); a count set to 0 at
// the end of the day changes nothing. In the report by day, and by kind and
// weekday.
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

test("Specialty Cookies, at their own price, are in the tally too (Mitch 2026-12-30)", () => {
  const d = "2026-12-30";
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 12 }], at(d, 7));
  cookies.noteCounts("Specialty Cookies", [{ name: "Strawberry Cheesecake", count: 8 }, { name: "Regular", count: 5 }], at(d, 7));
  const records = [rec(d, 9, [["Snicker Doodle", 2, 3.5]]), { at: at(d, 10).toISOString(), items: [
    { name: "Specialty Cookies", variation: "Strawberry Cheesecake", qty: 3, money: 9 }, { name: "Specialty Cookies", variation: null, qty: 1, money: 3 }] }];
  assert.deepEqual(cookies.dayTally(d, records).map((k) => ({ ...pick(k), money: k.money })), [
    { kind: "Snicker Doodle", baked: 12, sold: 2, left: 10, money: 3.5 },
    { kind: "Strawberry Cheesecake", baked: 8, sold: 3, left: 5, money: 9 },
    { kind: "Specialty Cookies", baked: 5, sold: 1, left: 4, money: 3 }]);
  assert.equal(cookies.forReport([d], { [d]: { orders: records } }).money, 15.5);
  assert.equal(cookies.lastLeft("Specialty Cookies", { [d]: { orders: records } }, at("2026-12-31", 6)).left.regular, 4);
});

test("the report: a day's lines, and a stretch by kind and weekday", () => {
  const mon = "2026-12-07", tue = "2026-12-08";
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 10 }], at(mon, 7));
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 6 }], at(tue, 7));
  const all = { [mon]: { orders: [rec(mon, 9, [["Snicker Doodle", 8]])] }, [tue]: { orders: [rec(tue, 9, [["Snicker Doodle (2)", 2]])] } };
  const c = cookies.forReport([mon, tue], all);
  // Tuesday's 6 is Monday's 2 left over and 4 baked.
  assert.deepEqual(c.kinds.map(({ name, days, carried, baked, sold, left, leftShare }) => ({ name, days, carried, baked, sold, left, leftShare })), [{ name: "Snicker Doodle", days: 2, carried: 2, baked: 14, sold: 12, left: 4, leftShare: 25 }]);
  assert.deepEqual(c.weekdays.map((w) => [w.name, w.left]), [["Monday", 2], ["Tuesday", 2]]);
  assert.equal(c.money, null, "orders saved without what they sold for: no total");
  assert.equal(cookies.forReport(["2026-12-01"], {}), null);
  const { buildReport, renderHtml, emailHtml } = require("../lib/report");
  const r = buildReport(mon, mon, all);
  assert.match(renderHtml(r), /<b>Snicker Doodle:<\/b> 10 baked, 8 sold, 2 left over/);
  assert.match(emailHtml(r), /Snicker Doodle: 10 baked, 8 sold, 2 left over/);
});

test("Desserts' Save keeps the cookie counts as baked", async () => {
  const { saveDesserts } = require("../modules/desserts/desserts");
  await saveDesserts({ kinds: [{ item: "ITEM-Homemade Cookies", counts: [{ id: "VAR-HC-TC", count: "9" }] }] });
  const t = cookies.dayTally(localDate(), []);
  assert.deepEqual(t.map(pick), [{ kind: "Triple Chocolate Chip", baked: 9, sold: 0, left: 9 }]);
  assert.ok(board);
});

test("how they sold, and what for in Square", () => {
  const d = "2026-12-15";
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 12 }], at(d, 7));
  const records = [rec(d, 9, [["Snicker Doodle (2)", 3, 9]]), rec(d, 10, [["Snicker Doodle", 1, 1.75]])];
  const k = cookies.dayTally(d, records)[0];
  assert.deepEqual(k.packs, { 1: 1, 2: 3 });
  assert.equal(k.sold, 7);
  assert.equal(k.money, 10.75);
  const { buildReport, renderHtml, emailHtml } = require("../lib/report");
  const r = buildReport(d, d, { [d]: { orders: records } });
  assert.match(renderHtml(r), /Sold as 3 bags of 2, 1 single for \$10\.75</);
  assert.match(emailHtml(r), /Sold as 3 bags of 2, 1 single for \$10\.75/);
  assert.equal(cookies.forReport([d], { [d]: { orders: records } }).kinds[0].money, 10.75);
  assert.match(renderHtml(r), /All cookies:<\/b> \$10\.75 in Square/);
  assert.match(emailHtml(r), /All cookies: \$10\.75 in Square/);
  // An order saved before the board kept what a line sold for: no total.
  assert.equal(cookies.dayTally(d, [rec(d, 9, [["Snicker Doodle", 1]])])[0].money, null);
});

test("set to 0 at the end of the day: baked and left over stay as they were", () => {
  const d = "2026-12-16";
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 12 }, { name: "Snicker Doodle (2)", count: 4 }], at(d, 7));
  const records = [rec(d, 9, [["Snicker Doodle", 9], ["Snicker Doodle (2)", 1]])];
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 0 }, { name: "Snicker Doodle (2)", count: 0 }], at(d, 15));
  assert.deepEqual(pick(cookies.dayTally(d, records)[0]), { kind: "Snicker Doodle", baked: 20, sold: 11, left: 9 });
  // A second batch after that still counts.
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 6 }], at(d, 16));
  assert.deepEqual(pick(cookies.dayTally(d, records)[0]), { kind: "Snicker Doodle", baked: 26, sold: 11, left: 15 });
});

test("left over goes back in the case the next morning, Friday's on a Monday", () => {
  const fri = "2026-12-11", mon = "2026-12-14";
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 12 }, { name: "Snicker Doodle (2)", count: 3 }], at(fri, 7));
  const all = { [fri]: { orders: [rec(fri, 9, [["Snicker Doodle", 9], ["Snicker Doodle (2)", 1]])] } };
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 0 }, { name: "Snicker Doodle (2)", count: 0 }], at(fri, 15));
  // What Desserts shows on Monday morning, each kind in its own units.
  assert.deepEqual(cookies.lastLeft("Homemade Cookies", all, at(mon, 6)), { date: fri, left: { "snicker doodle": 3, "snicker doodle (2)": 2 } });
  assert.deepEqual(cookies.lastLeft("Cheesecake", all, at(mon, 6)), { date: null, left: {} });
  // Monday: 15 singles (3 of them Friday's), and the 2 bags with none baked.
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 15 }, { name: "Snicker Doodle (2)", count: 2 }], at(mon, 7));
  all[mon] = { orders: [rec(mon, 10, [["Snicker Doodle", 10]])] };
  const c = cookies.forReport([mon], all);
  assert.equal(c.days[0].prevDate, fri);
  const k = c.days[0].kinds[0];
  assert.deepEqual({ carried: k.carried, baked: k.baked, sold: k.sold, left: k.left }, { carried: 3 + 4, baked: 12, sold: 10, left: 9 });
  const { buildReport, renderHtml } = require("../lib/report");
  assert.match(renderHtml(buildReport(mon, mon, all)), /<b>Snicker Doodle:<\/b> 7 from the day before, 12 baked, 10 sold, 9 left over/);
  // Thrown out instead: a smaller first count takes back only that many.
  cookies._reset();
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 12 }], at(fri, 7));
  cookies.noteCounts("Homemade Cookies", [{ name: "Snicker Doodle", count: 2 }], at(mon, 7));
  const k2 = cookies.forReport([mon], { [fri]: { orders: [rec(fri, 9, [["Snicker Doodle", 2]])] }, [mon]: { orders: [] } }).days[0].kinds[0];
  assert.deepEqual({ carried: k2.carried, baked: k2.baked }, { carried: 2, baked: 0 });
  // Four days back is too long ago.
  assert.deepEqual(cookies.leftBefore("2026-12-18", {}).date, null);
});

test("Desserts shows each cookie kind's left over from the day before", async () => {
  const { dessertItems } = require("../modules/desserts/desserts");
  const y = new Date(); y.setDate(y.getDate() - 1); y.setHours(5, 0, 0, 0);
  cookies.noteCounts("Homemade Cookies", [{ name: "Triple Chocolate Chip", count: 40 }], y);
  const it = (await dessertItems()).find((i) => i.name === "Homemade Cookies");
  const k = it.kinds.find((x) => x.name === "Triple Chocolate Chip");
  assert.ok(k.lastLeft > 0 && k.lastLeft <= 40, `left over shown: ${k.lastLeft}`);
  assert.equal(it.lastLeftDate, localDate(y));
  assert.ok(!(await dessertItems()).find((i) => i.name === "Cheesecake").kinds.some((x) => x.lastLeft));
});
