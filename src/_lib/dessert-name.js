// A dessert's name on a sign, shared by the website's dessert signs
// (partials/studio/dessert-rows.njk, the `cookieName` filter) and the kitchen
// board's (kitchen/lib/signs.js).
//
// A cookie that doesn't say so gets "Cookie" on the end (Mitch 2026-12-15:
// "Snicker Doodle" -> "Snicker Doodle Cookie"), "Cookies" before a count of
// two or more ("Snicker Doodle (2)" -> "Snicker Doodle Cookies (2)"). Only a
// kind of an item with "cookie" in its name (Homemade Cookies); a name given
// by hand on the sign (its names / signNames) wins over this.
function cookieName(item, name) {
  const n = String(name || "").trim();
  if (!/cookie/i.test(String(item || "")) || /cookie/i.test(n)) return n;
  const m = n.match(/^(.*?)\s*\((\d+)\)$/);
  return m ? `${m[1]} ${Number(m[2]) > 1 ? "Cookies" : "Cookie"} (${m[2]})` : `${n} Cookie`;
}

module.exports = { cookieName };
