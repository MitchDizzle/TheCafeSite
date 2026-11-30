// The morning drawer check's email: what it says about the drawers left
// open. Run: node --test kitchen/tests/
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./board.js");
const dc = require("../lib/drawer-check");

test("one drawer left open: the subject says when it was opened, the email says to end it", () => {
  const m = dc.mail([{ opened_at: "2026-11-30T20:08:40Z", state: "OPEN" }]);
  assert.match(m.subject, /^\[Cafe\] The drawer wasn't ended: opened Mon, Nov 30/);
  assert.match(m.text, /still open/);
  assert.match(m.html, /End drawer/);
});

test("two left open: the subject counts them", () => {
  const m = dc.mail([{ opened_at: "2026-11-27T13:00:00Z" }, { opened_at: "2026-11-30T13:00:00Z", description: "Front" }]);
  assert.match(m.subject, /2 drawers still open/);
  assert.match(m.text, /\(Front\)/);
});

test("test mode never checks or emails", async () => {
  await dc.tick(new Date("2026-12-01T07:00:00"));
  assert.match(dc.line(), /test mode/);
});

test("the drawer started at cash-out is fine; one from before 1:30pm on the last open day wasn't cashed out", () => {
  const at = (s) => new Date(s).toISOString();
  const shifts = [
    { id: "a", state: "OPEN", opened_at: at("2026-11-30T14:08:00") },  // Monday's cash-out: Tuesday's drawer
    { id: "b", state: "OPEN", opened_at: at("2026-11-30T06:05:00") },  // Monday morning: never cashed out
    { id: "c", state: "ENDED", opened_at: at("2026-11-27T06:00:00") }, // ended: fine
  ];
  assert.deepEqual(dc.leftOpen(shifts, "2026-12-01").map((s) => s.id), ["b"]);
});

test("on a Monday the last open day is Friday", () => {
  assert.equal(dc.lastOpenDay("2026-12-07"), "2026-12-04");
  const fridayCashOut = { id: "f", state: "OPEN", opened_at: new Date("2026-12-04T14:00:00").toISOString() };
  const thursdays = { id: "t", state: "OPEN", opened_at: new Date("2026-12-03T14:00:00").toISOString() };
  assert.deepEqual(dc.leftOpen([fridayCashOut, thursdays], "2026-12-07").map((s) => s.id), ["t"]);
});
