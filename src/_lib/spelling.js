// The specials spelling check (Mitch 2026-12-02, after "Califlower" was
// printed on a week's specials and "Krout" typed on the board). It knows the
// words in src/_data/words.json and every word in menu.json; a word in a
// special, soup, side or day's message that is neither gets one warning, with
// the closest known word as a guess. A word that's right but new is added to
// words.json (its note says how), so the check learns the cafe's own words
// rather than a general dictionary's, which would miss Kraut and Tortellini.
//
// Used by the weekly post's feed (src/_lib/weekly-feed.js: the "Check before
// posting" box on Friday's approval email) and by the kitchen board when a day
// is saved on its Specials page (kitchen/lib/routes.js), which reads this file
// from the website beside it.
const path = require("path");

const DATA = path.join(__dirname, "..", "_data");
const wordsIn = (text) => String(text == null ? "" : text).match(/[A-Za-zÀ-ÿ]+(?:'[A-Za-z]+)?/g) || [];

let known = null;
function knownWords() {
  if (known) return known;
  known = new Set();
  const add = (text) => { for (const w of wordsIn(text)) known.add(w.toLowerCase()); };
  try { for (const w of require(path.join(DATA, "words.json")).words || []) add(w); } catch { /* no list: menu words only */ }
  try {
    // Every string in the menu, notes left out (they're for us, not customers).
    const walk = (v, key) => {
      if (typeof v === "string") { if (!/^_note/.test(key || "")) add(v); return; }
      if (Array.isArray(v)) return v.forEach((x) => walk(x, key));
      if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!/^_note/.test(k)) walk(x, k);
    };
    walk(require(path.join(DATA, "menu.json")));
  } catch { /* no menu beside it */ }
  return known;
}

// Known as written, or as a plural or possessive of a known word.
function isKnown(word, set = knownWords()) {
  const w = word.toLowerCase().replace(/'s$/, "");
  if (set.has(w)) return true;
  // "Potatos": the plural is "potatoes", so the plain -s doesn't count.
  if (/os$/.test(w) && set.has(`${w.slice(0, -1)}es`)) return false;
  if (/s$/.test(w) && set.has(w.slice(0, -1))) return true;
  if (/es$/.test(w) && set.has(w.slice(0, -2))) return true;
  if (/ies$/.test(w) && set.has(`${w.slice(0, -3)}y`)) return true;
  return false;
}

// Letters added, dropped, changed or swapped (Damerau-Levenshtein).
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// The closest known word, kept in the case it was typed in ("Krout" → "Kraut"),
// or null when nothing is close (two letters off, one for a short word).
function guess(word, set = knownWords()) {
  const w = word.toLowerCase();
  const most = w.length <= 4 ? 1 : 2;
  const keepCase = (k) => (word[0] === word[0].toUpperCase() ? k[0].toUpperCase() + k.slice(1) : k);
  if (/os$/.test(w) && set.has(`${w.slice(0, -1)}es`)) return keepCase(`${w.slice(0, -1)}es`);
  let best = null;
  let bestD = most + 1;
  for (const k of set) {
    if (Math.abs(k.length - w.length) > most) continue;
    const dd = distance(w, k);
    if (dd < bestD || (dd === bestD && best && k < best)) { best = k; bestD = dd; }
  }
  return best ? keepCase(best) : null;
}

// The words in `text` the check doesn't know: [{ word, guess }], each once.
function unknownWords(text) {
  const set = knownWords();
  const seen = new Set();
  const out = [];
  for (const word of wordsIn(text)) {
    if (word.length < 2 || isKnown(word, set) || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    out.push({ word, guess: guess(word, set) });
  }
  return out;
}

// One line per word, for a warning: `"Krout" (Kraut?)`.
const wordLine = (u) => `"${u.word}"${u.guess ? ` (${u.guess}?)` : ""}`;

// A website day's words to check: plate, soup, sides, the default side and
// the day's line. A closed day's reason is checked too.
function dayText(d) {
  if (!d) return "";
  return [d.special, d.soup, ...(d.sides || []), d.defaultSide, d.message, typeof d.closed === "string" ? d.closed : ""]
    .filter(Boolean).join(" · ");
}

module.exports = { unknownWords, wordLine, dayText, isKnown, guess, knownWords };
