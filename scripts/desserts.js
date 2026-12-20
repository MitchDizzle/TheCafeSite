// Reads the desserts from Square, as the kitchen board's Manage -> Desserts
// has them, and writes src/_data/desserts.json for the dessert signs.
// `npm run desserts`; `npm run build` runs it first.
//
// It asks the kitchen board beside the website (`node <board>/cli.js
// desserts`, KDS split A7): kitchen/ in this checkout today, or the
// KitchenDisplaySystem clone beside it with its CafeKitchen home after the
// move. The board needs its Square token, which only the kitchen PC and
// the owner's own copy have. Without a board or a token (the GitHub
// deploy) it says so and leaves desserts.json as it was committed, so
// commit the file after it changes.
//
// Only what a sign needs is kept: names, prices, the options in each
// item's lists, and whether a kind is out (Square counts it at 0). How
// many are left, photos and Square's ids stay out of this public repo.
const fs = require("fs");
const path = require("path");

const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "src", "_data", "desserts.json");

// The board beside the website: its cli.js and the home to run it on.
function board() {
  const beside = [
    { cli: path.join(ROOT, "kitchen", "cli.js"), args: [] },
    { cli: path.join(ROOT, "..", "KitchenDisplaySystem", "cli.js"), args: ["--home", path.join(ROOT, "..", "CafeKitchen")] },
  ];
  return beside.find((b) => fs.existsSync(b.cli)) || null;
}

// Asks it. null when it has nothing to say (no token); throws when Square
// couldn't be read.
function ask(b) {
  try {
    return JSON.parse(execFileSync(process.execPath, [b.cli, "desserts", ...b.args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000, maxBuffer: 64 << 20 }));
  } catch (err) {
    if (err.status === 2) return null;
    throw new Error(String(err.stderr || err.message).trim().split(/\r?\n/).pop());
  }
}

// A kind's name on a sign: "Regular" (a dessert made from Manage ->
// Desserts has only that) is the item itself, one word is a flavor of it
// ("Pumpkin" -> "Pumpkin Cheesecake"), and more is already a name of its
// own ("Magic Bar").
function label(item, kind) {
  if (kind.trim().toLowerCase() === "regular") return item;
  return /\s/.test(kind.trim()) ? kind : `${kind} ${item}`;
}

async function main() {
  const b = board();
  if (!b) {
    console.log("Desserts: no kitchen board beside the website, so src/_data/desserts.json is left as committed.");
    return;
  }
  const answer = ask(b);
  if (!answer) {
    console.log("Desserts: no Square token here (the kitchen board's config.json), so src/_data/desserts.json is left as committed.");
    return;
  }
  const items = answer.items
    .filter((i) => !i.missing && i.pos !== false) // off the POS: not being sold
    .map((i) => ({
      name: i.name,
      price: i.price,
      kinds: i.kinds.map((k) => ({ name: label(i.name, k.name), ...(k.count === 0 ? { out: true } : {}) })),
      lists: i.lists
        .map((l) => ({ name: l.name, options: l.options.filter((o) => !o.off).map((o) => o.name) }))
        .filter((l) => l.options.length),
    }));
  // The fridge's drinks the board's dessert signs can carry (Mitch
  // 2026-11-23: the Starbucks Frappuccino and the juice), at Square's price,
  // for the colour counter sign (studio/sign-desserts.njk, Mitch 2026-12-01).
  const drinks = answer.drinks || [];

  const before = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
  const data = {
    _note: "Made by scripts/desserts.js (npm run desserts, and the start of npm run build) from Square's desserts, as the kitchen board's Manage -> Desserts has them. Don't edit it: change the desserts there, then run it again and commit this file. `out` is a kind Square counts at 0. Read by studio/sign-desserts-bw.njk, sign-desserts.njk and sign-dessert-bars-bw.njk. `drinks`: the fridge's drinks (the kitchen board's drinkItems), for sign-desserts.njk.",
    updated: before.updated,
    items,
    drinks,
  };
  // The date moves only when the desserts do, so a build that finds nothing
  // new leaves the file (and git) alone.
  if (JSON.stringify(before.items) !== JSON.stringify(items) || JSON.stringify(before.drinks || []) !== JSON.stringify(drinks)) {
    data.updated = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
    fs.writeFileSync(OUT, JSON.stringify(data, null, 2) + "\n");
    console.log(`Desserts: src/_data/desserts.json updated from Square (${items.length} items). Commit it.`);
  } else {
    console.log("Desserts: no change in Square.");
  }
}

// A failed read never stops a build: the signs use the file as it was.
main().catch((err) => {
  console.error(`Desserts: couldn't read Square (${err.message}); src/_data/desserts.json is left as it was.`);
});
