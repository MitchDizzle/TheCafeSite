// Manage -> Open the day and Close the day (Mitch 2026-12-29): the front's
// morning and closing jobs as two lists, done in order, each one able to be
// left and come back to.
//
// Opening: check the desserts against what's really in the case, print the
// day's signs, and on a Friday the next week's specials counter sign if
// Thursday's closing didn't. Closing: orders still open, the tip jar, the
// cookies to 0, the drawer, that counter sign on a Thursday, then the day's
// report emailed and the kitchen PC shut down.
//
// Most steps tick themselves from what's true (the tips are saved, Square
// says the drawer is ended). Only the printed signs are ticks, kept here.
//
// The drawer is ended and counted in Square; its API (Cash Drawer Shifts) is
// read only, so the list looks and says what it found. What it found, the
// cash expected and counted, is kept by day for the day's report
// (lib/report.js). Kept in data\day-lists.json, on this PC and in backupDir.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK, cfg } = require("./config");
const { localDate } = require("./util");

const FILE = path.join(DATA, MOCK ? "day-lists-mock.json" : "day-lists.json");
const KEEP_DAYS = 400;
const plain = (message) => Object.assign(new Error(message), { plain: true });

// ticks: date -> { signs: when }; weekSign: the week's Monday -> when its
// counter sign was printed; drawers: date -> { ended, counted, expected, ... }
let store = { ticks: {}, weekSign: {}, drawers: {} };
try { store = { ...store, ...JSON.parse(fs.readFileSync(FILE, "utf8")) }; } catch {}
function save() {
  const old = localDate(new Date(Date.now() - KEEP_DAYS * 864e5));
  for (const map of Object.values(store)) for (const d of Object.keys(map)) if (d < old) delete map[d];
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(store, null, 1));
  fs.renameSync(FILE + ".tmp", FILE);
}

const shift = (date, n) => localDate(new Date(new Date(`${date}T12:00:00`).getTime() + n * 864e5));
const weekdayOf = (date) => new Date(`${date}T12:00:00`).getDay();
const nextMonday = (date) => shift(date, ((8 - weekdayOf(date)) % 7) || 7);

// ---------------------------------------------------------------- the ticks

function tick(date, id, on = true) {
  if (id !== "signs" && id !== "week-sign" && id !== "desserts") throw plain("That isn't on the list.");
  const map = id === "week-sign" ? store.weekSign : (store.ticks[date] ||= {});
  const key = id === "week-sign" ? nextMonday(date) : id;
  if (on) map[key] = new Date().toISOString();
  else delete map[key];
  save();
}

// Next week's open days with neither a plate nor a soup in Specials, so the
// counter sign isn't printed with holes in it.
function missingNextWeek(date, days = require("./specials/plan").plan.days) {
  const monday = nextMonday(date);
  return [0, 1, 2, 3, 4, 5, 6].map((i) => shift(monday, i))
    .filter((d) => (cfg.openDays || []).includes(weekdayOf(d)))
    .filter((d) => { const p = days[d]; return !p || (!p.closed && !Object.keys(p.items || {}).length); });
}

// The counter sign is on Thursday's closing list, and on both of Friday's
// for as long as it isn't done.
function weekSign(date, list) {
  const at = store.weekSign[nextMonday(date)] || null;
  const day = weekdayOf(date);
  const show = (day === 4 && list === "close") || (day === 5 && (list === "open" || !at));
  return show ? { at, monday: nextMonday(date), missing: missingNextWeek(date) } : null;
}

// ---------------------------------------------------------------- the drawer

const dollars = (m) => (m && m.amount != null ? m.amount / 100 : null);
const round2 = (n) => Math.round(n * 100) / 100;

// What Square's drawers say about a day: the ones ended that day, added up,
// and whether the next one is started. { ended, counted, expected, diff,
// endedAt, nextOpen, openSince }; counted null until its cash is counted.
function drawerOf(shifts, date) {
  const endOf = (s) => s.ended_at || s.closed_at;
  const open = shifts.filter((s) => s.state === "OPEN" && s.opened_at).sort((a, b) => Date.parse(a.opened_at) - Date.parse(b.opened_at));
  const ended = shifts.filter((s) => s.state !== "OPEN" && endOf(s) && localDate(new Date(endOf(s))) === date);
  if (!ended.length) return { ended: false, counted: null, expected: null, diff: null, endedAt: null, nextOpen: false, openSince: open.length ? open[0].opened_at : null };
  const sum = (key) => (ended.every((s) => dollars(s[key]) !== null) ? round2(ended.reduce((a, s) => a + dollars(s[key]), 0)) : null);
  const endedAt = ended.map(endOf).sort((a, b) => Date.parse(a) - Date.parse(b)).pop();
  const counted = sum("closed_cash_money"), expected = sum("expected_cash_money");
  // One opened before this one ended is an old drawer, not tomorrow's.
  const next = open.filter((s) => Date.parse(s.opened_at) >= Date.parse(endedAt) - 6e4);
  const older = open.filter((s) => !next.includes(s));
  return { ended: true, counted, expected, diff: counted !== null && expected !== null ? round2(counted - expected) : null,
    endedAt, nextOpen: next.length > 0, openSince: older.length ? older[0].opened_at : null };
}

// Test mode's drawer: ended just now, 25 cents short, the next one started.
function mockShifts() {
  const ago = (min) => new Date(Date.now() - min * 6e4).toISOString();
  return [{ id: "d1", state: "CLOSED", opened_at: ago(1440), ended_at: ago(1), closed_at: ago(1), expected_cash_money: { amount: 31245 }, closed_cash_money: { amount: 31220 } },
    { id: "d2", state: "OPEN", opened_at: ago(0) }];
}

// Asks Square, and keeps an ended drawer for the day's report.
async function checkDrawer(date = localDate()) {
  const shifts = MOCK ? mockShifts() : await require("./drawer-check").recentShifts();
  const d = drawerOf(shifts, date);
  if (d.ended) { store.drawers[date] = d; save(); }
  return d;
}
const drawerOn = (date) => store.drawers[date] || null;

// ---------------------------------------------------------------- the cookies and the dessert counts

// The desserts as the morning's count wants them: the ones on the POS, each
// kind with Square's number and what the cookies had left over.
async function dessertCounts() {
  const items = await require("./desserts").dessertItems();
  return items.filter((it) => !it.missing && it.pos !== false).map((it) => ({
    id: it.id, name: it.name, cookie: it.name.trim().toLowerCase() === String(cfg.cookieItem || "").trim().toLowerCase(),
    kinds: it.kinds.map((k) => ({ id: k.id, name: k.name === "Regular" ? it.name : k.name, count: k.count, lastLeft: k.lastLeft || 0 })),
  }));
}

// The cookies with some still counted: what DoorDash could sell overnight.
// On the POS or not: an online order doesn't care.
async function cookiesLeft() {
  const items = await require("./desserts").dessertItems();
  const it = items.find((x) => !x.missing && x.name.trim().toLowerCase() === String(cfg.cookieItem || "").trim().toLowerCase());
  return { item: it ? it.id : null, kinds: it ? it.kinds.filter((k) => k.count > 0).map((k) => ({ id: k.id, name: k.name, count: k.count })) : [] };
}
async function zeroCookies() {
  const left = await cookiesLeft();
  if (left.kinds.length) await require("./desserts").saveDesserts({ kinds: [{ item: left.item, counts: left.kinds.map((k) => ({ id: k.id, count: "0" })) }] });
  return cookiesLeft();
}

// ---------------------------------------------------------------- the lists

// Orders not finished: on the kitchen board or still on the front page.
function openOrders() {
  const { snapshot, frontSnapshot } = require("./orders");
  const front = frontSnapshot();
  const seen = new Map();
  for (const o of front.orders) seen.set(o.id, { id: o.id, name: o.label, state: o.unpaid ? "not paid" : o.readyAt ? "ready, not handed off" : "still cooking" });
  const board = snapshot();
  for (const t of [...board.tickets, ...board.waiting]) if (!seen.has(t.id)) seen.set(t.id, { id: t.id, name: t.label, state: "on the kitchen board" });
  return { orders: [...seen.values()], taxFree: (front.taxFree || []).length };
}

function view(list, date = localDate()) {
  const ticks = store.ticks[date] || {};
  if (list === "open") return { date, desserts: ticks.desserts || null, signs: ticks.signs || null, weekSign: weekSign(date, "open") };
  const mail = require("./report-mail");
  return { date, ...openOrders(), tips: require("./cash-tips").cashTipsOn(date), drawer: drawerOn(date), weekSign: weekSign(date, "close"), report: mail.today(date) };
}

// Why the kitchen PC can't be shut down from the closing list yet, or null.
// `anyway` gets past a report that won't go, never past an open order.
function notYet(v, anyway) {
  if (v.orders.length) return `${v.orders.length === 1 ? "An order is" : `${v.orders.length} orders are`} still open: ${v.orders.map((o) => o.name).slice(0, 5).join(", ")}. Finish them first.`;
  if (!v.report.sentAt && v.report.canSend && !anyway) return "The day's report hasn't gone yet.";
  return null;
}

module.exports = { tick, view, weekSign, missingNextWeek, drawerOf, checkDrawer, drawerOn, dessertCounts, cookiesLeft, zeroCookies, notYet, nextMonday,
  _set: (s) => { store = { ticks: {}, weekSign: {}, drawers: {}, ...s }; } };
