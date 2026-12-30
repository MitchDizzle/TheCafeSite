// The cookie tally (Mitch 2026-12-16), with nothing extra to type: how many
// of each kind were baked comes from the count set in Manage -> Desserts that
// day, sold from the day's orders, and left over is the rest, which can go
// back in the case the next morning (carried, below). It goes in the printed and emailed
// report (lib/report.js): the day's, and by kind and weekday over a stretch.
//
// The kinds are the variations of cfg.cookieItem in Square ("Homemade
// Cookies": Triple Chocolate Chip, Snicker Doodle) and of each item in
// cfg.moreCookieItems ("Specialty Cookies", at its own price). A kind ending in "(2)" is
// a bag of that many of the kind before it, so "Snicker Doodle" and
// "Snicker Doodle (2)" are one kind, a bag counting 2.
//
// Baked, for each variation, is what each count saved in Desserts that day
// added to the case: 12 set at 7am is 12; 3 left at noon and a second batch,
// typed as 15, adds 12, so 24. A count lower than what should be in the case
// adds nothing: setting them to 0 at the end of the day, so DoorDash can't
// sell cookies that aren't there overnight, leaves baked and left over as
// they were (Mitch 2026-12-18).
//
// Left over can be sold the next day (Mitch 2026-12-18: sometimes there are
// some): the next morning's first count is taken to hold them first, so
// "15" with 3 left yesterday is 3 from yesterday and 12 baked. The day before
// is the last day with a count, up to 3 days back (Friday's for a Monday).
// Desserts shows each kind's left over beside its count, for the morning.
//
// Sold also keeps how it sold (singles and bags: 6 sold can be 3 bags of 2)
// and what for in Square, before tax (each order line's own amount, after
// discounts).
const fs = require("fs");
const path = require("path");
const { DATA, MOCK, cfg } = require("./config");
const { localDate } = require("./util");

const FILE = path.join(DATA, MOCK ? "cookies-mock.json" : "cookies.json");
const lower = (s) => String(s || "").trim().toLowerCase();

// { days: { "2026-12-16": { "Snicker Doodle (2)": { count: 6, at: iso,
//   saves: [{ count, at }] } } } }: count and at are the last save; saves
// every one that day (a day saved before 2026-12-18 has only the last).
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
const isCookie = (name) => !!lower(name) && [cfg.cookieItem, ...(cfg.moreCookieItems || [])].some((x) => lower(x) === lower(name));
// A variation's name in the tally: an item's only kind, "Regular", goes by the
// item's name, so two cookie items' Regulars aren't one kind.
const variationOf = (item, variation) => (!lower(variation) || lower(variation) === "regular" ? String(item).trim() : variation);
const cents = (n) => Math.round(n * 100) / 100;

// From Desserts' Save (modules/desserts/desserts.js): the counts just set on an item,
// [{ name: variation name, count }]. Only the cookie items' are kept.
function noteCounts(itemName, counts, now = new Date()) {
  if (!isCookie(itemName) || !counts.length) return;
  const date = localDate(now);
  const day = store.days[date] || (store.days[date] = {});
  for (const c of counts) {
    const name = variationOf(itemName, c.name);
    const was = day[name];
    const saves = was ? savesOf(was) : [];
    saves.push({ count: c.count, at: now.toISOString() });
    day[name] = { count: c.count, at: now.toISOString(), saves };
  }
  save();
}
const savesOf = (s) => (s.saves && s.saves.length ? s.saves : [{ count: s.count, at: s.at }]);

// How many of one variation sold in the records, from..to (ms; to excluded).
function soldOf(records, variation, from = -Infinity, to = Infinity) {
  let n = 0;
  for (const r of records || []) {
    const t = Date.parse(r.at);
    if (t < from || t >= to) continue;
    for (const it of r.items || []) if (isCookie(it.name) && lower(variationOf(it.name, it.variation)) === lower(variation)) n += Number(it.qty) || 1;
  }
  return n;
}

// One variation on one day, in its own units (bags for a bag): added, what
// the counts put in the case; opened, what the first one did; left, added
// less sold (less than 0 when more sold than was counted).
function variationDay(variation, s, records) {
  const saves = savesOf(s).slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  let added = 0, have = 0, last = -Infinity, opened = null;
  for (const sv of saves) {
    const t = Date.parse(sv.at);
    have -= soldOf(records, variation, last, t);
    const put = Math.max(0, sv.count - have);
    if (opened == null) opened = put;
    added += put;
    have = sv.count;
    last = t;
  }
  return { added, opened: opened || 0, left: added - soldOf(records, variation) };
}

// What was left over of each variation (its own units, more than 0) on the
// last day before `date` with a count, up to 3 days back. `all`: the history.
function leftBefore(date, all) {
  for (let back = 1; back <= 3; back++) {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() - back);
    const day = localDate(d);
    const set = store.days[day];
    if (!set) continue;
    const out = {};
    for (const [variation, s] of Object.entries(set)) {
      const { left } = variationDay(variation, s, ((all || {})[day] || {}).orders);
      if (left > 0) out[lower(variation)] = left;
    }
    return { date: day, left: out };
  }
  return { date: null, left: {} };
}

// One day: [{ kind, carried, baked, sold, left, packs, money }], baked null
// for a kind with no count set that day (sold still shown); carried, how
// many of the day before's left over went back in the case (`prev`, from
// leftBefore). packs: how many
// of each size sold, { 1: singles, 2: bags of 2 }. money: what they sold
// for, null if an order saved before the board kept it had some.
// `records`: the day's history.
function dayTally(date, records, prev = {}) {
  const set = store.days[date] || {};
  const rows = new Map();
  const rowOf = (kind) => {
    const key = lower(kind);
    if (!rows.has(key)) rows.set(key, { kind, carried: 0, baked: null, sold: 0, left: null, packs: {}, money: 0 });
    return rows.get(key);
  };
  for (const [variation, s] of Object.entries(set)) {
    const { kind, per } = kindOf(variation);
    const v = variationDay(variation, s, records);
    const carried = Math.min(prev[lower(variation)] || 0, v.opened);
    const row = rowOf(kind);
    row.carried += carried * per;
    row.baked = (row.baked || 0) + (v.added - carried) * per;
  }
  for (const r of records || []) for (const it of r.items || []) {
    if (!isCookie(it.name)) continue;
    const { kind, per } = kindOf(variationOf(it.name, it.variation));
    const row = rowOf(kind), qty = Number(it.qty) || 1;
    row.sold += qty * per;
    row.packs[per] = (row.packs[per] || 0) + qty;
    row.money = row.money == null || it.money == null ? null : row.money + it.money;
  }
  for (const row of rows.values()) {
    if (row.baked != null) row.left = row.carried + row.baked - row.sold;
    if (row.money != null) row.money = cents(row.money);
  }
  return [...rows.values()];
}

// For the report: the days given (with their history records), each day's
// tally, totals by kind and by weekday over the days that had a count, and
// money: what every cookie sold for in Square on them, before tax, null if
// a day saved before the board kept it is among them (Mitch 2026-12-17:
// what they made, costs worked out later). null when no cookie was counted
// or sold on any of them.
function forReport(dates, all) {
  const days = dates.map((date) => {
    const prev = leftBefore(date, all);
    return { date, prevDate: prev.date, kinds: dayTally(date, (all[date] || {}).orders, prev.left) };
  }).filter((d) => d.kinds.length);
  if (!days.length) return null;
  const blank = () => ({ days: 0, carried: 0, baked: 0, sold: 0, left: 0, packs: {}, money: 0 });
  const byKind = new Map();
  const byWeekday = new Map();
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
        x.carried += k.carried; x.baked += k.baked; x.sold += k.sold; x.left += left;
        for (const [per, q] of Object.entries(k.packs)) x.packs[per] = (x.packs[per] || 0) + q;
        x.money = x.money == null || k.money == null ? null : cents(x.money + k.money);
      }
    }
  }
  // Left over as a share of what was in the case: baked and carried over.
  const share = (t) => ({ ...t, leftShare: t.baked + t.carried ? Math.round((t.left / (t.baked + t.carried)) * 100) : null });
  const order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return {
    days,
    kinds: [...byKind.values()].map(share),
    weekdays: [...byWeekday.values()].map(share).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)),
    money: days.reduce((n, d) => d.kinds.reduce((m, k) => (m == null || k.money == null ? null : cents(m + k.money)), n), 0),
  };
}

// For Desserts, in the morning: each variation's left over from the day
// before (leftBefore), for the cookie items only. `all`: the history.
function lastLeft(itemName, all, now = new Date()) {
  if (!isCookie(itemName)) return { date: null, left: {} };
  const last = leftBefore(localDate(now), all);
  const own = last.left[lower(itemName)];
  return own ? { ...last, left: { ...last.left, regular: own } } : last;
}

module.exports = { isCookie, kindOf, noteCounts, dayTally, forReport, leftBefore, lastLeft, _reset: () => { store = { days: {} }; } };
