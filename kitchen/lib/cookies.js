// The cookie tally (Mitch 2026-12-16), with nothing extra to type: how many
// of each kind were baked comes from the count set in Manage -> Desserts that
// day, sold from the day's orders, and left over is the rest. Cookies are
// baked fresh every day, so whatever is left at the end of the day is left
// over (none carries to the next day). It goes in the printed and emailed
// report (lib/report.js): the day's, and by kind and weekday over a stretch.
//
// The kinds are the variations of cfg.cookieItem in Square ("Homemade
// Cookies": Triple Chocolate Chip, Snicker Doodle). A kind ending in "(2)" is
// a bag of that many of the kind before it, so "Snicker Doodle" and
// "Snicker Doodle (2)" are one kind, a bag counting 2.
//
// Baked, for each variation, is the last count saved in Desserts that day
// plus what of it sold before that save: 12 set at 7am is 12; 3 left at
// noon and a second batch, typed as 15, is 15 + the 9 sold before = 24.
//
// Sold also keeps how it sold (singles and bags: 6 sold can be 3 bags of 2)
// and what for, before tax (each order line's own amount, after discounts).
// With cfg.cookieCosts set, profit is that less what every cookie baked cost
// (left over too: it isn't sold the next day) and cfg.cookieBagCost a bag.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK, cfg } = require("./config");
const { localDate } = require("./util");

const FILE = path.join(DATA, MOCK ? "cookies-mock.json" : "cookies.json");
const lower = (s) => String(s || "").trim().toLowerCase();

// { days: { "2026-12-16": { "Snicker Doodle (2)": { count: 6, at: iso } } } }
let store = { days: {} };
try { store = JSON.parse(fs.readFileSync(FILE, "utf8")); store.days ||= {}; } catch {}
function save() {
  try {
    fs.writeFileSync(FILE + ".tmp", JSON.stringify(store, null, 2));
    fs.renameSync(FILE + ".tmp", FILE);
  } catch (err) { console.error(`Cookies: ${err.message}`); }
}

// "Snicker Doodle (2)" -> { kind: "Snicker Doodle", per: 2 }. A variation
// with no name of its own (Square's "Regular") is the item itself.
function kindOf(variation) {
  const name = String(variation || "").replace(/\s+/g, " ").trim();
  if (!name || lower(name) === "regular") return { kind: cfg.cookieItem, per: 1 };
  const m = /^(.*?)\s*\((\d{1,2})\)$/.exec(name);
  return m && m[1] ? { kind: m[1], per: Number(m[2]) || 1 } : { kind: name, per: 1 };
}
const isCookie = (name) => lower(name) === lower(cfg.cookieItem);
const cents = (n) => Math.round(n * 100) / 100;

// From Desserts' Save (lib/desserts.js): the counts just set on an item,
// [{ name: variation name, count }]. Only the cookie item's are kept.
function noteCounts(itemName, counts, now = new Date()) {
  if (!isCookie(itemName) || !counts.length) return;
  const date = localDate(now);
  const day = store.days[date] || (store.days[date] = {});
  for (const c of counts) day[c.name] = { count: c.count, at: now.toISOString() };
  save();
}

// One day: [{ kind, baked, sold, left, packs, money, profit }], baked null
// for a kind with no count set that day (sold still shown). packs: how many
// of each size sold, { 1: singles, 2: bags of 2 }. money: what they sold
// for, null if an order saved before the board kept it had some. profit:
// null without a cost. `records`: the day's history.
function dayTally(date, records) {
  const set = store.days[date] || {};
  const rows = new Map();
  const rowOf = (kind) => {
    const key = lower(kind);
    if (!rows.has(key)) rows.set(key, { kind, baked: null, sold: 0, left: null, packs: {}, money: 0, profit: null });
    return rows.get(key);
  };
  for (const [variation, s] of Object.entries(set)) {
    const { kind, per } = kindOf(variation);
    let before = 0;
    for (const r of records || []) {
      if (Date.parse(r.at) >= Date.parse(s.at)) continue;
      for (const it of r.items || []) if (isCookie(it.name) && lower(it.variation || "regular") === lower(variation)) before += Number(it.qty) || 1;
    }
    const row = rowOf(kind);
    row.baked = (row.baked || 0) + (s.count + before) * per;
  }
  for (const r of records || []) for (const it of r.items || []) {
    if (!isCookie(it.name)) continue;
    const { kind, per } = kindOf(it.variation);
    const row = rowOf(kind), qty = Number(it.qty) || 1;
    row.sold += qty * per;
    row.packs[per] = (row.packs[per] || 0) + qty;
    row.money = row.money == null || it.money == null ? null : row.money + it.money;
  }
  const bag = Number(cfg.cookieBagCost) > 0 ? Number(cfg.cookieBagCost) : 0;
  for (const row of rows.values()) {
    if (row.baked != null) row.left = row.baked - row.sold;
    if (row.money != null) row.money = cents(row.money);
    const c = costOf(row.kind);
    if (c == null || row.money == null) continue;
    const bags = Object.entries(row.packs).reduce((n, [per, q]) => n + (Number(per) > 1 ? q : 0), 0);
    row.profit = cents(row.money - c * Math.max(row.baked ?? 0, row.sold) - bag * bags);
  }
  return [...rows.values()];
}

// What one cookie of a kind costs to make, from config.json, or null.
function costOf(kind) {
  const hit = Object.entries(cfg.cookieCosts || {}).find(([n]) => lower(n) === lower(kind));
  const n = hit ? Number(hit[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

// For the report: the days given (with their history records), each day's
// tally, and totals by kind and by weekday over the days that had a count.
// null when no cookie was counted or sold on any of them.
function forReport(dates, all) {
  const days = dates.map((date) => ({ date, kinds: dayTally(date, (all[date] || {}).orders) })).filter((d) => d.kinds.length);
  if (!days.length) return null;
  const blank = () => ({ days: 0, baked: 0, sold: 0, left: 0, packs: {}, money: 0, profit: 0 });
  const byKind = new Map();
  const byWeekday = new Map();
  let cost = 0, costed = false;
  for (const d of days) {
    const counted = d.kinds.filter((k) => k.baked != null);
    if (!counted.length) continue;
    const wd = new Date(`${d.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" });
    if (!byWeekday.has(wd)) byWeekday.set(wd, { name: wd, ...blank() });
    byWeekday.get(wd).days++;
    for (const k of counted) {
      if (!byKind.has(lower(k.kind))) byKind.set(lower(k.kind), { name: k.kind, ...blank() });
      const t = byKind.get(lower(k.kind));
      t.days++;
      const left = Math.max(0, k.left);
      for (const x of [t, byWeekday.get(wd)]) {
        x.baked += k.baked; x.sold += k.sold; x.left += left;
        for (const [per, q] of Object.entries(k.packs)) x.packs[per] = (x.packs[per] || 0) + q;
        x.money = x.money == null || k.money == null ? null : cents(x.money + k.money);
        x.profit = x.profit == null || k.profit == null ? null : cents(x.profit + k.profit);
      }
      const c = costOf(k.kind);
      if (c != null) { cost += c * left; costed = true; }
    }
  }
  const share = (t) => ({ ...t, leftShare: t.baked ? Math.round((t.left / t.baked) * 100) : null });
  const order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return {
    days,
    kinds: [...byKind.values()].map(share),
    weekdays: [...byWeekday.values()].map(share).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)),
    leftCost: costed ? Math.round(cost * 100) / 100 : null,
  };
}

module.exports = { kindOf, noteCounts, dayTally, forReport, _reset: () => { store = { days: {} }; } };
