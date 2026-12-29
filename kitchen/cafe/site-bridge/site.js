// The one door from the kitchen board to the website beside it (KDS split
// A5). The board's own code never reads outside the kitchen folder and its
// home; whatever it wants from TheCafeSite (site.json, the website's
// wording rules, its pictures and styles) it asks lib/site.js, which asks
// this module. Without it (another business, or `modules` in config.json
// leaving it off) every answer is "not here" and each caller keeps its own
// plain fallback, as it did for a board copied without the website.
//
// The website is the folder above kitchen\ today. After the move (KDS split
// B) it is the TheCafeSite clone beside CafeKitchen; KITCHEN_SITE names it
// if it is anywhere else.
const fs = require("fs");
const path = require("path");

const SITE = process.env.KITCHEN_SITE || path.join(__dirname, "..", "..", "..");
const SRC = path.join(SITE, "src");

// Whether the website is beside the board at all.
const present = () => fs.existsSync(path.join(SRC, "_data", "site.json"));

// src/_data/<name>, parsed. Throws when it isn't there or doesn't parse:
// the callers have their fallbacks in a catch.
const data = (name) => JSON.parse(fs.readFileSync(path.join(SRC, "_data", name), "utf8"));

// src/_lib/<name>: the website's own rules (spelling, the specials'
// wording). Throws when it isn't there.
const lib = (name) => require(path.join(SRC, "_lib", name));

// A file of the website by its address under src/ ("assets/photos/x.jpg",
// as photos.json gives it).
const file = (rel) => path.join(SRC, ...String(rel).split("/").filter(Boolean));

// src/assets/<name> as text (the wordmark, the menu QR code).
const asset = (name) => fs.readFileSync(path.join(SRC, "assets", name), "utf8");

// The studio pieces Signs draws with. Kept together because they may move
// to their own repo (CafeWork STUDIO-SPLIT.md); then only these change.
const studio = {
  lib: (name) => require(path.join(SRC, "_lib", name)), // dessert-name.js, sign-festive.js
  piece: (name) => require(path.join(SRC, "studio", name)), // fb-weekly-specials.11tydata.js
  css: () => ["tokens.css", path.join("studio", "piece.css"), path.join("studio", "sign.css"), path.join("studio", "fb-weekly-specials.css")]
    .map((f) => fs.readFileSync(path.join(SRC, "assets", "css", f), "utf8")).join("\n"),
};

module.exports = { SITE, present, data, lib, file, asset, studio };
