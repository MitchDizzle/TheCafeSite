// The engine never reads outside its own folder and its home (KDS split
// A5): whatever the board wants from the website beside it goes through
// lib/site.js to cafe/site-bridge, The Cafe's one door. Only cafe\ may
// reach the website.
// Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const KITCHEN = path.join(__dirname, "..");
// Reaching the website: the folder above the kitchen's, or src/ by name.
const OUTSIDE = [/\bDIR,\s*"\.\."/, /__dirname,\s*"\.\.",\s*"\.\.",\s*"\.\."/, /\.\.\/\.\.\/src\//, /"\.\.",\s*"src"/, /\.\.\/\.\.\/\.\.\/\.\.\//];
// The git checkout itself, until the updater finds its repos (A7).
const LATER = new Set(["lib/startlog.js", "lib/system.js"]);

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
    if (LATER.has(f)) continue;
    const text = fs.readFileSync(path.join(KITCHEN, f), "utf8");
    text.split("\n").forEach((line, i) => { if (OUTSIDE.some((re) => re.test(line))) found.push(`${f}:${i + 1}: ${line.trim()}`); });
  }
  assert.deepEqual(found, []);
});

test("without the website beside it, the board still starts and Signs says so", () => {
  const empty = fs.mkdtempSync(path.join(require("os").tmpdir(), "kitchen-nosite-"));
  try {
    const out = execFileSync(process.execPath, ["-e", `
      require(${JSON.stringify(path.join(KITCHEN, "tests", "board.js"))});
      const site = require(${JSON.stringify(path.join(KITCHEN, "lib", "site.js"))});
      const signs = require(${JSON.stringify(path.join(KITCHEN, "cafe", "signs", "module.js"))});
      Promise.resolve(signs.routes[0].handle({})).then((r) => { console.log(JSON.stringify({ present: site.present(), r })); process.exit(0); });
    `], { env: { ...process.env, KITCHEN_SITE: empty }, encoding: "utf8", timeout: 30000 });
    const { present, r } = JSON.parse(out.trim().split("\n").pop());
    assert.equal(present, false);
    assert.equal(r.ok, false);
    assert.match(r.message, /website isn't beside the board/);
  } finally {
    fs.rmSync(empty, { recursive: true, force: true });
  }
});
