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
