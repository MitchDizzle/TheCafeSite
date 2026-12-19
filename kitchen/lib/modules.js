// The board's modules: a job that plugs into the core instead of the core
// naming it (KDS split, step A1). A module is a folder,
// kitchen/modules/<name>/, with module.js, its tests/, and for the front
// page front.css and front.js if it has a part there: served at
// /modules/<name>/front.css and front.js and put in the page after the
// core's own styles and scripts (front.js registers its Manage tile, band
// and job with window.Front). module.js exports (every field but name
// optional):
//
//   name          the folder's name: its Manage act and its key in /api/front
//   routes        [{ path, handle(body, url), pin, network }]: POSTs the core
//                 answers for it. The core reads the body and checks the
//                 Manage PIN first (pin: false skips it), and the front page
//                 on the wifi may reach it (network: false keeps it to this
//                 PC). handle returns the answer (or a promise of it).
//   snapshot()    its part of /api/front, as data.modules[name]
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
const { DIR, cfg } = require("./config");

const ROOT = path.join(DIR, "modules");

// The modules that are on, by name, without loading them (the front page's
// version reads their files at start, before the rest of lib/ is loaded).
function names() {
  let found = [];
  try {
    found = fs.readdirSync(ROOT, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, d.name, "module.js")))
      .map((d) => d.name).sort();
  } catch {}
  return Array.isArray(cfg.modules) ? found.filter((n) => cfg.modules.includes(n)) : found;
}

let loaded = null;
function all() {
  if (!loaded) {
    loaded = [];
    for (const name of names()) {
      try {
        loaded.push({ name, ...require(path.join(ROOT, name, "module.js")) });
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
const FRONT = ["front.css", "front.js"];
function frontFiles() {
  const out = [];
  for (const name of names()) {
    for (const f of FRONT) {
      const file = path.join(ROOT, name, f);
      if (fs.existsSync(file)) out.push({ url: `/modules/${name}/${f}`, file, css: f.endsWith(".css") });
    }
  }
  return out;
}

// /modules/<name>/<file> -> the file, if a module on lists it.
function staticFile(pathname) {
  const f = frontFiles().find((x) => x.url === pathname);
  return f ? f.file : null;
}

// The front page with the modules' styles and scripts put in.
function frontPage(html) {
  const files = frontFiles();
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

function snapshots() {
  const out = {};
  for (const mod of all()) {
    if (!mod.snapshot) continue;
    try { out[mod.name] = mod.snapshot(); } catch (err) { console.error(`Module ${mod.name}: ${err.message}`); }
  }
  return out;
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

const backupFiles = () => all().flatMap((m) => m.backupFiles || []);
const offsiteFiles = () => all().flatMap((m) => m.offsiteFiles || []);

module.exports = { names, all, frontFiles, staticFile, frontPage, routeFor, networkPaths, snapshots, start, checkLines, backupFiles, offsiteFiles };
