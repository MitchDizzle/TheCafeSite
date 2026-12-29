// The morning drawer check (Mitch 2026-11-30): on an open day, once the
// morning comes, the board asks Square for cash drawers still open and
// emails the cafe, the same addresses as the day's report, when one wasn't
// cashed out. The drawer is ended at cash-out (counted between about 1:30
// and 2:30) and the next day's is started right then, so an open drawer
// started after 1:30pm on the last open day is the usual one and fine;
// one started before that (or on an earlier day) means nobody cashed out.
// One email a day at most; nothing wrong, nothing sent.
//
// Square's Cash Drawer Shifts API (read only, the token needs
// CASH_DRAWER_READ). The email goes through the cafe's Google Apps Script's
// "report" action, the one the day's report uses, with no attachment, so it
// needs reservationsKey like that does. Test mode and development copies
// never send it.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK, DEV, cfg } = require("./config");
const { localDate } = require("./util");
const { square, resolveLocations } = require("./square");
const reservations = require("./reservations");

const FILE = path.join(DATA, MOCK ? "drawer-check-mock.json" : "drawer-check.json");
const CHECK_FROM = 5 * 60 + 45; // 5:45am, before opening at 6
const CHECK_UNTIL = 14 * 60; // a PC switched on later still checks, until close
const RETRY_MINUTES = 15;
const LOOK_BACK_DAYS = 7;
const CASH_OUT_FROM = "13:30"; // a drawer started from this time on is the next day's

let saved = { checked: {}, lastError: null, lastTry: 0 };
try { saved = { ...saved, ...JSON.parse(fs.readFileSync(FILE, "utf8")) }; } catch {}
function save() {
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(FILE + ".tmp", JSON.stringify(saved, null, 1));
    fs.renameSync(FILE + ".tmp", FILE);
  } catch (err) {
    console.error(`Drawer check: ${err.message}`);
  }
}

const minutesNow = (d) => d.getHours() * 60 + d.getMinutes();
const openToday = (d) => (cfg.openDays || []).includes(d.getDay());
const when = (iso) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// The open day before `today` (cfg.openDays), as YYYY-MM-DD.
function lastOpenDay(today) {
  const d = new Date(`${today}T12:00:00`);
  for (let i = 0; i < 7; i++) {
    d.setDate(d.getDate() - 1);
    if ((cfg.openDays || []).includes(d.getDay())) return localDate(d);
  }
  return localDate(new Date(Date.parse(`${today}T12:00:00`) - 864e5));
}

// Of the shifts Square gives, the open ones that weren't cashed out: opened
// before 1:30pm on the last open day, or earlier. Oldest first.
function leftOpen(shifts, today = localDate()) {
  const cutoff = new Date(`${lastOpenDay(today)}T${CASH_OUT_FROM}:00`).getTime();
  return shifts.filter((s) => s.state === "OPEN" && s.opened_at && Date.parse(s.opened_at) < cutoff)
    .sort((a, b) => Date.parse(a.opened_at) - Date.parse(b.opened_at));
}

// The last week's drawers, as Square lists them (the closing list,
// lib/day-lists.js, reads them too).
async function recentShifts() {
  const begin = new Date(Date.now() - LOOK_BACK_DAYS * 864e5).toISOString();
  const out = [];
  for (const loc of await resolveLocations()) {
    let cursor;
    do {
      const r = await square("GET", `/cash-drawers/shifts?location_id=${encodeURIComponent(loc)}&begin_time=${encodeURIComponent(begin)}&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      out.push(...(r.cash_drawer_shifts || []));
      cursor = r.cursor;
    } while (cursor);
  }
  return out;
}

// The drawers still open that weren't cashed out, oldest first.
async function openFromBefore(today = localDate()) {
  return leftOpen(await recentShifts(), today);
}

function mail(shifts) {
  const lines = shifts.map((s) => `Opened ${when(s.opened_at)}${s.description ? ` (${s.description})` : ""}, still open.`);
  const one = shifts.length === 1;
  const subject = `[Cafe] The drawer wasn't ended: ${one ? `opened ${when(shifts[0].opened_at)}` : `${shifts.length} drawers still open`}`;
  const text = [`Square has ${one ? "a cash drawer" : `${shifts.length} cash drawers`} still open that ${one ? "wasn't" : "weren't"} cashed out at the end of the day:`, "", ...lines, "",
    "Count it and End drawer in the Square app, then start today's, so each day's cash adds up on its own.", "",
    "Sent by the kitchen board's morning drawer check."].join("\n");
  const html = `<div style="font-family:Lato,'Segoe UI',Arial,sans-serif;font-size:15px;line-height:1.45;color:#22323A;max-width:520px">
<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#A02F26">The drawer wasn't ended</p>
<p style="margin:0 0 8px">Square has ${one ? "a cash drawer" : `${shifts.length} cash drawers`} still open that ${one ? "wasn't" : "weren't"} cashed out at the end of the day:</p>
<ul style="margin:0 0 10px;padding-left:20px">${lines.map((l) => `<li>${l.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</li>`).join("")}</ul>
<p style="margin:0 0 10px">Count it and <b>End drawer</b> in the Square app, then start today's, so each day's cash adds up on its own.</p>
<p style="margin:12px 0 0;font-size:12px;color:#5B6B72">Sent by the kitchen board's morning drawer check.</p></div>`;
  return { subject, text, html };
}

let running = false;
async function tick(now = new Date()) {
  if (running || MOCK || DEV || !reservations.google()) return;
  const today = localDate(now);
  if (saved.checked[today] || !openToday(now)) return;
  const m = minutesNow(now);
  if (m < CHECK_FROM || m >= CHECK_UNTIL) return;
  if (saved.lastError && Date.now() - saved.lastTry < RETRY_MINUTES * 6e4) return;
  running = true;
  saved.lastTry = Date.now();
  try {
    const shifts = await openFromBefore(today);
    if (shifts.length) {
      const { to } = require("./report-mail").settings();
      const m2 = mail(shifts);
      await reservations.callScript({ action: "report", op: `drawer-${today}`, to, subject: m2.subject, html: m2.html, text: m2.text });
      console.log(`${now.toLocaleTimeString()}  Drawer check: ${shifts.length} drawer(s) not cashed out; emailed.`);
    } else {
      console.log(`${now.toLocaleTimeString()}  Drawer check: the last open day was cashed out.`);
    }
    saved.checked[today] = { at: new Date().toISOString(), open: shifts.length };
    for (const d of Object.keys(saved.checked)) if (d < localDate(new Date(Date.now() - 30 * 864e5))) delete saved.checked[d];
    saved.lastError = null;
  } catch (err) {
    saved.lastError = err.message;
    console.error(`Drawer check: ${err.message} (trying again in ${RETRY_MINUTES} min)`);
  } finally {
    save();
    running = false;
  }
}

function start() {
  setTimeout(() => tick(), 90000).unref();
  setInterval(() => tick(), 60000).unref();
}

// For /check: the last check, in words.
function line() {
  if (MOCK) return "test mode: never checked.";
  const last = Object.keys(saved.checked).sort().pop();
  const c = last && saved.checked[last];
  return `${last ? `last checked ${last}: ${c.open ? `${c.open} still open, emailed` : "cashed out"}` : "not checked yet"}${saved.lastError ? `; failed: ${saved.lastError}` : ""}.`;
}

module.exports = { start, tick, recentShifts, openFromBefore, leftOpen, lastOpenDay, mail, line };
