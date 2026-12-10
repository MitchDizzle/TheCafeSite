// Which look the weekly specials post wears for a week (Mitch 2026-12-05:
// every post a bit different from the last, Christmas building up as it gets
// closer). The looks and the calendar are src/_data/postThemes.json; its
// _note says the order the rules are tried in.
//
// Picked from the week's Monday, never from today, so a build on Tuesday and
// one on Friday draw the same picture, and the approval email shows what
// will post.

const DATA = require("../_data/postThemes.json");

const DAY = 86400000;
// Any Monday: weeks are counted from here for the rotation.
const EPOCH = Date.UTC(2026, 0, 5);

const md = (date) => date.slice(5); // "12-14"
const inRange = (date, from, to) => {
  const d = md(date);
  return from <= to ? d >= from && d <= to : d >= from || d <= to;
};

function plainPick(monday, data) {
  if (data.weeks && data.weeks[monday]) return data.weeks[monday];
  const h = (data.holidays || []).find((x) => inRange(monday, x.from, x.to));
  if (h) return h.theme;
  const month = Number(monday.slice(5, 7));
  const season = Object.keys(data.seasons || {}).find((s) => data.seasons[s].includes(month));
  const list = (data.rotation && data.rotation[season]) || ["classic"];
  const n = Math.round((Date.parse(`${monday}T00:00:00Z`) - EPOCH) / (7 * DAY));
  return list[((n % list.length) + list.length) % list.length];
}

// The Monday of the week holding `date` (YYYY-MM-DD).
function mondayOf(date) {
  const t = Date.parse(`${date}T00:00:00Z`);
  const dow = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - dow * DAY).toISOString().slice(0, 10);
}

// { id, name, layout, decor[], vars{}, style } for the week holding `date`.
function postTheme(date, data) {
  data = data || DATA;
  if (!date) return resolve("classic", data);
  const monday = mondayOf(date);
  let id = plainPick(monday, data);
  // A season's change can land on last week's look: take the next one then.
  // (A look pinned by hand, or a holiday's, is kept as it is.)
  const pinned = (data.weeks && data.weeks[monday]) || (data.holidays || []).some((x) => inRange(monday, x.from, x.to));
  if (!pinned) {
    const before = plainPick(new Date(Date.parse(`${monday}T00:00:00Z`) - 7 * DAY).toISOString().slice(0, 10), data);
    if (before === id) {
      const month = Number(monday.slice(5, 7));
      const season = Object.keys(data.seasons).find((s) => data.seasons[s].includes(month));
      const list = data.rotation[season];
      id = list[(list.indexOf(id) + 1) % list.length];
    }
  }
  return resolve(id, data);
}

function resolve(id, data) {
  const themes = data.themes || {};
  if (!themes[id]) {
    console.warn(`[post-theme] no look called "${id}" in postThemes.json; using the plain one`);
    id = "classic";
  }
  const t = themes[id] || {};
  const vars = t.vars || {};
  // The colours as CSS custom properties on the canvas: --th-head and so on.
  const style = Object.entries(vars).map(([k, v]) => `--th-${k}: ${v}`).join("; ");
  return { id, name: t.name || id, layout: t.layout || "center", decor: t.decor || [], vars, style };
}

// A day's own drawings (postThemes.json `days`, Mitch 2026-12-10):
// { decor[], note } for a YYYY-MM-DD date, or null when it has none. The
// full date's entry (one year only) comes before the month-day's (every
// year), and its note wins.
function dayDecor(date, data) {
  data = data || DATA;
  const days = data.days || {};
  if (!date) return null;
  const hits = [days[date], days[md(date)]].filter(Boolean);
  if (!hits.length) return null;
  const decor = [...new Set(hits.flatMap((h) => h.decor || []))];
  const note = (hits.find((h) => h.note) || {}).note || "";
  return decor.length || note ? { decor, note } : null;
}

module.exports = { postTheme, mondayOf, dayDecor };
