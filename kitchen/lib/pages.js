// Each screen's version: a hash of its page and the files it loads from this
// program (kitchen.css, front/*.js). Sent with the screen's data, so an open
// screen sees when an update changed it and reloads itself once nobody is
// using it (client 2026-10-29: an update shouldn't close the board window).
// Worked out once, at start: the files only change with an update, and an
// update restarts this program.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DIR, cfg } = require("./config");
const { themeFile } = require("./theme");

function versionOf(page) {
  const hash = crypto.createHash("sha1");
  try {
    const html = fs.readFileSync(path.join(DIR, page), "utf8");
    hash.update(html).update(String(cfg.businessName));
    // Its own stylesheets and scripts: href="/kitchen.css", src="/front/x.js",
    // and the theme's (lib/theme.js), the home's if it has them.
    for (const [, url] of html.matchAll(/(?:href|src)="\/([\w./-]+\.(?:css|js))"/g)) {
      const file = url.startsWith("theme/") ? themeFile(url.slice(6)) : path.join(DIR, url);
      try { hash.update(fs.readFileSync(file)); } catch {}
    }
  } catch {}
  return hash.digest("hex").slice(0, 12);
}

// The front page's also takes in the modules' front.css and front.js, and
// the board's their board.css and board.js (lib/modules.js), which the page
// is served with.
function withModules(page, part) {
  const hash = crypto.createHash("sha1").update(versionOf(page));
  for (const f of require("./modules").frontFiles(part)) {
    try { hash.update(f.url).update(fs.readFileSync(f.file)); } catch {}
  }
  return hash.digest("hex").slice(0, 12);
}

const pageVersions = { board: withModules("board.html", "board"), front: withModules("front.html", "front") };

module.exports = { pageVersions };
