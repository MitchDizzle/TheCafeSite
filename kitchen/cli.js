#!/usr/bin/env node
// The board's one command for other programs (KDS split A7, K0-5), so they
// ask the board instead of loading its code:
//
//   node cli.js desserts [--home <folder>]
//
// Prints JSON on stdout: { items, drinks }: the desserts in Square as
// Manage -> Desserts has them (modules/desserts), and the fridge's drinks
// when the Signs module is on. Exit 2 when this board has no Square token
// (nothing to read), 1 when Square couldn't be read; the reason goes to
// stderr. The website's scripts/desserts.js uses it.
//
// Runs as a development copy (KITCHEN_DEV): it never acts like the kitchen
// PC, and it only reads.
process.env.KITCHEN_DEV = "1";
// The board's own messages go to stderr, so stdout is only the answer.
console.log = (...a) => console.error(...a);

// No config.json at all: nothing to read (lib/config.js would stop the
// program with its own message).
function needConfig() {
  const { HOME } = require("./lib/data");
  const file = process.env.KITCHEN_CONFIG || require("path").join(HOME, "config.json");
  if (!process.env.KITCHEN_MOCK && !require("fs").existsSync(file)) {
    console.error("No config.json for this board, so no Square token.");
    process.exit(2);
  }
}

async function desserts() {
  needConfig();
  const { cfg, MOCK } = require("./lib/config");
  if (!cfg.accessToken && !MOCK) {
    console.error("No Square token in this board's config.json.");
    process.exit(2);
  }
  const modules = require("./lib/modules");
  const file = modules.fileOf("desserts", "desserts.js");
  if (!file) {
    console.error("The Desserts module is off on this board.");
    process.exit(2);
  }
  const items = await require(file).dessertItems();
  let drinks = [];
  const signs = modules.fileOf("signs", "signs.js");
  if (signs) {
    try { drinks = await require(signs).fridgeDrinks(); } catch (err) { console.error(`The fridge's drinks couldn't be read (${err.message}).`); }
  }
  return { items, drinks };
}

const COMMANDS = { desserts };

const name = process.argv[2];
if (!COMMANDS[name]) {
  console.error(`Commands: ${Object.keys(COMMANDS).join(", ")}`);
  process.exit(64);
}
COMMANDS[name]().then(
  (answer) => { process.stdout.write(JSON.stringify(answer)); process.exit(0); },
  (err) => { console.error(err.message); process.exit(1); }
);
