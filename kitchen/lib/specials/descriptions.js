// What online ordering and DoorDash show under Lunch Special and Soup of the
// Day: the day's plate with its sides (worded by the website's specialSides,
// so it reads as on /menu and the posts), the day's note, the drink, and
// cfg.descriptions' words. The counter's ticket still goes by the variation name (saveDaily).
const path = require("path");
const { DIR, cfg } = require("../config");
const { cleanText } = require("../util");
const { catalog, readyCatalog, readItem, writeItem } = require("../catalog");
const { plan, savePlan, siteFieldFor, RETRY_MINUTES } = require("./plan");
const { sideSlots, counterOnlyOn } = require("./sides");
const { isSaladKey } = require("./salad");

let specialSides;
try {
  ({ specialSides } = require(path.join(DIR, "..", "src", "_lib", "specials-caption.js")));
} catch {
  // A board copied without the website beside it: the same words, simply.
  specialSides = (d) => (d.anySide ? "with choice of side" : (d.sides || []).length ? `with ${d.sides.join(" and ")}` : "");
}

const cleanWords = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
const htmlOf = (s) => `<p>${s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`;

// The day as online ordering sees it: a side sold at the counter only
// (hidden, lower case) taken out of the plate's sides, so the description
// never offers what online ordering doesn't ("A or B" with B hidden reads A).
function onlineDay(day, hidden) {
  if (!day || !hidden || !hidden.size || !day.sides) return day;
  const sides = day.sides.map((s) => String(s).split(/\s+or\s+/i).filter((w) => !hidden.has(cleanText(w).toLowerCase())).join(" or ")).filter(Boolean);
  return { ...day, sides };
}

// note: the website's day `note` (plan.siteNotes), after the plate; soupNote:
// its `soupNote` (plan.siteSoupNotes), after the soup.
function dayDescription(name, day, hidden, note, soupNote) {
  const plain = cleanWords(cfg.descriptions[name]);
  // The deli salad says what it is now (salad.js): it stays from day to day.
  const what = isSaladKey(name) ? cleanText(plan.saladNow) : day && day.items[name] && cleanText(day.items[name].today);
  if (!what) return plain;
  const words = [];
  if (siteFieldFor(name) === "special") {
    const sides = specialSides(onlineDay(day, hidden));
    words.push(`${what}${sides ? ` ${sides}` : ""}.`);
    if (note) words.push(/[.!?]$/.test(note) ? note : `${note}.`);
    if (plan.includesDrink) words.push("Includes a fountain drink or iced tea.");
    if (name === cfg.sideItem && sideSlots(day).length) {
      // An "or" side has nothing picked, so it asks like choice of side.
      words.push(sideSlots(day).some((slot) => !slot.pick) ? "Pick your side below." : "Swap a side below if you like.");
    }
  } else {
    words.push(`${what}.`);
    if (soupNote && siteFieldFor(name) === "soup") words.push(/[.!?]$/.test(soupNote) ? soupNote : `${soupNote}.`);
  }
  if (plain) words.push(plain);
  return words.join(" ");
}

// Once a day, like applySpecials: retried after a failure, redone when the
// words change. Only the description is touched, on a fresh read of the item.
async function applyDescriptions(today, day) {
  const names = cfg.dailyItems.filter((n) => typeof cfg.descriptions[n] === "string");
  if (!names.length) return null;
  const hidden = counterOnlyOn(today);
  const want = Object.fromEntries(names.map((n) => [n, dayDescription(n, day, hidden, plan.siteNotes[today], (plan.siteSoupNotes || {})[today])]));
  const sig = JSON.stringify(want);
  const last = plan.descApplied[today];
  if (last && last.sig === sig && (last.at || Date.now() - Date.parse(last.failedAt) < RETRY_MINUTES * 6e4)) return last;
  try {
    await readyCatalog();
    const done = [];
    for (const name of names) {
      const id = catalog.itemIds.get(name.trim().toLowerCase());
      if (!id) continue;
      const item = await readItem(id);
      const d = item.item_data;
      const have = String(d.description_plaintext || d.description || "").replace(/\s+/g, " ").trim();
      if (have === want[name]) continue;
      d.description = want[name];
      d.description_html = htmlOf(want[name]);
      delete d.description_plaintext;
      await writeItem(item);
      done.push(`${name}: "${want[name]}"`);
    }
    plan.descApplied[today] = { sig, at: new Date().toISOString() };
    if (done.length) console.log(`Descriptions put in Square (${new Date().toLocaleTimeString()}): ${done.join("; ")}.`);
  } catch (err) {
    if (!last || last.error !== err.message) console.error(`Today's descriptions: ${err.message}`);
    plan.descApplied[today] = { sig, failedAt: new Date().toISOString(), error: err.message };
  }
  savePlan();
  return plan.descApplied[today];
}

module.exports = { dayDescription, applyDescriptions };
