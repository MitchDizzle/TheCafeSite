// Polling Square and what each screen is sent: the kitchen board's tickets
// (snapshot) and the front page's orders (frontSnapshot), Undo's lists, the
// ready orders that clear themselves, the demo, and Reset for the day.
const { pageVersions } = require("./pages");
const { MOCK, MUTE, cfg } = require("./config");
const { fetchOrders, clock } = require("./square");
const { live } = require("./live");
const { bumped, platesDone, offBoard, handedOff, canceled, sentNow, keepOnFront, pinned, autoOff, readySince, byHand, dueSeen, kitchenLines, state, saveState } = require("./state");
const { splitAdded, seenLate } = require("./addons");
const { toTicket, markSameTable, keepTablesTogether, hiddenReason, waitUntil, frontHiddenReason, readyAt } = require("./tickets");
const { withMockStates } = require("./square-status");
const { statsToday, recordHistory, historyDays } = require("./stats");
const { toDoToday } = require("./tax-exempt");
const { DEMO_MINUTES, isDemo, mockOrders, demoOrders } = require("./mock");
const { screenView } = require("./reservations");
const { weatherNow } = require("./weather");

// Everything cleared that could come back, newest first: what Undo offers.
// Kept on the server, so Undo still works after the page or PC restarts.
// `main` is the first thing on the order, so a list of them can be told
// apart ("#4F2A · Cheeseburger"). Nothing from before a Reset for the day.
function undoList(map, plates) {
  const byId = new Map(live.all.map((t) => [t.id, t]));
  const floor = state.undoFloor ? Date.parse(state.undoFloor) : 0;
  return Object.keys(map)
    .filter((id) => byId.has(id) && Date.parse(map[id]) > floor)
    .sort((a, b) => Date.parse(map[b]) - Date.parse(map[a]))
    .slice(0, 12)
    .map((id) => {
      const t = byId.get(id);
      const first = t.items[0] || t.front[0];
      const name = t.addOn ? `${t.label} (added)` : t.label;
      return { id, label: plates && !bumped[id] ? `${name} plates` : name, main: first ? first.name : "", at: map[id] };
    });
}

// What Done cleared on the board: whole tickets, and the plates of a
// ticket whose to-go part is still on it.
const boardCleared = () => undoList({ ...platesDone, ...bumped }, true);

// The most recently bumped ticket that could come back: what Undo restores.
function lastCleared() {
  return boardCleared()[0] || null;
}

// The most recent hand-off that could come back: what Undo on /front restores.
function lastHandedOff() {
  return undoList(handedOff)[0] || null;
}

let pollTimer = null;
let nextPollAt = null; // when the next scheduled Square check runs, for the board's countdown ring
let polling = null; // the in-flight poll, so "check now" never runs two at once
const logged = new Set(); // order ids already announced in the console
let lookedOnce = false; // a check of Square has worked since the board started

// Someone has the front page or the phone page open: they ask the kitchen
// PC for orders every few seconds, so after hours that's someone working
// (an order rung after 2pm, testing), and Square is checked at full speed
// until they've been gone WATCH_MS (client 2026-10-27: the front page took
// up to 5 minutes to show a change). The board's own screen doesn't count:
// it's on all the time.
const WATCH_MS = 2 * 6e4;
let watchedAt = 0;
function watched() {
  const wasIdle = Date.now() - watchedAt > WATCH_MS;
  watchedAt = Date.now();
  // Back from the quiet pace now, not when the 5-minute wait runs out.
  if (wasIdle && pollEvery > cfg.pollSeconds) poll();
}

// Seconds to the next check: pollSeconds in the kitchen's hours (or while
// someone has the front page open), and quietPollSeconds otherwise, but
// never past the moment the hours start.
function pollDelay(now = new Date()) {
  const [from, to] = cfg.kitchenHours;
  const open = (d) => cfg.openDays.includes(d.getDay()) && d.getHours() >= from && d.getHours() < to;
  if (open(now) || live.demo || Date.now() - watchedAt < WATCH_MS) return cfg.pollSeconds; // a demo moves as fast as real orders
  const next = new Date(now);
  next.setHours(from, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  while (!cfg.openDays.includes(next.getDay()) && next - now < 8 * 864e5) next.setDate(next.getDate() + 1);
  return Math.max(cfg.pollSeconds, Math.min(cfg.quietPollSeconds, Math.ceil((next - now) / 1000)));
}
let pollEvery = cfg.pollSeconds; // the wait before the check now scheduled

function poll() {
  if (polling) return polling;
  clearTimeout(pollTimer);
  polling = pollOnce().finally(() => {
    polling = null;
    const every = pollDelay();
    if (every !== pollEvery) console.log(`${new Date().toLocaleTimeString()}  checking Square every ${every >= 60 ? `${Math.round(every / 60)} min` : `${every} s`}`);
    pollEvery = every;
    pollTimer = setTimeout(poll, every * 1000);
    nextPollAt = new Date(Date.now() + every * 1000).toISOString();
  });
  return polling;
}

async function pollOnce() {
  try {
    const real = MOCK ? withMockStates(mockOrders()) : await fetchOrders();
    live.todaysOrders = real; // the stats never see demo orders
    if (live.demo && Date.now() > Date.parse(live.demo.until)) endDemo();
    const orders = live.demo ? [...real, ...demoOrders(Date.parse(live.demo.startedAt))] : real;
    live.rawOrders = new Map(real.map((o) => [o.id, o]));
    const seen = new Set();
    live.all = [];
    live.rejected = [];
    let linesChanged = false;
    for (const o of orders) {
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      const { ticket, reason } = toTicket(o);
      if (ticket) {
        if (isDemo(o.id)) ticket.demo = true;
        // Items added after the kitchen had it come up as cards of their own.
        const split = splitAdded(o, ticket, Date.now(), { startup: !lookedOnce });
        if (split.changed) linesChanged = true;
        for (const t of split.tickets) {
          if (t.addOn && !logged.has(t.id)) {
            logged.add(t.id);
            console.log(`${new Date().toLocaleTimeString()}  order ...${o.id.slice(-4)} (${t.label}): items added, on the board as a card of their own`);
          }
          live.all.push(t);
        }
      } else live.rejected.push({ order: o, reason });
      if (!logged.has(o.id) && !isDemo(o.id)) {
        logged.add(o.id);
        const why = ticket ? hiddenReason(ticket, Date.now()) : reason;
        // Square slow to hand it over (this PC's clock taken off): worth
        // knowing if it keeps happening.
        const lag = seenLate(o, kitchenLines[o.id]);
        const late = lag ? Math.round((lag - clock.offsetMs) / 1000) : 0;
        console.log(
          `${new Date().toLocaleTimeString()}  order ...${o.id.slice(-4)}: ` +
            (why ? `not shown (${why})` : "on the board") +
            (late >= 30 ? `, ${late} s after it was rung up (timed from now)` : "")
        );
      }
    }
    if (retimed(live.all) || linesChanged) saveState();
    markSameTable(live.all);
    live.lastOkAt = new Date().toISOString();
    lookedOnce = true;
    if (live.lastError) console.log("Square connection restored");
    live.lastError = null;
    autoHandoff();
    recordHistory();
    // Manage -> Counts: what sold comes off the shared counts (real orders only).
    require("./counts").fromOrders(real);
  } catch (err) {
    if (err.message !== live.lastError) console.error(new Date().toLocaleTimeString(), err.message);
    live.lastError = err.message; // keep showing the last good tickets
  }
}

// An order whose time was changed in Square (its pickup time, or the time
// in a counter order's name) after the kitchen or the front had cleared it
// comes back, as new work for the new time (client 2026-11-06): Done and
// Handed off are taken off it, on both screens, so it goes on the board
// again when the new time comes round, or now if that's already close. One
// still showing just moves to its new time, which every check does anyway.
// Not deliveries: DoorDash moves its courier's time by itself, and that
// would bring back food already handed to the Dasher. Not a canceled one.
// A Ready or picked-up already told to Square stays told. Returns true when
// anything was written down.
function retimed(tickets) {
  let changed = false;
  for (const t of tickets) {
    if (t.demo || t.kind === "DELIVERY" || !t.dueAt) continue;
    const seen = dueSeen[t.id];
    if (!seen || seen.due !== t.dueAt) {
      dueSeen[t.id] = { due: t.dueAt, at: new Date().toISOString() };
      changed = true;
    }
    if (!seen || seen.due === t.dueAt || Math.abs(Date.parse(t.dueAt) - Date.parse(seen.due)) < 6e4) continue;
    if (canceled[t.id]) continue;
    const was = [bumped[t.id] && "Done", platesDone[t.id] && !bumped[t.id] && "plates done", handedOff[t.id] && "handed off"].filter(Boolean);
    const at = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (was.length) {
      for (const map of [bumped, platesDone, handedOff, byHand, keepOnFront, sentNow, offBoard]) delete map[t.id];
      autoOff.delete(t.id);
      delete readySince[t.id];
    } else if (sentNow[t.id]) delete sentNow[t.id]; // it waits for its new time
    console.log(`${new Date().toLocaleTimeString()}  order ...${t.id.slice(-4)} (${t.label}): time changed in Square, ${at(seen.due)} -> ${at(t.dueAt)}${was.length ? `; was ${was.join(" and ")}, back on the board for the new time` : ""}`);
  }
  return changed;
}

function snapshot() {
  const now = Date.now();
  const tickets = keepTablesTogether(live.all
    .filter((t) => !hiddenReason(t, now))
    .map((t) => ({ ...t, platesDone: platesDone[t.id] || null, pinned: pinned[t.id] || null }))
    .sort((a, b) => Date.parse(a.dueAt || a.createdAt) - Date.parse(b.dueAt || b.createdAt)));
  // The WAIT UNTIL row: what comes on the board next, soonest first.
  const waiting = live.all
    .map((t) => ({ ...t, waitUntil: waitUntil(t, now) }))
    .filter((t) => t.waitUntil)
    .sort((a, b) => Date.parse(a.waitUntil) - Date.parse(b.waitUntil));
  return { tickets, waiting, lastOkAt: live.lastOkAt, error: live.lastError, mock: MOCK, sound: cfg.sound && !MUTE, lastCleared: lastCleared(),
    clearedList: boardCleared(), stats: statsToday(), demo: live.demo, pollSeconds: pollEvery, nextPollAt, checking: !!polling, weather: weatherNow(),
    autoOff: require("./auto-off").view(), pageVersion: pageVersions.board, updateQueued: require("./system").updateQueued() };
}

// A ready order nobody pressed Handed off for clears itself off the front
// page after cfg.autoHandoffMinutes, as if they had: one person watches the
// front, and a list of finished orders hides the ones that aren't. Never an
// unpaid order (money is still owed), never an online order the front hasn't
// marked ready in Square (that's what texts the customer), and never one
// brought back with Undo or pinned. Timed from when it turned ready: the
// kitchen's Done, or for anything else the first poll that saw it ready.
function autoHandoff() {
  if (!cfg.autoHandoffMinutes) return;
  const now = Date.now();
  const cleared = [];
  for (const t of live.all) {
    const ready = readyAt(t);
    if (!ready) { delete readySince[t.id]; continue; }
    if (!readySince[t.id]) readySince[t.id] = bumped[t.id] ? Date.parse(bumped[t.id]) : now;
    if (handedOff[t.id] || canceled[t.id] || keepOnFront[t.id] || pinned[t.id]) continue;
    // Online orders wait for a person while the board tells Square: their
    // Handed off is what marks them picked up there.
    if (t.unpaid || (t.kind !== "COUNTER" && (cfg.squareStatus || !t.squareReady))) continue;
    if (now - readySince[t.id] < cfg.autoHandoffMinutes * 6e4) continue;
    handedOff[t.id] = new Date(now).toISOString();
    autoOff.add(t.id);
    cleared.push(t.label);
  }
  if (cleared.length) {
    saveState();
    console.log(`${new Date().toLocaleTimeString()}  front page: ready ${cfg.autoHandoffMinutes}+ min, cleared by itself: ${cleared.join(", ")}`);
  }
}

// A pickup the front moved further ahead than the WAIT UNTIL row looks:
// when it goes on the kitchen board, for the front's "Not on the kitchen
// board yet" band.
function laterToday(t, now) {
  return t.timeMoved && !readyAt(t) && hiddenReason(t, now) && Date.parse(t.boardAt) > now ? t.boardAt : null;
}

// After a change made here (a pickup time changed on the front page): a
// fresh look at Square, after any look already under way, which may have
// started before the change.
async function repoll() {
  if (polling) await polling.catch(() => {});
  return poll();
}

// /front: ready orders first, oldest-ready at the top (the one waiting
// longest on the counter), then what's still cooking in board order. A
// pinned order goes first in its own list, the earliest pinned first.
function frontSnapshot() {
  const now = Date.now();
  const orders = live.all
    .filter((t) => !frontHiddenReason(t, now))
    // holdUntil is cleared at once for one sent to the kitchen, not at the next poll of Square.
    // waitUntil: not on the kitchen board yet (a pickup in the WAIT UNTIL row), for Send to kitchen now.
    .map((t) => ({ ...t, holdUntil: sentNow[t.id] ? null : t.holdUntil, waitUntil: sentNow[t.id] ? null : waitUntil(t, now) || laterToday(t, now), readyAt: readyAt(t), platesDone: platesDone[t.id] || null, autoSquare: !!cfg.squareStatus && !t.demo, pinned: pinned[t.id] || null }))
    .sort((a, b) => {
      if (!!a.readyAt !== !!b.readyAt) return a.readyAt ? -1 : 1;
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      if (a.pinned) return Date.parse(a.pinned) - Date.parse(b.pinned);
      if (a.readyAt) return Date.parse(a.readyAt) - Date.parse(b.readyAt);
      return Date.parse(a.dueAt || a.createdAt) - Date.parse(b.dueAt || b.createdAt);
    });
  return { orders, lastOkAt: live.lastOkAt, error: live.lastError, mock: MOCK, lastHandedOff: lastHandedOff(),
    handedOffList: undoList(handedOff).map((h) => ({ ...h, auto: autoOff.has(h.id) })), stats: statsToday(), demo: live.demo,
    updatePin: !!cfg.updatePin, pollSeconds: pollEvery, autoHandoffMinutes: cfg.autoHandoffMinutes,
    reservations: screenView(), pageVersion: pageVersions.front, updateQueued: require("./system").updateQueued(),
    // Today's tax-free counter sales still without an exemption number: the
    // times and amounts only, for the reminder line (Manage -> Tax exempt).
    taxFree: toDoToday(historyDays()),
    // Manage -> Counts, one line each that's on ("Biscuits & Gravy: 6 halves left (3 Full)").
    counts: (() => { const c = require("./counts"); return c.countsView().map(c.countLine).filter(Boolean); })() };
}

// ---------------------------------------------------------------- demo

function startDemo() {
  const now = Date.now();
  live.demo = { startedAt: new Date(now).toISOString(), until: new Date(now + DEMO_MINUTES * 6e4).toISOString() };
  console.log(`Demo started (${new Date().toLocaleTimeString()}): practice orders for ${DEMO_MINUTES} min.`);
}

function endDemo() {
  live.demo = null;
  for (const map of [bumped, platesDone, offBoard, handedOff, canceled, sentNow, pinned]) for (const id of Object.keys(map)) if (isDemo(id)) delete map[id];
  console.log(`Demo ended (${new Date().toLocaleTimeString()}).`);
}

// Reset for the day: the Undo lists empty and today's stats start from
// now. With clearBoard, every order on the board and the front page is
// cleared too, for the morning after testing. Cleared at the same instant
// as the floor, so none of them can be brought back with Undo either.
function resetDay(clearBoard, from) {
  const now = new Date().toISOString();
  state.undoFloor = now;
  state.statsFloor = now;
  if (clearBoard) {
    for (const t of live.all) {
      if (!bumped[t.id]) bumped[t.id] = now;
      if (!handedOff[t.id]) handedOff[t.id] = now;
    }
  }
  saveState();
  console.log(`Reset for the day from ${from} (${new Date().toLocaleTimeString()})${clearBoard ? ", board cleared" : ""}.`);
}

module.exports = { poll, repoll, pollDelay, watched, retimed, snapshot, frontSnapshot, lastCleared, lastHandedOff, startDemo, endDemo, resetDay };
