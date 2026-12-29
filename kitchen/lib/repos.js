// Which git checkouts the board runs from (KDS split A7, K0-4): found, not
// assumed. Today the board is kitchen\ inside the TheCafeSite checkout;
// after the move it is its own repo, with the cafe's home a second one
// beside it. Check for updates and the start log ask here, so both layouts
// work: the engine's repo (the folder holding .git above or at the board's
// own folder), and the home's when the home is a checkout of its own.
const fs = require("fs");
const path = require("path");
const { DIR, HOME } = require("./config");

// The nearest folder at or above `start` with a .git in it, or null.
function findRepo(start) {
  let d = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(d, ".git"))) return d;
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
}

// Its git folder: .git, or where a .git file points (a worktree).
function gitDir(repo) {
  const g = path.join(repo, ".git");
  try {
    if (fs.statSync(g).isFile()) {
      const to = /gitdir:\s*(.+)/.exec(fs.readFileSync(g, "utf8"));
      if (to) return path.resolve(repo, to[1].trim());
    }
  } catch {}
  return g;
}

// The commit a checkout is on, short ("f604b7b"), read from its files so
// starting up never waits on git. "?" if it can't tell.
function commitOf(repo) {
  try {
    const git = gitDir(repo);
    const head = fs.readFileSync(path.join(git, "HEAD"), "utf8").trim();
    if (!head.startsWith("ref: ")) return head.slice(0, 7);
    const ref = head.slice(5);
    // A worktree keeps its refs in the main checkout's git folder.
    const common = (() => { try { return path.resolve(git, fs.readFileSync(path.join(git, "commondir"), "utf8").trim()); } catch { return git; } })();
    for (const g of [git, common]) {
      try { return fs.readFileSync(path.join(g, ref), "utf8").trim().slice(0, 7); } catch {}
      try {
        const line = fs.readFileSync(path.join(g, "packed-refs"), "utf8").split(/\r?\n/).find((l) => l.endsWith(` ${ref}`));
        if (line) return line.slice(0, 7);
      } catch {}
    }
    return "?";
  } catch {
    return "?";
  }
}

const ENGINE = findRepo(DIR);
const homeRepo = HOME !== DIR ? findRepo(HOME) : null;
const HOME_REPO = homeRepo && homeRepo !== ENGINE ? homeRepo : null;

// The checkouts to keep up to date: the board's, then the home's.
const repos = () => [
  ...(ENGINE ? [{ name: "board", dir: ENGINE }] : []),
  ...(HOME_REPO ? [{ name: "home", dir: HOME_REPO }] : []),
];

// A file of the board's folder as its repo names it ("kitchen/start-kitchen.bat",
// or "start-kitchen.bat" once the board is a repo of its own).
const inEngine = (file) => (ENGINE ? path.relative(ENGINE, path.join(DIR, file)).split(path.sep).join("/") : file);

// The version running: the board's commit, and the home's after a "+".
const version = () => repos().map((r) => commitOf(r.dir)).join("+") || "?";

module.exports = { findRepo, gitDir, commitOf, repos, inEngine, version, ENGINE, HOME_REPO };
