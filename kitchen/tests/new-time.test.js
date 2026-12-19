// A pickup time changed on the front page (Mitch 2026-12-17): the board goes
// by it until Square changes the order's own time; never a delivery. And a
// time changed in Square on an order already cleared (Done, Handed off)
// brings it back for the new time (client 2026-11-06); deliveries don't.
// Run: npm test
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const board = require("./board.js");
const { newTime } = require("../lib/state");
const { frontHiddenReason } = require("../lib/tickets");

const { toTicket, minutesFromNow } = board;
const li = (quantity, name) => ({ quantity: String(quantity), name });

function pickup(due, extra = {}) {
  return {
    id: "NEWTIMEORDER0001", state: "OPEN", created_at: minutesFromNow(-5), source: { name: "Ordering Profile - Web" },
    fulfillments: [{ uid: "f1", type: "PICKUP", state: "PROPOSED", pickup_details: { pickup_at: due, recipient: { display_name: "Pat" } } }],
    line_items: [li(1, "Omelet")], ...extra,
  };
}

beforeEach(() => { board.reset(); for (const id of Object.keys(newTime)) delete newTime[id]; });

test("a time changed at the front is the one the board goes by", () => {
  const own = minutesFromNow(10), later = minutesFromNow(45);
  newTime.NEWTIMEORDER0001 = { from: own, to: later, at: new Date().toISOString() };
  const t = toTicket(pickup(own)).ticket;
  assert.equal(t.dueAt, later);
  assert.equal(t.ownDueAt, own);
  assert.equal(t.timeMoved, true);
  // Later than the board looks ahead: off the kitchen board for now.
  assert.match(board.hiddenReason(t, Date.now()), /more than/);
});

test("a time changed in Square since wins", () => {
  const own = minutesFromNow(10);
  newTime.NEWTIMEORDER0001 = { from: own, to: minutesFromNow(45), at: new Date().toISOString() };
  const square = minutesFromNow(20);
  const t = toTicket(pickup(square)).ticket;
  assert.equal(t.dueAt, square);
  assert.equal(t.timeMoved, false);
});

test("a counter order with no time can be given one", () => {
  const to = minutesFromNow(30);
  newTime.NEWTIMEORDER0002 = { from: null, to, at: new Date().toISOString() };
  const t = toTicket({
    id: "NEWTIMEORDER0002", state: "COMPLETED", created_at: minutesFromNow(-1), source: { name: "Square Point of Sale" },
    tenders: [{ id: "r7kq2mXpLw", type: "CARD" }], ticket_name: "Sam",
    fulfillments: [{ uid: "f1", type: "PICKUP", state: "COMPLETED", pickup_details: { schedule_type: "ASAP" } }],
    line_items: [li(1, "Cheeseburger")],
  }).ticket;
  assert.equal(t.dueAt, to);
  assert.equal(t.ownDueAt, null);
});

test("one moved hours ahead stays on the front page", () => {
  const own = minutesFromNow(10);
  newTime.NEWTIMEORDER0001 = { from: own, to: minutesFromNow(180), at: new Date().toISOString() };
  const t = toTicket(pickup(own)).ticket;
  // Only today: a test run late at night would push it past midnight.
  if (new Date(t.dueAt).getDate() === new Date().getDate()) assert.equal(frontHiddenReason(t, Date.now()), null);
});

test("a delivery's time is DoorDash's", () => {
  const own = minutesFromNow(10);
  newTime.NEWTIMEORDER0003 = { from: own, to: minutesFromNow(45), at: new Date().toISOString() };
  const t = toTicket({
    id: "NEWTIMEORDER0003", state: "OPEN", created_at: minutesFromNow(-5), source: { name: "DoorDash" },
    fulfillments: [{ uid: "f1", type: "DELIVERY", state: "PROPOSED",
      delivery_details: { courier_pickup_at: own, courier_provider_name: "DoorDash", note: "Courier Name: Lee" } }],
    line_items: [li(1, "Omelet")],
  }).ticket;
  assert.equal(t.dueAt, own);
  assert.equal(t.timeMoved, false);
});

test("taken by Square: the order's time before the change is still known", () => {
  const was = minutesFromNow(10), to = minutesFromNow(40);
  // Square has the new time now; the board remembers the old one.
  newTime.NEWTIMEORDER0001 = { from: to, to, was, at: new Date().toISOString() };
  const t = toTicket(pickup(to.replace(/\.\d+Z$/, "Z"))).ticket;
  assert.equal(t.timeMoved, true);
  assert.equal(t.dueAt, to);
  assert.equal(t.ownDueAt, was);
});

// ---------------------------------------------------------------- a time changed in Square

const { retimed } = require("../lib/orders");
const { dueSeen, sentNow } = require("../lib/state");

const t = (id, due, kind = "COUNTER") => ({ id, kind, label: id, dueAt: due });

test("a cleared order comes back when its time changes", () => {
  board.reset();
  retimed([t("R1", board.minutesFromNow(10))]);
  board.bumped.R1 = new Date().toISOString();
  board.handedOff.R1 = new Date().toISOString();
  assert.equal(retimed([t("R1", board.minutesFromNow(60))]), true);
  assert.equal(board.bumped.R1, undefined);
  assert.equal(board.handedOff.R1, undefined);
  assert.equal(dueSeen.R1.due !== undefined, true);
});

test("the same time leaves a cleared order cleared", () => {
  board.reset();
  const due = board.minutesFromNow(10);
  retimed([t("R2", due)]);
  board.bumped.R2 = new Date().toISOString();
  retimed([t("R2", due)]);
  assert.ok(board.bumped.R2);
});

test("a delivery's moving courier time never brings it back", () => {
  board.reset();
  retimed([t("R3", board.minutesFromNow(10), "DELIVERY")]);
  board.bumped.R3 = new Date().toISOString();
  retimed([t("R3", board.minutesFromNow(25), "DELIVERY")]);
  assert.ok(board.bumped.R3);
});

test("a canceled order stays canceled", () => {
  board.reset();
  retimed([t("R4", board.minutesFromNow(10))]);
  board.canceled.R4 = new Date().toISOString();
  board.handedOff.R4 = new Date().toISOString();
  retimed([t("R4", board.minutesFromNow(40))]);
  assert.ok(board.handedOff.R4);
});

test("one sent to the kitchen early waits for its new time", () => {
  board.reset();
  retimed([t("R5", board.minutesFromNow(30))]);
  sentNow.R5 = new Date().toISOString();
  retimed([t("R5", board.minutesFromNow(90))]);
  assert.equal(sentNow.R5, undefined);
});
