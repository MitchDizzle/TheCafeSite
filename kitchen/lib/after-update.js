// The first start after an update (KDS split, 2026-12-20): the board
// program notices it runs a version it hasn't run before, and before the
// day goes on it
//   1. keeps a copy of config.json and data\'s own files as they were, in
//      data\before-update\<date> <old version>\ (the last KEEP updates), so
//      an update that went wrong can be undone without losing a day;
//   2. checks the new version found everything it needs: the screens, the
//      theme, every module, the website beside it;
//   3. writes what it found to data\update-check.json and the start log,
//      shows it on /check, and puts any problem on the kitchen board's
//      banner for the rest of that day (information, not the alarm).
// A start of the same version does none of this. Run it by hand, checks
// only (nothing copied or saved): node kitchen/lib/after-update.js
const fs = require("fs");
const path = require("path");
const { DIR, DATA, MOCK, CONFIG_FILE } = require("./config");
const { localDate } = require("./util");
const startlog = require("./startlog");

const LAST = path.join(DATA, MOCK ? "last-version-mock.json" : "last-version.json");
const RESULT = path.join(DATA, MOCK ? "update-check-mock.json" : "update-check.json");
const COPIES = path.join(DATA, "before-update");
const KEEP = 3;

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };

// What this version needs, each as a problem in plain words, or none.
function checks() {
  const problems = [];
  for (const page of ["board.html", "front.html", "today.html", "kitchen.css"]) {
    if (!fs.existsSync(path.join(DIR, page))) problems.push(`${page} is missing from the kitchen folder.`);
  }
  const { themeFile } = require("./theme");
  for (const f of ["theme.css", "fonts.css", "dark.css"]) {
    if (!themeFile(f)) problems.push(`The theme's ${f} is missing.`);
  }
  const modules = require("./modules");
  const loaded = new Set(modules.all().map((m) => m.name));
  for (const name of modules.names()) {
    if (!loaded.has(name)) problems.push(`The ${name} module didn't load, so it's off (the black window says why).`);
  }
  if (modules.names().includes("site-bridge") && !require("./site").present()) {
    problems.push("The website isn't beside the board, so Signs can't draw and the specials use plain wording.");
  }
  return problems;
}

// config.json and data\'s own files (not its folders: photos, backups,
// the GitHub copy), copied as they are. Returns the folder, or "".
function keepCopy(from) {
  try {
    const dest = path.join(COPIES, `${localDate()} from ${String(from).replace(/[^\w. -]/g, "")}`);
    fs.mkdirSync(dest, { recursive: true });
    if (fs.existsSync(CONFIG_FILE)) fs.copyFileSync(CONFIG_FILE, path.join(dest, "config.json"));
    for (const d of fs.readdirSync(DATA, { withFileTypes: true })) {
      if (d.isFile()) fs.copyFileSync(path.join(DATA, d.name), path.join(dest, d.name));
    }
    const all = fs.readdirSync(COPIES).sort();
    for (const old of all.slice(0, Math.max(0, all.length - KEEP))) fs.rmSync(path.join(COPIES, old), { recursive: true, force: true });
    return dest;
  } catch (err) {
    console.error(`After the update: the copy of the data couldn't be made (${err.message}).`);
    return "";
  }
}

// At start, once the board is listening.
function run(version = startlog.version()) {
  const last = readJson(LAST);
  if (last && last.version === version) return null;
  const from = (last && last.version) || "an older version";
  const copiedTo = keepCopy(from);
  const problems = checks();
  const result = { from, to: version, at: new Date().toISOString(), date: localDate(), ok: !problems.length, problems, copiedTo };
  try {
    fs.writeFileSync(RESULT, JSON.stringify(result, null, 1));
    fs.writeFileSync(LAST, JSON.stringify({ version, at: result.at }, null, 1));
  } catch (err) {
    console.error(`After the update: couldn't save what was found (${err.message}).`);
  }
  startlog.note(`first start of ${version} (was ${from}): ${problems.length ? problems.join(" ") : "all checks passed"}`);
  console.log(`First start of version ${version} (was ${from}). ${problems.length ? `PROBLEMS:\n  ${problems.join("\n  ")}` : "All checks passed."}`);
  if (copiedTo) console.log(`  The settings and data as they were are kept in ${copiedTo}`);
  return result;
}

// The kitchen board's banner: the problems, on the day of the update only.
let shown = { at: 0, text: "" };
function banner() {
  if (Date.now() - shown.at < 30000) return shown.text;
  shown = { at: Date.now(), text: bannerNow() };
  return shown.text;
}
function bannerNow() {
  const r = readJson(RESULT);
  if (!r || r.ok || r.date !== localDate()) return "";
  return `After today's update: ${r.problems.join(" ")} The board itself works. Tell Mitch.`;
}

// For /check.
function line() {
  const r = readJson(RESULT);
  if (!r) return "no update seen yet.";
  const when = new Date(r.at).toLocaleString();
  return `${r.to} first started ${when} (was ${r.from}): ${r.ok ? "all checks passed" : r.problems.join(" ")}${r.copiedTo ? `; the data as it was is in ${r.copiedTo}` : ""}.`;
}

module.exports = { run, checks, banner, line };

if (require.main === module) {
  const problems = checks();
  console.log(problems.length ? `Problems:\n  ${problems.join("\n  ")}` : "All checks passed.");
  process.exit(problems.length ? 1 : 0);
}
