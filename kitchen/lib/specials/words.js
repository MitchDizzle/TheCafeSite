// The specials' wording rules the board itself needs (KDS split A8), so a
// board without the website beside it words the day the same way. They are
// the website's own (src/_lib/specials-caption.js), copied: the signs, posts
// and menu use that one; cafe/site-bridge/tests/words.test.js checks the two
// still agree.

// The day's sides as words: "with A, B and C", "with choice of side".
// `bare` drops the "with" ("Choice of side", "A, B") for a list on a line
// of its own.
function specialSides(d, bare) {
  if (!d) return "";
  const s = d.sides || [];
  let words;
  if (d.anySide) words = "choice of side";
  else if (!s.length) return "";
  else if (s.length === 1) words = s[0];
  else if (bare) words = s.join(", ");
  else words = `${s.slice(0, -1).join(", ")} and ${s[s.length - 1]}`;
  return bare ? words.charAt(0).toUpperCase() + words.slice(1) : `with ${words}`;
}

// A plate that is one of two ("Cranberry Chicken or Ham Salad Croissant"):
// a modifier is the version picked when the plate's name has "or" in it and
// every word of the modifier is in that name; "No Onion", "Add Mayo" and
// "On Wheat" never are.
const wordsOf = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").match(/[a-z0-9]+/g) || [];
const NOT_A_VERSION = /^(no|add|extra|on|sub|light|hold|side)$/;
function isVersion(mod, plate) {
  const p = wordsOf(plate);
  if (!p.includes("or")) return false;
  const m = wordsOf(String(mod || "").replace(/\s*(?:\+\s*\$?|\$)\s*\d.*$/, ""));
  return m.length > 0 && !NOT_A_VERSION.test(m[0]) && m.every((w) => w !== "or" && p.includes(w));
}

// A side typed short, in the words customers read (Mitch 2026-12-02:
// "Veggie" is "Vegetable of the Day"). Whole side only: "Veggie Lasagna" stays.
const SIDE_WORDS = { veggie: "Vegetable of the Day", veggies: "Vegetable of the Day", veg: "Vegetable of the Day", vegetable: "Vegetable of the Day", vegetables: "Vegetable of the Day", "veggie of the day": "Vegetable of the Day", "veg of the day": "Vegetable of the Day" };
function sideWord(s) {
  const t = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  return SIDE_WORDS[t.toLowerCase()] || t;
}

module.exports = { specialSides, isVersion, sideWord };
