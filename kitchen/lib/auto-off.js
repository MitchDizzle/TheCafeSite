// Auto off (client 2026-11-06): the kitchen PC shuts itself down at
// autoOffTime (9pm Central) so it isn't left on all night. It's ON every time
// the PC starts; turning it off in the board menu ("Turn off at 9pm") keeps
// the PC on for the rest of that start, through the board program restarting
// for an update, until the PC itself is restarted or turned off.
//
// At the time, the board shows a countdown of AUTO_OFF_WARN_SECONDS with a
// big "Keep it on" (which turns auto off off), then the PC shuts down the
// same way as Shut down on the power menu. Only from the time until
// AUTO_OFF_WINDOW_MINUTES after it, and once a day: a PC switched on at 10pm
// to work on something is left alone. Test mode and development copies never
// power off (system.js says what it would have done).
//
// Closed days (Mitch 2026-12-03): the PC wakes itself every morning (its
// BIOS can only wake it daily, not by weekday), so on a day the cafe is
// closed (not in openDays, or Closed this day in Specials) it shuts down at
// closedDayOffTime (9am) unless someone has used it that day: pressed
// anything on the board, or had the front page or Today open. Same
// countdown and Keep it on, same window, once a day, and only on a PC that
// was already on before the time, so one switched on at 9:10 is left alone.
// "" for closedDayOffTime never.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DATA, MOCK, cfg } = require("./config");
const { power } = require("./system");

const FILE = path.join(DATA, MOCK ? "auto-off-mock.json" : "auto-off.json");
const AUTO_OFF_WARN_SECONDS = 60;
const AUTO_OFF_WINDOW_MINUTES = 30;
const ZONE = cfg.timeZone || "America/Chicago"; // config.json timeZone

// When Windows last started, to the minute: the setting lasts one start.
const bootedAt = () => Math.round((Date.now() - os.uptime() * 1000) / 6e4) * 6e4;

let on = true;
let firedOn = null; // the date (Central) it last went off, or was kept on
let pending = null; // ms when the countdown ends
let closedFiredOn = null; // the date (Central) the closed-day off last went off
let usedOn = null; // the date (Central) someone last used the board or the front
let pendingClosed = false; // the countdown on screen is the closed-day one
let bootOverride = null; // tests: when the PC started

function load() {
  try {
    const s = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (Math.abs(s.bootedAt - bootedAt()) <= 2 * 6e4) {
      on = s.on !== false;
      firedOn = s.firedOn || null;
      closedFiredOn = s.closedFiredOn || null;
      usedOn = s.usedOn || null;
    }
  } catch {}
}
function save() {
  try { fs.writeFileSync(FILE, JSON.stringify({ bootedAt: bootedAt(), on, firedOn, closedFiredOn, usedOn })); } catch {}
}

// Central date and minutes after midnight, whatever the PC's clock zone.
function central(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const minutesOf = (v) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const offMinutes = () => minutesOf(cfg.autoOffTime);
const closedMinutes = () => minutesOf(cfg.closedDayOffTime);
// "9pm", "9:30pm"
function timeWords(t = offMinutes()) {
  if (t === null) return "";
  const h = Math.floor(t / 60), m = t % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

// A day the cafe is closed: not one of openDays, or marked Closed this day
// in Specials (Thanksgiving).
function closedDay(date) {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (!(cfg.openDays || []).includes(weekday)) return true;
  try {
    const day = require("./specials/plan").plan.days[date];
    return !!(day && day.closed);
  } catch { return false; }
}

// Someone pressed something on the board, or has the front page or Today
// open: the closed-day off leaves today alone.
function used(now = new Date()) {
  const d = central(now).date;
  if (usedOn === d) return;
  usedOn = d;
  if (pending && pendingClosed) pending = null;
  save();
}

function tick(now = new Date()) {
  const at = offMinutes(), closedAt = closedMinutes();
  if (at === null && closedAt === null) return;
  const c = central(now);
  if (pending) {
    if (!on) { pending = null; return; }
    if (now.getTime() >= pending) {
      const words = pendingClosed ? `closed-day off at ${timeWords(closedAt)}` : `auto off at ${timeWords()}`;
      pending = null;
      if (pendingClosed) closedFiredOn = c.date; else firedOn = c.date;
      save();
      const r = power("shutdown", words);
      if (!r.ok) console.log(`Auto off: ${r.message}`);
    }
    return;
  }
  if (!on) return;
  const inWindow = (t) => t !== null && c.minutes >= t && c.minutes < t + AUTO_OFF_WINDOW_MINUTES;
  if (firedOn !== c.date && inWindow(at)) {
    pending = now.getTime() + AUTO_OFF_WARN_SECONDS * 1000;
    pendingClosed = false;
    console.log(`${now.toLocaleTimeString()}  Auto off: shutting down in ${AUTO_OFF_WARN_SECONDS} s unless someone presses Keep it on.`);
    return;
  }
  // Closed-day off: only on a PC that was on before the time (the BIOS
  // woke it), so someone who has just switched it on isn't shut out.
  const booted = bootOverride !== null ? bootOverride : bootedAt();
  const startMinutes = central(new Date(booted));
  const onBefore = startMinutes.date < c.date || (startMinutes.date === c.date && startMinutes.minutes < closedAt);
  if (closedFiredOn !== c.date && usedOn !== c.date && inWindow(closedAt) && onBefore && closedDay(c.date)) {
    pending = now.getTime() + AUTO_OFF_WARN_SECONDS * 1000;
    pendingClosed = true;
    console.log(`${now.toLocaleTimeString()}  Closed today and nobody's used the board: shutting down in ${AUTO_OFF_WARN_SECONDS} s unless someone presses Keep it on.`);
  }
}

// The board menu's switch, and the countdown's Keep it on (on = false).
function setOn(value) {
  on = !!value;
  if (!on) pending = null;
  save();
  console.log(`${new Date().toLocaleTimeString()}  Auto off at ${timeWords()} turned ${on ? "on" : "off"} (until the PC restarts).`);
  return view();
}

// What the board shows: the switch, and the countdown when there is one.
// time is the 9pm one (the menu's switch); closedDay marks the countdown as
// the closed-day one, at closedTime.
function view() {
  if (offMinutes() === null && closedMinutes() === null) return null;
  return { on, time: timeWords(), closedTime: timeWords(closedMinutes()),
    endsAt: pending ? new Date(pending).toISOString() : null, closedDay: !!(pending && pendingClosed) };
}

load();
const start = () => setInterval(() => tick(), 5000).unref();

module.exports = { start, tick, setOn, used, view, central, closedDay,
  _reset: ({ booted = null } = {}) => { on = true; firedOn = null; pending = null; closedFiredOn = null; usedOn = null; pendingClosed = false; bootOverride = booted; } };
