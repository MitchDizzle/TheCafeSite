// Manage -> Cash tips: the tip jar's count for a day, typed in on the front
// page (Mitch 2026-11-30). Square only knows the tips put on a card, so
// until now the reports' "tips" were card tips alone. The drawer is counted
// between about 1:30 and 2:30; whatever has been saved when the day's report
// goes (Close the day sends it, or 3pm) is in it, and a day saved later shows in any report made
// after (a week's, Print a report, Reports).
//
// The total for the day only, never who it was split with. Kept in
// data\cash-tips.json on the kitchen PC with the day's numbers, and backed
// up with them; nothing here goes to Square or the website. A day with
// nothing saved is "not entered", never $0.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK } = require("./config");
const { localDate } = require("./util");

const FILE = path.join(DATA, MOCK ? "cash-tips-mock.json" : "cash-tips.json");

// days: date -> { amount, savedAt }
let store = { days: {} };
try {
  store = { days: {}, ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
} catch {}
function save() {
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(store, null, 1));
  fs.renameSync(FILE + ".tmp", FILE);
}

const round2 = (n) => Math.round(n * 100) / 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// A day's amount, or null when nothing was saved for it.
function cashTipsOn(date) {
  const d = store.days[date];
  return d ? d.amount : null;
}

// The days in `dates` with an amount, and their total: { amount, days }
// (amount null when none of them has one).
function cashTipsFor(dates) {
  const had = dates.filter((d) => store.days[d]);
  return { amount: had.length ? round2(had.reduce((a, d) => a + store.days[d].amount, 0)) : null, days: had.length };
}

// The last `n` days up to today with an amount, newest first, for the screen.
function recent(n = 14) {
  return Object.keys(store.days).sort().reverse().slice(0, n).map((date) => ({ date, ...store.days[date] }));
}

// Save a day's count. An empty amount takes the day off again ("not entered").
function setCashTips(date, amount) {
  if (!DAY.test(date || "")) return { ok: false, message: "Pick the day." };
  if (date > localDate()) return { ok: false, message: "That day hasn't happened yet." };
  const text = String(amount == null ? "" : amount).replace(/[$,\s]/g, "");
  if (text === "") {
    delete store.days[date];
    save();
    return { ok: true, amount: null };
  }
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 5000) return { ok: false, message: "Type the amount in dollars, like 23.50." };
  store.days[date] = { amount: round2(n), savedAt: new Date().toISOString() };
  save();
  return { ok: true, amount: round2(n) };
}

module.exports = { cashTipsOn, cashTipsFor, recent, setCashTips };
