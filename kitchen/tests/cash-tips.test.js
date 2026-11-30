// Manage -> Cash tips: a day's count saved, refused or taken off, and the
// totals the reports read. Run: node --test kitchen/tests/
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./board.js");
const ct = require("../lib/cash-tips");
const { localDate } = require("../lib/util");

test("a day's count is saved as dollars, and empty takes it off", () => {
  assert.deepEqual(ct.setCashTips("2026-11-24", "$23.5"), { ok: true, amount: 23.5 });
  assert.equal(ct.cashTipsOn("2026-11-24"), 23.5);
  assert.deepEqual(ct.setCashTips("2026-11-24", ""), { ok: true, amount: null });
  assert.equal(ct.cashTipsOn("2026-11-24"), null);
});

test("a bad amount or a day still to come is refused", () => {
  assert.equal(ct.setCashTips("2026-11-24", "lots").ok, false);
  assert.equal(ct.setCashTips("2026-11-24", "-4").ok, false);
  assert.equal(ct.setCashTips("not a day", "4").ok, false);
  const next = new Date(`${localDate()}T12:00:00`);
  next.setDate(next.getDate() + 1);
  assert.equal(ct.setCashTips(localDate(next), "4").ok, false);
});

test("a stretch adds up the days saved and says how many", () => {
  ct.setCashTips("2026-11-25", "10");
  ct.setCashTips("2026-11-26", "12.25");
  assert.deepEqual(ct.cashTipsFor(["2026-11-25", "2026-11-26", "2026-11-27"]), { amount: 22.25, days: 2 });
  assert.deepEqual(ct.cashTipsFor(["2026-11-27"]), { amount: null, days: 0 });
});
