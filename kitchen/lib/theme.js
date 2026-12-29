// The theme (KDS split A4): the screens' colours and fonts (theme.css,
// fonts.css), the wordmark (wordmark.svg) and the home-screen icons
// (icon-180/192/512.png). The engine's are in kitchen/theme/ (The Café's,
// until the split); a home's theme\ (lib/data.js) replaces any of them,
// file by file. Served at /theme/<file>; the icons and the wordmark also at
// their old addresses (lib/routes.js APP_FILES).
const fs = require("fs");
const path = require("path");
const { DIR, HOME, cfg } = require("./config");

const FOLDERS = [...new Set([path.join(HOME, "theme"), path.join(DIR, "theme")])];
// Only these kinds of file, by plain name: never a path from the address.
const SERVED = /^[\w-]+\.(css|svg|png|woff2?)$/;
const TYPES = { css: "text/css; charset=utf-8", svg: "image/svg+xml", png: "image/png", woff: "font/woff", woff2: "font/woff2" };

// The wordmark is the business's own: a home without one shows its
// businessName as words in the bars (and Photo post draws none), never the
// engine's.
const HOME_ONLY = new Set(["wordmark.svg"]);

// The file's path, the home's first, or null.
function themeFile(name) {
  if (!SERVED.test(name)) return null;
  for (const dir of HOME_ONLY.has(name) ? FOLDERS.slice(0, 1) : FOLDERS) {
    const f = path.join(dir, name);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

const typeOf = (name) => TYPES[name.split(".").pop()];

// The business's name in a page: {{businessName}} in board.html,
// front.html and today.html (config.json businessName), made safe for HTML
// and for the pages' scripts that put it in an attribute.
const esc = (s) => String(s).replace(/[&<>"'$]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "$": "&#36;" })[c]);
const fillPage = (html) => html.replace(/\{\{businessName\}\}/g, esc(cfg.businessName));

module.exports = { themeFile, typeOf, fillPage, FOLDERS };
