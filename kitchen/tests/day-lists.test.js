// Open the day and Close the day (lib/day-lists.js): what the drawer's
// answer means, when the week's counter sign is on the list, what stops the
// PC being shut down, and the drawer's line on the day's report.
// Run: node --test kitchen/tests/
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./board.js");
const lists = require("../lib/day-lists");
const report = require("../lib/report");
const mail = require("../lib/report-mail");

const at = (s) => new Date(s).toISOString();
const cash = (amount) => ({ amount, currency: "USD" });
const today = { id: "a", state: "CLOSED", opened_at: at("2026-12-28T14:15:00"), ended_at: at("2026-12-29T14:05:00"), closed_at: at("2026-12-29T14:06:00"), expected_cash_money: cash(31245), closed_cash_money: cash(31220) };
const next = { id: "b", state: "OPEN", opened_at: at("2026-12-29T14:07:00") };

test("the drawer: ended and counted, 25 cents short, tomorrow's started", () => {
  const d = lists.drawerOf([next, today], "2026-12-29");
  assert.deepEqual([d.ended, d.expected, d.counted, d.diff, d.nextOpen, d.openSince], [true, 312.45, 312.2, -0.25, true, null]);
});
test("the drawer still open, or yesterday's ended one, isn't today's done", () => {
  assert.equal(lists.drawerOf([{ ...today, state: "OPEN", ended_at: undefined, closed_at: undefined }], "2026-12-29").ended, false);
  assert.equal(lists.drawerOf([today, next], "2026-12-30").ended, false);
  assert.equal(lists.drawerOf([], "2026-12-29").ended, false);
});
test("ended with no count: said so, never $0; tomorrow's not started", () => {
  const d = lists.drawerOf([{ ...today, state: "ENDED", closed_cash_money: undefined }], "2026-12-29");
  assert.deepEqual([d.ended, d.counted, d.diff, d.nextOpen], [true, null, null, false]);
});
test("an old drawer left open isn't tomorrow's", () => {
  const d = lists.drawerOf([today, { id: "c", state: "OPEN", opened_at: at("2026-12-24T06:00:00") }], "2026-12-29");
  assert.equal(d.nextOpen, false);
  assert.ok(d.openSince);
});

test("the week's counter sign: Thursday's closing, Friday's opening, Friday's closing only if still not done", () => {
  lists._set({});
  const shown = (date, list) => !!lists.weekSign(date, list);
  assert.deepEqual([shown("2026-12-30", "close"), shown("2026-12-31", "open"), shown("2026-12-31", "close"), shown("2027-01-01", "open"), shown("2027-01-01", "close")], [false, false, true, true, true]);
  lists.tick("2026-12-31", "week-sign");
  assert.ok(lists.weekSign("2027-01-01", "open").at); // done Thursday: ticked on Friday
  assert.equal(shown("2027-01-01", "close"), false);
  assert.equal(lists.weekSign("2027-01-07", "close").at, null); // the week after's is a new one
});
test("next week's days with nothing in Specials are named; a closed day is fine", () => {
  const days = { "2027-01-04": { items: { "Lunch Special": {} } }, "2027-01-05": { items: {}, closed: true }, "2027-01-06": { items: {} }, "2027-01-08": { items: { "Soup of the Day": {} } } };
  assert.deepEqual(lists.missingNextWeek("2026-12-31", days), ["2027-01-06", "2027-01-07"]);
});

test("no shutting down with an order open, even anyway; a report that won't go can be left", () => {
  const v = (orders, sentAt) => ({ orders, report: { sentAt, canSend: true } });
  assert.match(lists.notYet(v([{ name: "Mike" }], "x"), true), /still open: Mike/);
  assert.match(lists.notYet(v([], null), false), /report hasn't gone/);
  assert.equal(lists.notYet(v([], null), true), null);
  assert.equal(lists.notYet(v([], "x"), false), null);
});

test("the day's report has the drawer, on the page and in the email; a week's doesn't", () => {
  const order = { id: "1", at: at("2026-12-29T11:00:00"), meal: "lunch", sales: 10, net: 10, items: [{ name: "Cheeseburger", qty: 1 }] };
  const all = { "2026-12-29": { orders: [order] } };
  lists._set({ drawers: { "2026-12-29": lists.drawerOf([today, next], "2026-12-29") } });
  const r = report.buildReport("2026-12-29", "2026-12-29", all);
  const words = /Cash drawer: \$312\.45 expected, \$312\.20 counted, \$0\.25 short\./;
  for (const out of [report.renderHtml(r), report.emailHtml(r), report.emailText(r)]) assert.match(out, words);
  assert.doesNotMatch(report.renderHtml(report.buildReport("2026-12-28", "2027-01-03", all)), /Cash drawer/);
  lists._set({});
  assert.doesNotMatch(report.emailText(report.buildReport("2026-12-29", "2026-12-29", all)), /Cash drawer/);
});

test("test mode never emails the closing report", async () => {
  await assert.rejects(mail.sendClosing(), /Test mode/);
});

test("cookies to 0: only the cookies with some left are sent, and nothing at all when there are none", async () => {
  const desserts = require("../lib/desserts");
  const real = { dessertItems: desserts.dessertItems, saveDesserts: desserts.saveDesserts };
  const kinds = [{ id: "sd", name: "Snicker Doodle", count: 3 }, { id: "tc", name: "Triple Chocolate", count: 0 }, { id: "fs", name: "Five Spice", count: null }];
  const sent = [];
  desserts.dessertItems = async () => [{ id: "cheese", name: "Cheesecake", kinds: [{ id: "p", name: "Plain", count: 6 }] }, { id: "ck", name: "Homemade Cookies", kinds }];
  desserts.saveDesserts = async ({ kinds: k }) => { sent.push(k); for (const c of k[0].counts) kinds.find((x) => x.id === c.id).count = Number(c.count); return []; };
  try {
    assert.deepEqual((await lists.zeroCookies()).kinds, []);
    assert.deepEqual(sent, [[{ item: "ck", counts: [{ id: "sd", count: "0" }] }]]);
    await lists.zeroCookies();
    assert.equal(sent.length, 1);
  } finally { Object.assign(desserts, real); }
});
