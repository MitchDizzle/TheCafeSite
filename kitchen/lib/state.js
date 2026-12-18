// What the kitchen and the front have pressed (Done, Handed off, Canceled,
// Undo), what Square has been told, and the skip list: kept in state.json
// (gitignored), so it all survives a restart.
//
// The maps below are the same objects for as long as the program runs (they
// are filled in place, never replaced), so every module can hold on to them.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK, cfg } = require("./config");
const { isDemo } = require("./mock");

const STATE_FILE = path.join(DATA, MOCK ? "state-mock.json" : "state.json");

const bumped = {}; // orderId -> ISO time a cook pressed Done (kitchen board)
// orderId -> ISO time of the first Done on a For Here ticket with items to
// go: the plates are out, the to-go part is made later. The ticket stays on
// the board with just the to-go items until a second Done (bumped). Its
// kitchen time stops here, so a bag made later doesn't count against it.
const platesDone = {};
// orderId -> { ms, at }: how long a ticket sat cleared before Undo brought it
// back, and when. Taken off its kitchen time, so a ticket undone and Done
// again counts only its time on the board, not the gap, in the stats.
const offBoard = {};

// Done on the board. A For Here ticket with items to go takes two: the
// first for the plates, the second for the to-go part.
function bump(id, hasToGo) {
  const now = new Date().toISOString();
  if (hasToGo && !bumped[id] && !platesDone[id]) platesDone[id] = now;
  else bumped[id] = now;
}

// Undo on the board, one step back: a cleared ticket back on the screen,
// with the time it spent cleared kept out of the stats (only until its
// plates were out: the stats stop there), or a ticket whose plates were
// out back to the whole order.
// Brought back on the board brings it back on the front page too, if the
// front had handed it off (client 2026-11-10: a wrong Handed off at the
// front, and the kitchen's Undo didn't bring it back). It stays there until
// it's handed off by hand again.
function unbump(id) {
  if (handedOff[id]) {
    delete handedOff[id];
    delete byHand[id];
    delete doneAtFront[id];
    keepOnFront[id] = new Date().toISOString();
    autoOff.delete(id);
  }
  if (!bumped[id]) {
    delete platesDone[id];
    return;
  }
  const now = Date.now();
  if (!platesDone[id]) {
    const gap = Math.max(0, now - Date.parse(bumped[id]));
    offBoard[id] = { ms: ((offBoard[id] && offBoard[id].ms) || 0) + gap, at: new Date(now).toISOString() };
  }
  delete bumped[id];
}

const handedOff = {}; // orderId -> ISO time the front pressed Handed off (/front)
const canceled = {}; // orderId -> ISO time the front took an unpaid order off both screens
// orderId -> ISO time the front sent a DoorDash order waiting for its Dasher
// to the kitchen board anyway (Send to kitchen now; client 2026-11-03: the
// Dasher came for one before DoorDash had named them in Square).
const sentNow = {};
// orderId -> ISO time the front brought it back with Undo after it cleared
// itself (autoHandoffMinutes): it stays until someone hands it off by hand.
const keepOnFront = {};
// orderId -> ISO time the front pinned it (Mitch 2026-11-08: a big order
// that isn't picked up straight away): first in its list on the front page,
// on every device, and never cleared by autoHandoffMinutes. Unpinned by
// hand, or gone with the order.
const pinned = {};
// Square status written by the board (squareStatus): orderId -> ISO time.
// markedReady: Done turned into Ready in Square. byHand: Handed off pressed
// by a person (not the auto-clear), so Square may be told it was picked up.
// markedDone: Square told it was picked up.
const markedReady = {};
const byHand = {};
// orderId -> ISO time: Done pressed for the kitchen from the front, by
// holding Handed off on an order still cooking (client 2026-11-10: the
// kitchen forgot Done). The front's Undo takes the Done back too.
const doneAtFront = {};
const markedDone = {};
const autoOff = new Set(); // ids cleared by autoHandoff, so Undo can say so
const readySince = {}; // orderId -> ms first seen ready, for autoHandoff (not saved)
// orderId -> { at, lines: { lineUid: qty }, added: [{ at, lines }] }: a
// counter order's kitchen items as they were when the board first showed it,
// and each lot added to the order since (a phone order the customer adds to
// at the counter before paying). Each lot is a card of its own: lib/addons.js.
const kitchenLines = {};
// orderId -> { due, at }: the time an order was due when the board last
// looked. A pickup time changed in Square (or the time in a counter order's
// name) brings a cleared order back on both screens: see retimed() in
// lib/orders.js (client 2026-11-06).
const dueSeen = {};
// orderId -> { from, to, at }: a pickup time changed on the front page (Mitch
// 2026-12-17: a customer calls to come later, or earlier). to is the new
// time; from is the order's own time when it was changed (Square's pickup
// time, the time in a counter order's name, or null for none), so a later
// change in Square wins: see toTicket in lib/tickets.js. Square and the
// customer aren't told.
const newTime = {};

const state = {
  // What the kitchen never makes: item names and whole Square categories.
  // Edited live from /front (Manage -> Leave off kitchen tickets) and kept in
  // state.json. config.json's skipItems is only the starting list, used until
  // the first edit.
  skip: { items: [], categories: [] },
  skipEdited: false, // false: still config.json's list, not written to state.json
  // "Reset for the day" (board Settings): nothing cleared before this time
  // can be brought back with Undo, on either screen. Stats are not affected.
  undoFloor: null,
  // Today's stats count from here (also set by Reset for the day), so test
  // orders rung up before opening don't count.
  statsFloor: null,
};

function loadState() {
  try {
    const saved = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    Object.assign(bumped, saved.bumped || {});
    Object.assign(offBoard, saved.offBoard || {});
    Object.assign(platesDone, saved.platesDone || {});
    Object.assign(handedOff, saved.handedOff || {});
    Object.assign(canceled, saved.canceled || {});
    Object.assign(sentNow, saved.sentNow || {});
    Object.assign(keepOnFront, saved.keepOnFront || {});
    Object.assign(pinned, saved.pinned || {});
    Object.assign(markedReady, saved.markedReady || {});
    Object.assign(byHand, saved.byHand || {});
    Object.assign(doneAtFront, saved.doneAtFront || {});
    Object.assign(markedDone, saved.markedDone || {});
    Object.assign(kitchenLines, saved.kitchenLines || {});
    Object.assign(dueSeen, saved.dueSeen || {});
    Object.assign(newTime, saved.newTime || {});
    state.skipEdited = !!saved.skip;
    state.skip = saved.skip || { items: cfg.skipItems, categories: [] };
    state.undoFloor = saved.undoFloor || null;
    state.statsFloor = saved.statsFloor || null;
  } catch {
    state.skip = { items: cfg.skipItems, categories: [] };
    state.undoFloor = null;
    state.statsFloor = null;
  }
}

function saveState() {
  // Three days is plenty; nothing older can reappear on either screen anyway.
  const cutoff = Date.now() - 3 * 864e5;
  for (const map of [bumped, platesDone, handedOff, canceled, sentNow, keepOnFront, pinned, markedReady, byHand, doneAtFront, markedDone]) {
    for (const [id, at] of Object.entries(map)) {
      if (Date.parse(at) < cutoff) delete map[id];
    }
  }
  for (const map of [offBoard, kitchenLines, dueSeen, newTime]) for (const [id, o] of Object.entries(map)) if (Date.parse(o.at) < cutoff) delete map[id];
  // Demo tickets are practice: never written down, gone when the demo ends.
  const real = (map) => Object.fromEntries(Object.entries(map).filter(([id]) => !isDemo(id)));
  fs.writeFileSync(STATE_FILE, JSON.stringify({ bumped: real(bumped), offBoard: real(offBoard), platesDone: real(platesDone), handedOff: real(handedOff), canceled: real(canceled), sentNow: real(sentNow), keepOnFront: real(keepOnFront), pinned: real(pinned), markedReady: real(markedReady), byHand: real(byHand), doneAtFront: real(doneAtFront), markedDone: real(markedDone), kitchenLines: real(kitchenLines), dueSeen: real(dueSeen), newTime: real(newTime), skip: state.skipEdited ? state.skip : undefined, undoFloor: state.undoFloor, statsFloor: state.statsFloor }, null, 2));
}

loadState();

// The skip list in lower case, for matching (isSkipped in tickets.js).
const lowerSet = (list) => new Set(list.map((x) => String(x).trim().toLowerCase()));
const skipSets = { items: new Set(), categories: new Set() };
function setSkip(next) {
  const clean = (list) => [...new Set((Array.isArray(list) ? list : []).map((x) => String(x).trim()).filter(Boolean))];
  state.skip = { items: clean(next.items), categories: clean(next.categories) };
  skipSets.items = lowerSet(state.skip.items);
  skipSets.categories = lowerSet(state.skip.categories);
}
setSkip(state.skip);

const skipSummary = () => [...state.skip.categories.map((c) => `all of ${c}`), ...state.skip.items].join(", ") || "nothing";

module.exports = {
  bumped, platesDone, offBoard, handedOff, canceled, sentNow, keepOnFront, pinned, markedReady, byHand, doneAtFront, markedDone, autoOff, readySince, kitchenLines, dueSeen, newTime,
  state, bump, unbump, saveState, setSkip, skipSets, skipSummary,
};
