// The engine never reads outside its own folder and its home (KDS split
// A5): whatever the board wants from the website beside it goes through
// lib/site.js to cafe/site-bridge, The Cafe's one door. Only cafe\ may
// reach the website.
// Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const KITCHEN = path.join(__dirname, "..");
// Reaching the website: the folder above the kitchen's, or src/ by name.
const OUTSIDE = [/\bDIR,\s*"\.\."/, /__dirname,\s*"\.\.",\s*"\.\.",\s*"\.\."/, /\.\.\/\.\.\/src\//, /"\.\.",\s*"src"/, /\.\.\/\.\.\/\.\.\/\.\.\//];

function files(dir, rel = "") {
  const out = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${d.name}` : d.name;
    if (d.isDirectory()) { if (!["cafe", "data", "node_modules", "placeholders"].includes(r)) out.push(...files(path.join(dir, d.name), r)); }
    else if (/\.(js|html)$/.test(d.name)) out.push(r);
  }
  return out;
}

test("nothing outside cafe\\ reaches the website beside the board", () => {
  const found = [];
  for (const f of files(KITCHEN)) {
    const text = fs.readFileSync(path.join(KITCHEN, f), "utf8");
    text.split("\n").forEach((line, i) => { if (OUTSIDE.some((re) => re.test(line))) found.push(`${f}:${i + 1}: ${line.trim()}`); });
  }
  assert.deepEqual(found, []);
});
