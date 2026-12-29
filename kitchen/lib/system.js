// The kitchen PC itself: the board menu's power actions, Check for updates,
// and the watchdog that reopens the board window if it goes missing.
const path = require("path");
const { execFile, spawn } = require("child_process");
const { DIR, MOCK, DEV } = require("./config");
const startlog = require("./startlog");

// Runs a step of start-kitchen.bat ("window", "close", or none for the full
// start). Verbatim, because start's empty "" window title must reach cmd
// as-is; Node's own quoting would turn it into \"\". Started through
// `start` so the batch file is not a child of this process: "close" and the
// full start end this program's window, and taskkill /T would take the
// batch file with it. Through `cmd /c`, so its window closes when it's done:
// `start` on a batch file alone runs it in `cmd /k`, which stays open, and
// every update and watchdog reopen left one more window behind (client
// 2026-10-27). cmd /c strips the outer pair of ""..."".
function startBatch(step) {
  spawn("cmd.exe", ["/c", `start "" /min cmd /c ""${path.join(DIR, "start-kitchen.bat")}"${step ? ` ${step}` : ""}"`], {
    cwd: DIR,
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    windowsVerbatimArguments: true,
  }).unref();
}

function power(action, why) {
  const what = { close: "closed the board", restart: "restarted the PC", shutdown: "shut down the PC" }[action];
  if (!what) return { ok: false, message: "Unknown action." };
  // Test mode is how the board gets tried on other computers. Shutting one
  // of those down from a test board would be a nasty surprise.
  if (MOCK || DEV) return { ok: false, message: `${MOCK ? "Test mode" : "Development copy"}: this would have ${what}.` };
  if (process.platform !== "win32") return { ok: false, message: "The power menu only works on the Windows kitchen PC." };
  console.log(`${why ? `${why[0].toUpperCase()}${why.slice(1)}` : "Power menu"}: ${what} (${new Date().toLocaleTimeString()}).`);
  // Closed on purpose: the watchdog must not reopen it, even if the board
  // checks in once more before its window goes.
  if (action === "close") boardClosed = true;
  // Run after the reply has gone out, so the board hears back first.
  setTimeout(() => {
    const run = (cmd, args) => execFile(cmd, args, { windowsHide: true }, (err) => err && console.error(`Power menu: ${err.message}`));
    // The board window and this program, both: nothing is left running to
    // bring the board back until start-kitchen.bat is run.
    if (action === "close") startBatch("close");
    if (action === "restart") run("shutdown", ["/r", "/t", "0"]);
    if (action === "shutdown") run("shutdown", ["/s", "/t", "0"]);
  }, 300);
  return { ok: true };
}

// "Check for updates": fetch the branch this copy is on and compare. If
// anything is new, it's installed QUIETLY when it can be (client 2026-10-29:
// no closing the board window mid-service for a small update): git puts it
// in place here, and this program ends with RESTART_EXIT, which
// start-kitchen.bat's loop answers by starting it again at once. The board
// window stays open; its page carries on through the few seconds the program
// is away (Done taps are kept and sent when it's back) and reloads itself
// once nobody is using it, if the update changed it (lib/pages.js). The
// fronts do the same.
//
// The loud way, re-running start-kitchen.bat (pull, restart the program AND
// the window, the same as double-clicking it), is still used when the update
// changes the launch files themselves (LAUNCH_FILES: the running loop is that
// batch file), and on a copy that isn't on main (the batch file moves the
// old kitchen-board branch over, and leaves anyone's work branch alone).
const RESTART_EXIT = 75;
const repos = require("./repos");
// The launch files, as the board's repo names them (KDS split A7: found,
// not assumed to be under kitchen/).
const LAUNCH_FILES = ["start-kitchen.bat", "stop-board.ps1", "focus-board.ps1"].map(repos.inEngine);
function git(dir, args) {
  return new Promise((resolve, reject) =>
    execFile("git", ["-C", dir, ...args], { windowsHide: true, timeout: 30000 }, (err, out) =>
      err ? reject(err) : resolve(String(out).trim())
    )
  );
}

// opts.whenClear (Mitch 2026-12-14): found updates wait until nothing is on
// the kitchen board or the front page (isClear), then install by themselves,
// so an update can be queued mid-service instead of waited out. One already
// clear installs at once, as before. opts.now installs whatever is on.
//
// Every checkout the board runs from is checked (lib/repos.js): the board's
// own, and the home's when it is a checkout of its own (KDS split B).
async function checkUpdates(from, opts = {}) {
  // A development copy is updated with git by hand. Updating it from here
  // would pull over work in progress.
  if (DEV) return { ok: true, message: "Development copy: it doesn't update itself. Use git." };
  const t0 = Date.now();
  const secs = () => `${((Date.now() - t0) / 1000).toFixed(1)} s`;
  startlog.note(`update check from ${from || "the board"}`);
  const found = [];
  if (!repos.repos().length) return { ok: false, message: "This copy isn't a git checkout, so it can't update itself." };
  try {
    for (const r of repos.repos()) {
      const branch = await git(r.dir, ["rev-parse", "--abbrev-ref", "HEAD"]);
      await git(r.dir, ["fetch", "origin", branch]);
      const behind = Number(await git(r.dir, ["rev-list", "--count", `HEAD..origin/${branch}`]));
      found.push({ ...r, branch, behind });
    }
  } catch (err) {
    console.error(`Update check: ${err.message}`);
    startlog.note(`update check failed after ${secs()}: ${err.message.split(/\r?\n/)[0]}`);
    return { ok: false, message: "Couldn't check for updates. Is the internet up, and is git installed?" };
  }
  const news = found.filter((r) => r.behind);
  const where = (r) => (found.length > 1 ? `${r.name} (${r.branch})` : r.branch);
  startlog.note(`update check: ${found.map((r) => `${r.behind} new on ${where(r)}`).join(", ")}, asking GitHub took ${secs()}`);
  if (!news.length) return { ok: true, message: "The board is up to date." };
  const behind = news.reduce((t, r) => t + r.behind, 0);
  const n = `${behind} update${behind === 1 ? "" : "s"}`;
  const on = news.map(where).join(" and ");
  if (opts.whenClear && !opts.now && !isClear()) {
    queued = { at: new Date().toISOString(), from: from || "the board", n: behind };
    startlog.note(`update queued from ${queued.from}: ${n}, installs once the board is clear`);
    console.log(`Update: ${n} on ${on} queued from ${queued.from} (${new Date().toLocaleTimeString()}). Installs once the kitchen board and the front page are clear.`);
    return { ok: true, queued: true, message: `${n} found. It installs by itself once the kitchen board and the front page are clear: nothing to wait for. Cancel it from Check for updates.` };
  }
  queued = null;
  if (MOCK) return { ok: true, message: `Test mode: ${n} found. Run start-kitchen.bat to install them.` };
  if (process.platform !== "win32") return { ok: true, message: `${n} found. Run start-kitchen.bat to install them.` };
  const engine = news.find((r) => r.name === "board");
  let launch = [];
  if (engine) {
    try {
      const changed = (await git(engine.dir, ["diff", "--name-only", `HEAD..origin/${engine.branch}`])).split(/\r?\n/).filter(Boolean);
      launch = changed.filter((f) => LAUNCH_FILES.includes(f));
    } catch {
      launch = LAUNCH_FILES; // can't tell: the loud way, which always works
    }
  }
  // The home's checkout is put in place here either way: start-kitchen.bat
  // updates only the board's.
  const quietOnes = news.filter((r) => r.branch === "main" && (r.name !== "board" || !launch.length));
  try {
    for (const r of quietOnes) await git(r.dir, ["merge", "--ff-only", `origin/${r.branch}`]);
  } catch (err) {
    console.error(`Update: ${err.message}`);
    startlog.note(`quiet update failed after ${secs()}: ${err.message.split(/\r?\n/)[0]}`);
    return { ok: false, message: "Couldn't install the update. Nothing changed, and the board carries on as it was." };
  }
  if (quietOnes.length === news.length) {
    startlog.note(`quiet update: ${n} installed in ${secs()}, restarting the program only (the window stays)`);
    console.log(`Update: ${n} on ${on} installed. Restarting the program; the board window stays open.`);
    // Today's numbers written first, so the restart loses none of them.
    setTimeout(() => {
      try { require("./stats").recordHistoryNow(); } catch {}
      process.exit(RESTART_EXIT);
    }, 300);
    return { ok: true, restarting: true, quiet: true,
      message: `Installed ${n}. The board program restarts by itself in a few seconds. The screens stay up, catch up when it's back, and reload themselves once nobody's using them.` };
  }
  console.log(`Update check: ${n} on ${on}${launch.length ? `, including ${launch.join(", ")}` : ""}. Restarting through start-kitchen.bat.`);
  setTimeout(() => startBatch(), 300);
  return { ok: true, restarting: true, message: `Installing ${n}. The board will be back in about 10 seconds.` };
}

// Board watchdog. The board page asks for /api/tickets every second, and
// only the board on this PC can (it isn't open to the wifi). If it goes
// quiet, the board window has been navigated away or closed: a keyboard's
// Home or Back key took Chrome to another page, a tab crashed. So the
// program reopens it, through start-kitchen.bat's "window" step, the same
// launch the batch file does. Not before a board has been seen at all, not
// after Close on the power menu, and never in test mode or on a development
// copy. After a reopen it waits a while before trying again, so a PC that
// can't show the board (Chrome missing) isn't reopened in a loop.
const WATCHDOG_QUIET_MS = 30000;
const WATCHDOG_RETRY_MS = 120000;
let boardSeen = 0;
let boardClosed = false;
let boardReopened = 0;
// The board page asked for its tickets: it's on screen.
function boardCheckedIn() {
  boardSeen = Date.now();
}
const startWatchdog = () => setInterval(() => {
  if (MOCK || DEV || process.platform !== "win32" || !boardSeen || boardClosed) return;
  const now = Date.now();
  if (now - boardSeen < WATCHDOG_QUIET_MS || now - boardReopened < WATCHDOG_RETRY_MS) return;
  boardReopened = now;
  startlog.note("watchdog: the board stopped checking in, reopening it");
  console.log(`Watchdog: the board hasn't checked in for ${Math.round((now - boardSeen) / 1000)} s. Reopening it (${new Date().toLocaleTimeString()}).`);
  startBatch("window");
}, 5000).unref();

// The queued update (checkUpdates' whenClear): { at, from, n } or null. The
// screens show it ("Update waiting: installs when the board is clear").
let queued = null;
// Clear: no ticket on the kitchen board and no order on the front page.
function isClear() {
  const { snapshot, frontSnapshot } = require("./orders");
  return !snapshot().tickets.length && !frontSnapshot().orders.length;
}
const updateQueued = () => queued;
function cancelQueuedUpdate(from) {
  if (!queued) return { ok: true, message: "No update was waiting." };
  queued = null;
  startlog.note(`queued update canceled from ${from}`);
  console.log(`Update: the queued update was canceled from ${from} (${new Date().toLocaleTimeString()}).`);
  return { ok: true, message: "Canceled. The board stays as it is until Check for updates is pressed again." };
}
// Every 15 s: clear twice running (so an order just handed off with the
// next one about to show doesn't catch it between), then it installs. Fetched
// again then, so anything newer since comes too.
let clearChecks = 0;
let installing = false;
const startUpdateQueue = () => setInterval(async () => {
  if (!queued || installing) { clearChecks = 0; return; }
  clearChecks = isClear() ? clearChecks + 1 : 0;
  if (clearChecks < 2) return;
  installing = true;
  const from = queued.from;
  try {
    const r = await checkUpdates(`${from}, queued`, { now: true });
    if (!r.ok) console.error(`Queued update: ${r.message}`);
    if (!r.restarting) queued = null;
  } finally { installing = false; clearChecks = 0; }
}, 15000).unref();

module.exports = { power, checkUpdates, startWatchdog, boardCheckedIn, updateQueued, cancelQueuedUpdate, startUpdateQueue };
