// The morning drawer check (Mitch 2026-11-30): on an open day, once the
// morning comes, the board asks Square for cash drawer shifts still open
// from an earlier day (the drawer wasn't ended at close) and emails the
// cafe, the same addresses as the day's report, so it's ended before the
// day's cash goes in. One email a day at most; a day with nothing left
// open sends nothing.
//
// Square's Cash Drawer Shifts API (read only, the token needs
// CASH_DRAWER_READ). The email goes through the cafe's Google Apps Script's
// "report" action, the one the 2:10 report uses, with no attachment, so it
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

// The shifts still open that were opened before `today`, oldest first.
async function openFromBefore(today = localDate()) {
  const begin = new Date(Date.now() - LOOK_BACK_DAYS * 864e5).toISOString();
  const out = [];
  for (const loc of await resolveLocations()) {
    let cursor;
    do {
      const r = await square("GET", `/cash-drawers/shifts?location_id=${encodeURIComponent(loc)}&begin_time=${encodeURIComponent(begin)}&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      for (const s of r.cash_drawer_shifts || []) if (s.state === "OPEN" && s.opened_at && localDate(new Date(s.opened_at)) < today) out.push(s);
      cursor = r.cursor;
    } while (cursor);
  }
  return out.sort((a, b) => Date.parse(a.opened_at) - Date.parse(b.opened_at));
}

function mail(shifts) {
  const lines = shifts.map((s) => `Opened ${when(s.opened_at)}${s.description ? ` (${s.description})` : ""}, still open.`);
  const one = shifts.length === 1;
  const subject = `[Cafe] The drawer wasn't ended: ${one ? `opened ${when(shifts[0].opened_at)}` : `${shifts.length} drawers still open`}`;
  const text = [`Square has ${one ? "a cash drawer" : `${shifts.length} cash drawers`} still open from an earlier day:`, "", ...lines, "",
    "End it in the Square app's cash drawer (count it and End drawer) before today's starts, so each day's cash adds up on its own.", "",
    "Sent by the kitchen board's morning drawer check."].join("\n");
  const html = `<div style="font-family:Lato,'Segoe UI',Arial,sans-serif;font-size:15px;line-height:1.45;color:#22323A;max-width:520px">
<p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#A02F26">The drawer wasn't ended</p>
<p style="margin:0 0 8px">Square has ${one ? "a cash drawer" : `${shifts.length} cash drawers`} still open from an earlier day:</p>
<ul style="margin:0 0 10px;padding-left:20px">${lines.map((l) => `<li>${l.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</li>`).join("")}</ul>
<p style="margin:0 0 10px">End it in the Square app's cash drawer (count it and <b>End drawer</b>) before today's starts, so each day's cash adds up on its own.</p>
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
      console.log(`${now.toLocaleTimeString()}  Drawer check: ${shifts.length} drawer(s) still open from an earlier day; emailed.`);
    } else {
      console.log(`${now.toLocaleTimeString()}  Drawer check: yesterday's drawer was ended.`);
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
  return `${last ? `last checked ${last}: ${c.open ? `${c.open} still open, emailed` : "all ended"}` : "not checked yet"}${saved.lastError ? `; failed: ${saved.lastError}` : ""}.`;
}

module.exports = { start, tick, openFromBefore, mail, line };
