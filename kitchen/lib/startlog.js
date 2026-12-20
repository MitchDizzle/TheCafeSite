// data\start-log.txt: one line per step of each start and update, with the
// time, so a slow update can be pinned to its step (client 2026-10-27: Check
// for updates "said pulling for at least a minute"). start-kitchen.bat
// writes its steps (fetch, merge, closing the old program, Chrome); this
// program adds its own (up, the Square item list, the first orders) and the
// update checks. Nothing about customers or orders, so it goes to the GitHub
// backup too (lib/offsite.js), where it can be read without the kitchen PC.
// Kept to the last KEEP lines.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK } = require("./config");

const FILE = path.join(DATA, MOCK ? "start-log-mock.txt" : "start-log.txt");
const KEEP = 400;

// The same shape as the batch file's lines: local date and time, then what.
function stamp(d = new Date()) {
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(Math.floor(d.getMilliseconds() / 10))}`;
}

function note(text) {
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.appendFileSync(FILE, `${stamp()}  program  ${text}\r\n`);
  } catch {}
}

// At start: trim to the last KEEP lines, so the file never grows for good.
function trim() {
  try {
    const lines = fs.readFileSync(FILE, "utf8").split(/\r?\n/).filter(Boolean);
    if (lines.length > KEEP) fs.writeFileSync(FILE, lines.slice(-KEEP).join("\r\n") + "\r\n");
  } catch {}
}

// Which commit this copy runs, as git shows it (f604b7b): lib/repos.js finds
// the checkout (and the home's, after a "+"). "?" if it can't tell.
const version = () => require("./repos").version();

module.exports = { FILE, note, trim, version };
