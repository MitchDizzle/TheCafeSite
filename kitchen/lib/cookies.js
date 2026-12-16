// Manage -> Cookies: the day's cookie tally (Mitch 2026-12-16). For each
// kind of cookie, how many were baked off (typed on the front page), how
// many sold (from Square's orders), what's left, and what happened to what
// was left: kept for tomorrow, tossed or given away. Kept per day, so the
// history shows which kinds and which weekdays leave the most over.
//
// The kinds are the variations of cfg.cookieItem in Square ("Homemade
// Cookies": Triple Chocolate Chip, Snicker Doodle), read from Square, not
// written here. A kind ending in "(2)" is a bag of that many of the kind
// before it ("Snicker Doodle (2)" is 2 Snicker Doodles), so the bags and
// the singles count as one kind.
//
// Sold comes from the daily history (lib/stats.js), which keeps every day's
// orders: canceled orders and unpaid open checks aren't in it, and an online
// order counts on the day it's picked up. Today's is read fresh.
//
// Kept for tomorrow: what's left is added to the next day's count, so the
// next day's sales of them aren't more than were baked. Tossed is the waste;
// given away is counted apart. A cost per cookie, if config.json has one
// (cookieCosts, this PC only), puts a price on what was tossed.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK, cfg } = require("./config");
const { localDate, dayWords } = require("./util");
const { catalog, readyCatalog, readObject } = require("./catalog");

const FILE = path.join(DATA, MOCK ? "cookies-mock.json" : "cookies.json");
// What happened to what was left.
const WENT = { kept: "Kept for tomorrow", tossed: "Tossed", given: "Given away" };
const lower = (s) => String(s || "").trim().toLowerCase();
const plain = (msg) => Object.assign(new Error(msg), { plain: true });

// { days: { "2026-12-16": { baked: { kind: n }, went: { kind: "kept" }, savedAt } } }
let store = { days: {} };
try { store = JSON.parse(fs.readFileSync(FILE, "utf8")); store.days ||= {}; } catch {}
function save() {
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(store, null, 2));
  fs.renameSync(FILE + ".tmp", FILE);
}

// "Snicker Doodle (2)" -> { kind: "Snicker Doodle", per: 2 }. A variation
// with no name of its own (Square's "Regular") is the item itself.
function kindOf(variation) {
  const name = String(variation || "").replace(/\s+/g, " ").trim();
  if (!name || lower(name) === "regular") return { kind: cfg.cookieItem, per: 1 };
  const m = /^(.*?)\s*\((\d{1,2})\)$/.exec(name);
  return m && m[1] ? { kind: m[1], per: Number(m[2]) || 1 } : { kind: name, per: 1 };
}
// One spelling per kind, whatever the case it was rung under.
function sameKind(kinds, name) {
  return kinds.find((k) => lower(k) === lower(name)) || name;
}

// The kinds in Square now, in Square's order. [] when the item isn't there.
async function kindsInSquare() {
  await readyCatalog();
  const id = catalog.itemIds.get(lower(cfg.cookieItem));
  if (!id) return [];
  const item = await readObject(id);
  const vars = [...(item.item_data.variations || [])]
    .sort((a, b) => (a.item_variation_data.ordinal ?? 0) - (b.item_variation_data.ordinal ?? 0));
  const out = [];
  for (const v of vars) {
    const { kind } = kindOf(v.item_variation_data.name);
    if (!out.some((k) => lower(k) === lower(kind))) out.push(kind);
  }
  return out;
}

// Cookies sold in a day's history records, by kind (bags times what's in them).
function soldIn(records, kinds) {
  const sold = {};
  for (const r of records || []) for (const it of r.items || []) {
    if (lower(it.name) !== lower(cfg.cookieItem)) continue;
    const { kind, per } = kindOf(it.variation);
    const k = sameKind(kinds, kind);
    sold[k] = (sold[k] || 0) + (Number(it.qty) || 1) * per;
  }
  return sold;
}

// Every day's records (stats history), today's read fresh.
function recordsByDay() {
  const stats = require("./stats");
  const days = { ...stats.historyDays() };
  const today = localDate();
  days[today] = { orders: stats.dayRecords() };
  return days;
}

// Each day with a count, oldest first, worked out in order so a day's
// kept-for-tomorrow reaches the next counted day.
// [{ date, kinds: [{ kind, carried, baked, sold, left, went }] }]
function worked(kinds, byDay = recordsByDay()) {
  const dates = Object.keys(store.days).sort();
  const out = [];
  let carry = {};
  let lastDate = null;
  for (const date of dates) {
    const d = store.days[date];
    // Kept from a day more than a few days back doesn't carry on.
    if (lastDate && (Date.parse(date) - Date.parse(lastDate)) / 864e5 > 4) carry = {};
    const sold = soldIn((byDay[date] || {}).orders, kinds);
    const names = [];
    for (const k of [...kinds, ...Object.keys(d.baked || {}), ...Object.keys(carry), ...Object.keys(sold)]) {
      if (!names.some((n) => lower(n) === lower(k))) names.push(sameKind(kinds, k));
    }
    const rows = names.map((kind) => {
      const pick = (o) => Number(Object.entries(o || {}).find(([n]) => lower(n) === lower(kind))?.[1]) || 0;
      const baked = (d.baked || {})[Object.keys(d.baked || {}).find((n) => lower(n) === lower(kind))];
      const carried = pick(carry);
      const s = pick(sold);
      const went = Object.entries(d.went || {}).find(([n]) => lower(n) === lower(kind))?.[1] || "";
      const have = baked == null ? null : carried + baked;
      return { kind, carried, baked: baked == null ? null : baked, sold: s, left: have == null ? null : have - s, went };
    }).filter((r) => r.baked != null || r.carried || r.sold);
    carry = {};
    for (const r of rows) if (r.went === "kept" && r.left > 0) carry[r.kind] = r.left;
    lastDate = date;
    out.push({ date, kinds: rows });
  }
  return out;
}

// The cost of one cookie of a kind, from config.json, or null.
function costOf(kind) {
  const hit = Object.entries(cfg.cookieCosts || {}).find(([n]) => lower(n) === lower(kind));
  const n = hit ? Number(hit[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

// For Manage -> Cookies: one day (today unless asked) and the history.
async function cookiesView(date = localDate()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) date = localDate();
  const kinds = await kindsInSquare();
  const byDay = recordsByDay();
  const all = worked(kinds, byDay);
  const counted = all.find((d) => d.date === date);
  // A day not counted yet: every kind, with what's sold so far and what
  // the day before kept for it.
  let day = counted;
  if (day) {
    // Every kind in Square on the screen, so one not typed yet can be.
    const rows = [...day.kinds];
    for (const kind of kinds) if (!rows.some((r) => r.kind.toLowerCase() === kind.toLowerCase())) rows.push({ kind, carried: 0, baked: null, sold: 0, left: null, went: "" });
    const at = (r) => { const i = kinds.findIndex((k) => k.toLowerCase() === r.kind.toLowerCase()); return i < 0 ? kinds.length : i; };
    day = { ...day, kinds: rows.sort((a, b) => at(a) - at(b)) };
  } else {
    const sold = soldIn((byDay[date] || {}).orders, kinds);
    const before = all.filter((d) => d.date < date).pop();
    const near = before && (Date.parse(date) - Date.parse(before.date)) / 864e5 <= 4;
    const names = [...kinds];
    for (const k of Object.keys(sold)) if (!names.some((n) => lower(n) === lower(k))) names.push(k);
    day = { date, kinds: names.map((kind) => {
      const prev = near ? before.kinds.find((r) => lower(r.kind) === lower(kind)) : null;
      const carried = prev && prev.went === "kept" && prev.left > 0 ? prev.left : 0;
      return { kind, carried, baked: null, sold: sold[kind] || 0, left: null, went: "" };
    }) };
  }
  // The days to pick from: the last two weeks.
  const choices = [];
  for (let back = 0; back < 14; back++) {
    const d = new Date(`${localDate()}T12:00:00`);
    d.setDate(d.getDate() - back);
    const iso = localDate(d);
    choices.push({ date: iso, words: back === 0 ? `Today, ${dayWords(iso)}` : dayWords(iso), counted: !!store.days[iso] });
  }
  return { item: cfg.cookieItem, kinds, found: kinds.length > 0, day: { ...day, words: dayWords(date), today: date === localDate() },
    choices, went: WENT, history: history(all) };
}

// The last four weeks of counted days: each day, and the totals by kind and
// by weekday. Wasted is tossed over baked.
function history(all) {
  const from = new Date(`${localDate()}T12:00:00`);
  from.setDate(from.getDate() - 27);
  const days = all.filter((d) => d.date >= localDate(from) && d.date < localDate());
  const blank = () => ({ baked: 0, sold: 0, kept: 0, tossed: 0, given: 0, unmarked: 0, days: 0 });
  const byKind = {};
  const byWeekday = {};
  let tossedCost = 0;
  let costed = false;
  for (const d of days) {
    const wd = new Date(`${d.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" });
    const w = byWeekday[wd] || (byWeekday[wd] = blank());
    w.days++;
    for (const r of d.kinds) {
      if (r.baked == null) continue;
      const k = byKind[r.kind] || (byKind[r.kind] = blank());
      k.days++;
      for (const t of [k, w]) {
        t.baked += r.baked;
        t.sold += r.sold;
        const left = Math.max(0, r.left);
        if (r.went && t[r.went] != null) t[r.went] += left; else t.unmarked += left;
      }
      const cost = costOf(r.kind);
      if (r.went === "tossed" && cost != null) { tossedCost += cost * Math.max(0, r.left); costed = true; }
    }
  }
  const withShare = (o) => Object.entries(o).map(([name, t]) => ({ name, ...t, wasted: t.baked ? Math.round((t.tossed / t.baked) * 100) : null }));
  const order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return {
    days: days.slice().reverse().map((d) => ({ ...d, words: dayWords(d.date) })),
    kinds: withShare(byKind),
    weekdays: withShare(byWeekday).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)),
    tossedCost: costed ? Math.round(tossedCost * 100) / 100 : null,
  };
}

// { date, baked: { kind: "6" | "" }, went: { kind: "kept" | "tossed" | "given" | "" } }
// A blank baked box takes the kind off that day; a day with none is dropped.
function saveCookies({ date, baked, went } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) throw plain("Pick a day.");
  const today = localDate();
  const oldest = new Date(`${today}T12:00:00`);
  oldest.setDate(oldest.getDate() - 13);
  if (date > today || date < localDate(oldest)) throw plain("Only the last two weeks can be changed.");
  const d = store.days[date] || { baked: {}, went: {} };
  for (const [rawKind, raw] of Object.entries(baked || {})) {
    const kind = String(rawKind).replace(/\s+/g, " ").trim().slice(0, 60);
    if (!kind) continue;
    const key = Object.keys(d.baked).find((n) => lower(n) === lower(kind)) || kind;
    const text = String(raw ?? "").trim();
    if (text === "") { delete d.baked[key]; continue; }
    const n = Number(text);
    if (!Number.isInteger(n) || n < 0 || n > 999) throw plain(`${kind}: type how many were baked, 0 to 999, or leave it blank.`);
    d.baked[key] = n;
  }
  for (const [rawKind, raw] of Object.entries(went || {})) {
    const kind = String(rawKind).replace(/\s+/g, " ").trim().slice(0, 60);
    const key = Object.keys(d.went).find((n) => lower(n) === lower(kind)) || kind;
    if (!raw) delete d.went[key];
    else if (WENT[raw]) d.went[key] = raw;
    else throw plain("That isn't one of the choices for what was left.");
  }
  // A note with nothing baked that day goes with it.
  for (const k of Object.keys(d.went)) if (!Object.keys(d.baked).some((b) => lower(b) === lower(k))) delete d.went[k];
  if (Object.keys(d.baked).length) store.days[date] = { ...d, savedAt: new Date().toISOString() };
  else delete store.days[date];
  save();
  return Object.keys(d.baked).length;
}

module.exports = { cookiesView, saveCookies, kindOf, soldIn, worked, WENT, _reset: () => { store = { days: {} }; } };
