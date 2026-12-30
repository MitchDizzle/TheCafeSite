// The week's specials as caption text, for the weekly post
// (fb-weekly-specials), and the specialSides / latestWeek filters every
// piece that lists the specials uses, so the wording can't drift between
// them. Built from src/_data/specials.json, the same file as the images.
//
// Plain words and no emoji: the audience skews older, and a caption is read
// by screen readers too.

// Same rule as the `dayDate` filter in .eleventy.js: a YYYY-MM-DD string is a
// calendar date, read in UTC so the build machine's zone can't shift it.
const words = (iso, opts) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...opts });

// "October 5–9", or "September 28 – October 2" across a month end.
function weekRange(week) {
  const first = words(week[0].date, { month: "long", day: "numeric" });
  const last = words(week[week.length - 1].date, { month: "long", day: "numeric" });
  return first.split(" ")[0] === last.split(" ")[0]
    ? `${first}–${last.split(" ")[1]}`
    : `${first} – ${last}`;
}

// What comes with a day's plate, as words: "with choice of side" when
// the day sets anySide, "with A and B" / "with A, B and C" for set sides,
// "" for none. The ONE place this is worded: every piece that lists the
// specials uses it (registered as the specialSides filter), so a day can't
// say "choice of side" on the sign and name sides in the caption. A plain
// " and " join turned "Mashed Potatoes & Gravy" plus a second side into a
// chain of ampersands, which is why this never joins with "&".
// `bare` drops the leading "with" ("Choice of side", "A, B") for a piece
// that sets the sides on their own line under the plate, where the word
// only costs width: the weekly post (client 2026-10-09: keep each day's
// sides to one line).
function specialSides(d, bare) {
  if (!d) return "";
  const s = d.sides || [];
  let words;
  if (d.anySide) words = "choice of side";
  else if (!s.length) return "";
  else if (s.length === 1) words = s[0];
  // Bare, the sides are a list on a line of their own, so commas do.
  else if (bare) words = s.join(", ");
  else words = `${s.slice(0, -1).join(", ")} and ${s[s.length - 1]}`;
  return bare ? words.charAt(0).toUpperCase() + words.slice(1) : `with ${words}`;
}

// A closed day as words: "Closed for Thanksgiving", or just "Closed".
// `closed` is the reason ("Thanksgiving"; a day in specials.json, typed on
// the kitchen board, or site.json's closedDays) or `true` for none given
// (Mitch 2026-11-18). A reason typed as "Closed for Thanksgiving" isn't
// doubled.
function closedText(d) {
  if (!d || !d.closed) return "";
  const why = d.closed === true ? "" : String(d.closed).replace(/^\s*closed\s*(for\s+)?/i, "").trim();
  return why ? `Closed for ${why}` : "Closed";
}

// One line per day, read as a list (no full stops): the plate, then that
// day's soup after a dot, "Monday: French Dip with chips · Soup: Chicken
// Noodle". The soup is a separate item, so it is never run into the plate
// ("X with Y and Z soup"); the caption says once that soups are sold
// separately. One list of days, not a second list of soups (client
// 2026-11-07: two lists of days read as confusing).
function dayLines(week) {
  return week.map((d) => {
    const day = words(d.date, { weekday: "long" });
    // A day's `message` ("Happy Thanksgiving!", Mitch 2026-11-18) after it.
    const message = d.message ? String(d.message).trim() : "";
    if (d.closed) return `${day}: ${[closedText(d), message].filter(Boolean).join(" · ")}`;
    const sides = specialSides(d);
    const plate = d.special ? `${d.special}${sides ? ` ${sides}` : ""}` : "";
    const soup = d.soup ? `Soup: ${d.soup}` : "";
    return `${day}: ${[plate, soup, message].filter(Boolean).join(" · ")}`;
  });
}

// The Monday of a YYYY-MM-DD date's week, as YYYY-MM-DD.
function mondayOf(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// The Monday to Friday of a YYYY-MM-DD date's week, each as YYYY-MM-DD: the
// week shown on the closed post and door sign.
function workWeek(iso) {
  const monday = new Date(`${mondayOf(iso)}T00:00:00Z`).getTime();
  return [0, 1, 2, 3, 4].map((i) => new Date(monday + i * 864e5).toISOString().slice(0, 10));
}

// The newest week in specials.json's `days`: the Monday-to-Sunday week of
// the latest date in the file, in date order. The file holds this week and
// next side by side (next week goes in while this one is still on /menu),
// and every printed or posted piece is made for the week ahead, so that is
// the one they show. /menu picks its own days by the visitor's date.
function latestWeek(days) {
  const sorted = [...(days || [])].sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return [];
  const monday = mondayOf(sorted[sorted.length - 1].date);
  return sorted.filter((d) => mondayOf(d.date) === monday);
}

// A week's days with the cafe's closed days (site.json closedDays) put in
// their place, so the weekly post and its caption say "Wednesday: Closed for
// Veterans Day" rather than skipping the day (2026-11-11). A closed day is
// { date, closed: "Veterans Day" }; only Monday to Friday of that week, and
// never a day that has a special of its own (or is closed in specials.json
// itself: a day marked closed on the kitchen board, Mitch 2026-11-18).
function withClosed(week, closedDays) {
  if (!week || !week.length) return [];
  const have = new Set(week.map((d) => d.date));
  const days = workWeek(week[0].date);
  const closed = (closedDays || [])
    .filter((c) => days.includes(c.date) && !have.has(c.date))
    .map((c) => ({ date: c.date, closed: c.name }));
  return [...week, ...closed].sort((a, b) => a.date.localeCompare(b.date));
}

// A week's days with repeats dropped, for the board signs, which carry no
// day or date so a sheet can go up again whenever that plate comes back.
// `key` is "special" (the plate with its sides and its soup, as the daily
// sheet shows them, so Meatloaf with another soup is its own sheet) or
// "soup".
function distinctBy(days, key) {
  const seen = new Set();
  return (days || []).filter((d) => {
    if (!d[key]) return false;
    const id = key === "special"
      ? [d.special, specialSides(d, true), d.soup || ""].join("|").toLowerCase()
      : d[key].toLowerCase();
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

// A plate that is one of two ("Cranberry Chicken Salad or Cranberry Ham
// Salad Croissant", client 2026-11-05) lists each as a Specials Modifier, so
// the ticket and online ordering say which. A modifier is one of them when
// the plate's name has "or" in it and every word of the modifier is in that
// name; "No Onion", "Add Mayo" and "On Wheat" never are. The same rule picks
// them out for the kitchen board (it shows the one picked in place of the
// plate's long name) and for the signs.
const wordsOf = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").match(/[a-z0-9]+/g) || [];
const NOT_A_VERSION = /^(no|add|extra|on|sub|light|hold|side)$/;
function isVersion(mod, plate) {
  const p = wordsOf(plate);
  if (!p.includes("or")) return false;
  const m = wordsOf(String(mod || "").replace(/\s*(?:\+\s*\$?|\$)\s*\d.*$/, ""));
  return m.length > 0 && !NOT_A_VERSION.test(m[0]) && m.every((w) => w !== "or" && p.includes(w));
}
const versionsOf = (d) => ((d && d.modifiers) || []).filter((m) => isVersion(m, d.special));
// The breads a plate can be had on besides its own, from its "On Wheat"
// Specials Modifiers: ["Wheat", ...].
const breadsOf = (d) => ((d && d.modifiers) || []).map((m) => /^on\s+(.+)$/i.exec(String(m).trim())).filter(Boolean).map((x) => x[1]);

// What's left of the plate's name once its versions are taken out: its own
// bread ("Croissant" of "Cranberry Chicken Salad or Cranberry Ham Salad
// Croissant"), or "" for a plate that is all versions.
// A side typed short, in the words customers read (Mitch 2026-12-02: "Veggie"
// is "Vegetable of the Day"). Used where a day is saved: the kitchen board's
// Specials (kitchen/lib/specials/plan.js) and the board's Action
// (scripts/specials-from-board.js), so the file, Square, the posts and the
// signs all say it the long way. Whole side only: "Veggie Lasagna" stays.
const SIDE_WORDS = { veggie: "Vegetable of the Day", veggies: "Vegetable of the Day", veg: "Vegetable of the Day", vegetable: "Vegetable of the Day", vegetables: "Vegetable of the Day", "veggie of the day": "Vegetable of the Day", "veg of the day": "Vegetable of the Day" };
function sideWord(s) {
  const t = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  return SIDE_WORDS[t.toLowerCase()] || t;
}

function plateRest(d) {
  const used = new Set(versionsOf(d).flatMap(wordsOf).concat("or"));
  return String((d && d.special) || "").split(/\s+/).filter((w) => w && !wordsOf(w).every((x) => used.has(x))).join(" ");
}

// The specialSwaps filter: a Deli Salads row's choices as the specials offer
// them, for the pictures, the signs and the weekly caption alike. Without
// notOnSpecials, and with alsoOnSpecials: sides sold on their own rows that
// are swaps too (Fruit Side and Chips, Mitch 2026-12-10; the caption left
// them out until 2026-12-30).
function specialSwaps(row) {
  if (!row || !Array.isArray(row.choices)) return [];
  const skip = new Set((row.notOnSpecials || []).map((c) => String(c).toLowerCase()));
  return [...row.choices, ...(row.alsoOnSpecials || [])].filter((c) => !skip.has(String(c).toLowerCase()));
}

module.exports = { specialSwaps, closedText, weekRange, dayLines, specialSides, latestWeek, workWeek, withClosed, distinctBy, isVersion, versionsOf, breadsOf, plateRest, sideWord };
