// Auto off: the PC shuts down at 9pm Central, with a minute's countdown the
// board's Keep it on can stop, once a night, and never long after the time.
// Test mode: power() only says what it would have done. Run: node --test kitchen/tests/
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./board.js");
const off = require("../lib/auto-off");

const cst = (t) => new Date(`2026-11-06T${t}-06:00`);

test("9pm Central starts a countdown, then shuts down once", () => {
  off._reset();
  off.tick(cst("20:59:30"));
  assert.equal(off.view().endsAt, null);
  off.tick(cst("21:00:05"));
  assert.ok(off.view().endsAt);
  assert.equal(off.view().time, "9pm");
  off.tick(cst("21:01:10")); // the countdown has run out: shut down (test mode: logged only)
  assert.equal(off.view().endsAt, null);
  off.tick(cst("21:02:00")); // not again tonight
  assert.equal(off.view().endsAt, null);
});

test("Keep it on stops the countdown and stays off", () => {
  off._reset();
  off.tick(cst("21:00:05"));
  off.setOn(false);
  assert.equal(off.view().endsAt, null);
  off.tick(cst("21:05:00"));
  assert.equal(off.view().endsAt, null);
  assert.equal(off.view().on, false);
});

test("a PC turned on later in the evening is left alone", () => {
  off._reset();
  off.tick(cst("22:00:00"));
  assert.equal(off.view().endsAt, null);
});

test("Central time, whatever the PC's clock zone", () => {
  assert.deepEqual(off.central(new Date("2026-11-07T03:00:00Z")), { date: "2026-11-06", minutes: 21 * 60 });
});

// Closed days (Mitch 2026-12-03): the BIOS wakes the PC every morning, so on
// a day the cafe is closed it goes off again at 9am unless someone used it.
// 2026-11-07 is a Saturday, 2026-11-06 a Friday.
const sat = (t) => new Date(`2026-11-07T${t}-06:00`);
const woke = (d) => ({ booted: d.getTime() });

test("a closed Saturday nobody used: a countdown at 9am, then off once", () => {
  off._reset(woke(sat("05:00:00")));
  off.tick(sat("08:59:30"));
  assert.equal(off.view().endsAt, null);
  off.tick(sat("09:00:05"));
  assert.ok(off.view().endsAt);
  assert.equal(off.view().closedDay, true);
  assert.equal(off.view().closedTime, "9am");
  off.tick(sat("09:01:10")); // shut down (test mode: logged only)
  assert.equal(off.view().endsAt, null);
  off.tick(sat("09:02:00"));
  assert.equal(off.view().endsAt, null);
});

test("someone used the board or the front that day: left on", () => {
  off._reset(woke(sat("05:00:00")));
  off.used(sat("07:30:00"));
  off.tick(sat("09:00:05"));
  assert.equal(off.view().endsAt, null);
});

test("someone pressing anything during the countdown stops it", () => {
  off._reset(woke(sat("05:00:00")));
  off.tick(sat("09:00:05"));
  assert.ok(off.view().endsAt);
  off.used(sat("09:00:20"));
  assert.equal(off.view().endsAt, null);
  off.tick(sat("09:01:10"));
  assert.equal(off.view().endsAt, null);
});

test("yesterday's use doesn't count today", () => {
  off._reset(woke(sat("05:00:00")));
  off.used(cst("15:00:00")); // Friday afternoon
  off.tick(sat("09:00:05"));
  assert.ok(off.view().endsAt);
});

test("a PC switched on after 9am on a closed day is left alone", () => {
  off._reset(woke(sat("09:10:00")));
  off.tick(sat("09:12:00"));
  assert.equal(off.view().endsAt, null);
});

test("an open day isn't touched at 9am, still off at 9pm", () => {
  off._reset(woke(cst("05:00:00")));
  off.tick(cst("09:00:05"));
  assert.equal(off.view().endsAt, null);
  off.tick(cst("21:00:05"));
  assert.ok(off.view().endsAt);
  assert.equal(off.view().closedDay, false);
});

test("a weekday marked Closed this day in Specials counts as closed", () => {
  const { plan } = require("../lib/specials/plan");
  assert.equal(off.closedDay("2026-11-26"), false); // Thursday, open
  plan.days["2026-11-26"] = { items: {}, closed: "Thanksgiving" };
  try {
    assert.equal(off.closedDay("2026-11-26"), true);
    assert.equal(off.closedDay("2026-11-28"), true); // Saturday
  } finally { delete plan.days["2026-11-26"]; }
});

test("Keep it on during the 9am countdown keeps it on for the day", () => {
  off._reset(woke(sat("05:00:00")));
  off.tick(sat("09:00:05"));
  off.setOn(false);
  assert.equal(off.view().endsAt, null);
  off.tick(sat("21:00:05"));
  assert.equal(off.view().endsAt, null);
});
