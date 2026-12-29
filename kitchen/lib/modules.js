// The board's modules: a job that plugs into the core instead of the core
// naming it (KDS split, step A1). A module is a folder,
// kitchen/modules/<name>/ or modules\<name>\ in the home (lib/data.js),
// with module.js, its tests/, and front.css and
// front.js if it has a part on the front page, today.css and today.js on
// Today's report, board.css and board.js on the kitchen board: served at /modules/<name>/<file> and put in the page
// after the core's own styles and scripts. front.js registers its Manage
// tile, its line at the top and its job with window.Front; today.js its
// card with window.Today; board.js its button with window.Board. module.js exports (every field but name
// optional):
//
//   name          the folder's name: its Manage act and its key in /api/front
//   routes        [{ path, handle(body, url), pin, network }]: POSTs the core
//                 answers for it. The core reads the body and checks the
//                 Manage PIN first (pin: false skips it), and the front page
//                 on the wifi may reach it (network: false keeps it to this
//                 PC). handle returns the answer (or a promise of it), sent
//                 as JSON; reply(status, body) for another status.
//   snapshot()    its part of /api/front, as data.modules[name] (the front
//                 page and Today's report both read it)
//   board()       its part of /api/tickets, as data.modules[name]: read every
//                 second, so only what the kitchen board shows
//   report(dates) its part of the printed and emailed report, as
//                 reportParts(dates)[name]
//   orders(real)  after each check of Square, the real orders seen (not
//                 test or demo ones)
//   start()       its timers, run once when the board starts
//   checkLine()   a line for /check
//   backupFiles   its files in data\ the nightly backup copies (this PC,
//                 backupDir)
//   offsiteFiles  those of them that may go to the GitHub backup
//
// config.json's "modules" lists the ones that are on; without it, every
// module in the folder is.
const fs = require("fs");
const path = require("path");
const { DIR, HOME, cfg } = require("./config");

// The engine's modules\, then the home's (KDS split A3): a home module with
// an engine module's name is used instead of it. The kitchen folder's own
// home keeps its modules in cafe\ (KDS split A5: Signs and the website
// bridge, The Cafe's own, which move to the CafeKitchen repo in B); a home
// given with --home keeps them in its modules\.
const HOME_MODULES = HOME === DIR ? path.join(DIR, "cafe") : path.join(HOME, "modules");
const ROOTS = [path.join(DIR, "modules"), HOME_MODULES];

// Every module present: name -> its folder.
function present() {
  const found = new Map();
  for (const root of ROOTS) {
    try {
      for (const d of fs.readdirSync(root, { withFileTypes: true })) {
        if (d.isDirectory() && fs.existsSync(path.join(root, d.name, "module.js"))) found.set(d.name, path.join(root, d.name));
      }
    } catch {}
  }
  return found;
}

// The modules that are on, by name, without loading them (the front page's
// version reads their files at start, before the rest of lib/ is loaded).
function names() {
  const found = [...present().keys()].sort();
  return Array.isArray(cfg.modules) ? found.filter((n) => cfg.modules.includes(n)) : found;
}
const folderOf = (name) => present().get(name);
// A file of a module that is on, or null: lib/site.js finds the website
// bridge with it, and a module can use another's this way.
const fileOf = (name, file) => (names().includes(name) ? path.join(folderOf(name), file) : null);

let loaded = null;
function all() {
  if (!loaded) {
    loaded = [];
    for (const name of names()) {
      try {
        loaded.push({ name, ...require(path.join(folderOf(name), "module.js")) });
      } catch (err) {
        console.error(`Module ${name} could not be loaded (${err.message}); the board carries on without it.`);
      }
    }
  }
  return loaded;
}

// The front page's files: { url, file, css } in load order. Found by name,
// without loading module.js, so the front page's version (lib/pages.js) can
// be worked out before the rest of lib/ is loaded.
const PAGE_FILES = { front: ["front.css", "front.js"], today: ["today.css", "today.js"], board: ["board.css", "board.js"] };
function frontFiles(page = "front") {
  const out = [];
  for (const name of names()) {
    for (const f of PAGE_FILES[page]) {
      const file = path.join(folderOf(name), f);
      if (fs.existsSync(file)) out.push({ url: `/modules/${name}/${f}`, file, css: f.endsWith(".css") });
    }
  }
  return out;
}

// /modules/<name>/<file> -> the file, if a module that's on has it.
function staticFile(pathname) {
  const f = [...frontFiles("front"), ...frontFiles("today"), ...frontFiles("board")].find((x) => x.url === pathname);
  return f ? f.file : null;
}

// A page (front, today or board) with the modules' styles and scripts put in.
function frontPage(html, page = "front") {
  const files = frontFiles(page);
  const links = files.filter((f) => f.css).map((f) => `<link rel="stylesheet" href="${f.url}">`).join("\n");
  const scripts = files.filter((f) => !f.css).map((f) => `<script src="${f.url}"></script>`).join("\n");
  return html.replace("<!-- module styles -->", links).replace("<!-- module scripts -->", scripts);
}

function routeFor(pathname) {
  for (const mod of all()) {
    const r = (mod.routes || []).find((x) => x.path === pathname);
    if (r) return { pin: r.pin !== false, network: r.network !== false, handle: r.handle, module: mod.name };
  }
  return null;
}

const networkPaths = () => all().flatMap((m) => (m.routes || []).filter((r) => r.network !== false).map((r) => r.path));

// part: "snapshot" (the front page and Today) or "board".
function snapshots(part = "snapshot") {
  const out = {};
  for (const mod of all()) {
    if (!mod[part]) continue;
    try { out[mod.name] = mod[part](); } catch (err) { console.error(`Module ${mod.name}: ${err.message}`); }
  }
  return out;
}

function orders(real) {
  for (const mod of all()) {
    if (!mod.orders) continue;
    try { mod.orders(real); } catch (err) { console.error(`Module ${mod.name}: ${err.message}`); }
  }
}

function start() {
  for (const mod of all()) {
    if (!mod.start) continue;
    try { mod.start(); } catch (err) { console.error(`Module ${mod.name} did not start (${err.message}).`); }
  }
}

const checkLines = () => all().filter((m) => m.checkLine).map((m) => {
  try { return m.checkLine(); } catch (err) { return `${m.name}: ${err.message}`; }
}).filter(Boolean);

function reportParts(dates) {
  const out = {};
  for (const mod of all()) {
    if (!mod.report) continue;
    try { out[mod.name] = mod.report(dates); } catch (err) { console.error(`Module ${mod.name}: ${err.message}`); }
  }
  return out;
}

// A route's answer with a status of its own (400 for a bad request).
const REPLY = Symbol("reply");
const reply = (status, body) => ({ [REPLY]: true, status, body });
const isReply = (x) => !!(x && x[REPLY]);

const backupFiles = () => all().flatMap((m) => m.backupFiles || []);
const offsiteFiles = () => all().flatMap((m) => m.offsiteFiles || []);

module.exports = { names, all, fileOf, frontFiles, staticFile, frontPage, routeFor, networkPaths, snapshots, reportParts, orders, start, checkLines, backupFiles, offsiteFiles, reply, isReply };
