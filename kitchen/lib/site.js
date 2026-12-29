// What the board asks of the website beside it (KDS split A5). The engine
// never reads outside its own folder and its home, so these go through the
// cafe's site-bridge module (cafe/site-bridge/site.js). Without one, json
// and lib throw and file is "": each caller has its own plain fallback.
let found;
function bridge() {
  if (found === undefined) {
    found = null;
    try {
      const f = require("./modules").fileOf("site-bridge", "site.js");
      if (f) found = require(f);
    } catch (err) {
      console.error(`The website bridge could not be loaded (${err.message}); carrying on without the website.`);
    }
  }
  return found;
}
const need = () => { const b = bridge(); if (!b) throw new Error("the website isn't beside the board"); return b; };

module.exports = {
  present: () => !!bridge() && bridge().present(),
  json: (name) => need().data(name),
  lib: (name) => need().lib(name),
  file: (rel) => (bridge() ? bridge().file(rel) : ""),
};
