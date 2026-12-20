// The board's copy of the specials' wording rules (lib/specials/words.js)
// says what the website's (src/_lib/specials-caption.js) says.
// Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const site = require("../site");
const board = require("../../../lib/specials/words");

test("the board words the specials as the website does", { skip: !site.present() && "the website isn't beside the board" }, () => {
  const web = site.lib("specials-caption.js");
  const days = [
    null, {}, { anySide: true }, { sides: ["Fries"] }, { sides: ["A", "B"] }, { sides: ["Mashed Potatoes", "Carrots", "Roll"] },
  ];
  for (const d of days) for (const bare of [false, true]) assert.equal(board.specialSides(d, bare), web.specialSides(d, bare));
  const plate = "Cranberry Chicken or Ham Salad Croissant";
  for (const m of ["Cranberry Ham Salad", "Ham", "On Wheat", "No Onion", "Chicken + $1", "", "Ham or Chicken"]) {
    assert.equal(board.isVersion(m, plate), web.isVersion(m, plate), m);
    assert.equal(board.isVersion(m, "BBQ Ribs"), web.isVersion(m, "BBQ Ribs"), m);
  }
  for (const s of ["Veggie", " veg  of the day ", "Veggie Lasagna", "", null, "Fries"]) assert.equal(board.sideWord(s), web.sideWord(s));
});
