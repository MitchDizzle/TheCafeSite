// Manage -> Signs (cafe/signs/signs.js): the day's counter signs from the plan and
// test mode's stand-in for Square.
// Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../../../tests/board.js");
const { plan } = require("../../../lib/specials/plan");
const { localDate } = require("../../../lib/util");
const signs = require("../signs");

const today = localDate();
const day = (special, soup, more = {}) => ({ from: "site", items: { "Lunch Special": { today: special, prices: {} }, "Soup of the Day": { today: soup, prices: {} } }, ...more });

test("signs: five pages from the day's plan and Square's desserts", async () => {
  plan.swapSides = ["Potato Salad", "Coleslaw"];
  plan.soupSide = true;
  plan.includesDrink = true;
  plan.days[today] = day("Meatloaf", "Potato Cheese", { sides: ["Mashed Potatoes", "Corn"] });
  plan.extraSides[today] = ["Corn", "Twice Baked Potato Salad"];
  const r = await signs.buildSigns(today);
  assert.deepEqual(r.has, { today: true, sides: true, day: true, fridge: true, desserts: true, week: false, counter: false, post: false });
  assert.match(r.html, /comes with <strong>both<\/strong> sides/);
  assert.match(r.html, /Twice Baked Potato Salad <small class="ts-today">today only/);
  assert.doesNotMatch(r.html, /<li>Corn <small/, "the plate's own side isn't a today-only extra");
  assert.match(r.html, /Cup \$5\.00 &middot; Bowl \$7\.00/);
  assert.match(r.html, /Includes a drink/);
  plan.days[today].items["Lunch Special"].prices = { "": "10.00" };
  const priced = await signs.buildSigns(today);
  assert.equal((priced.html.match(/\$10\.00/g) || []).length, 3, "the plate's price on the one sign, the sides sign and the special & soup sign");
  assert.match(priced.html, /class="ts-price">\$10\.00/);
  assert.equal((r.html.match(/data-page="/g) || []).length - 8, 5, "five pages (and the eight rules that hide one)");
});

test("signs: the deli salad that changes is on the sides list, today only (Mitch 2026-12-15)", async () => {
  plan.swapSides = ["Potato Salad", "Coleslaw"];
  plan.soupSide = false;
  plan.extraSides[today] = [];
  plan.saladNow = "Tortellini Salad";
  plan.days[today] = day("Pot Roast", "Italian Wedding", { sides: ["Green Beans"] });
  const now = await signs.buildSigns(today);
  assert.match(now.html, /<li>Tortellini Salad <small class="ts-today">today only/);
  plan.days[today].items["Deli Salad of the Day"] = { today: "Cucumber Dill Salad", prices: {} };
  const typed = await signs.buildSigns(today);
  assert.match(typed.html, /<li>Cucumber Dill Salad <small class="ts-today">today only/, "the salad typed for the day wins");
  assert.doesNotMatch(typed.html, /Tortellini Salad/);
  plan.days[today].items["Deli Salad of the Day"] = { today: "", prices: {} };
  const out = await signs.buildSigns(today);
  assert.doesNotMatch(out.html, /Cucumber Dill Salad|Tortellini Salad/, "an empty box is sold out");
  plan.saladNow = "";
  delete plan.days[today].items["Deli Salad of the Day"];
});

test("signs: the special, sides & soup on one sign", async () => {
  plan.swapSides = ["Potato Salad", "Coleslaw"];
  plan.soupSide = true;
  plan.includesDrink = true;
  plan.extraSides[today] = [];
  plan.days[today] = day("Swiss Steak", "Taco Soup", { sides: ["Oven Browned Potatoes", "Green Beans"] });
  plan.days[today].items["Lunch Special"].prices = { "": "10.00" };
  let r = await signs.buildSigns(today, null, ["today"]);
  assert.deepEqual(r.made, ["today"]);
  assert.equal(r.has.today, true);
  assert.equal(r.has.sides, false);
  const page = r.html.slice(r.html.indexOf('data-page="today"'));
  assert.match(page, /td-head[^>]*>Today&rsquo;s Special/);
  assert.match(page, /ts-plate">Swiss Steak<\/p><p class="ts-price">\$10\.00<\/p><p class="ts-drink[^"]*">Includes a drink/);
  assert.match(page, /comes with <strong>both<\/strong> sides/);
  assert.match(page, /sw-choice td-swaps">.*<li>Potato Salad<\/li><li>Coleslaw<\/li><li>Cup of the day&rsquo;s soup<\/li>/s);
  assert.match(page, /td-soup-name ink-teal">Taco Soup<\/p>\s*<p class="td-sizes">Cup \$5\.00 &middot; Bowl \$7\.00/);
  // Soup only: no plate, no swaps, no rule.
  plan.days[today] = day("", "Chili");
  r = await signs.buildSigns(today, null, ["today"]);
  assert.equal(r.has.today, true);
  const soupOnly = r.html.slice(r.html.indexOf('data-page="today"'));
  assert.doesNotMatch(soupOnly, /td-head|td-swaps|td-soup--rule/);
  assert.match(r.html, /Chili/);
  delete plan.days[today];
});

test("signs: a pick of two sides, choice of side, and a plate with none", async () => {
  plan.extraSides[today] = [];
  plan.days[today] = day("Ham", "Chili", { sides: ["Tossed Salad or Cooked Broccoli"] });
  let r = await signs.buildSigns(today);
  assert.match(r.html, /comes with <strong>one<\/strong> side\. Pick from:/);
  assert.match(r.html, /ts-pick">Tossed Salad<\/p><p class="ts-or">or<\/p>/);
  plan.days[today] = day("Club Wrap", "Chili", { anySide: true });
  r = await signs.buildSigns(today);
  assert.match(r.html, /Comes with one side\. Pick from:/);
  assert.match(r.html, /Choice of side/);
  plan.days[today] = day("Lasagna", "Chili", { anySide: true, defaultSide: "Tossed Salad" });
  r = await signs.buildSigns(today);
  assert.match(r.html, /<p class="ts-one">comes with<\/p>/);
  assert.match(r.html, /ts-pick">Tossed Salad<\/p>/);
  assert.match(r.html, /Or swap it for any of these/);
  assert.doesNotMatch(r.html, /<li>Tossed Salad<\/li>/, "the default isn't in the swap list too");
  plan.days[today] = day("Macho Nachos", "Chili");
  r = await signs.buildSigns(today);
  assert.equal(r.has.sides, false);
  assert.match(r.notes.join(" "), /Macho Nachos has no sides/);
  assert.equal(r.has.today, true);
  assert.doesNotMatch(r.html.slice(r.html.indexOf('data-page="today"')), /class="sw-choice|comes with/, "a plate with no side lists none (Mitch 2026-12-22)");
  delete plan.days[today];
});

test("signs: the fridge follows Square, with ticks for today only", async () => {
  const items = [
    { name: "Cookies", price: 2, kinds: [{ name: "Triple Chocolate Chip (2)", count: 4 }], lists: [] },
    { name: "Cinnamon Roll", price: 2.5, kinds: [{ name: "Regular", count: 3 }], lists: [] },
    { name: "Cheesecake", price: 3.5, kinds: [{ name: "Plain", count: 0 }, { name: "Pumpkin", count: 6 }], lists: [{ name: "Sauce", options: [{ name: "Caramel" }, { name: "Chocolate" }] }] },
    { name: "Bread Pudding", price: 4, kinds: [{ name: "Regular", count: 0 }, { name: "Raisin", count: 2 }], lists: [] },
  ];
  let rows = signs.fridgeRows(items);
  assert.deepEqual(rows.map((r) => [r.name, r.on]), [["Bread Pudding", false], ["Raisin Bread Pudding", true], ["Plain Cheesecake", false], ["Pumpkin Cheesecake", true], ["Cinnamon Roll", false], ["Triple Chocolate Cookies (2)", true]],
    "dearest first; Square's 0 and the skipped Cinnamon Roll are off; the cookie has its sign name");
  assert.equal(rows[5].treat, true);
  signs.saveFridge(["Bread Pudding", "Plain Cheesecake"], rows);
  const kept = signs.fridgeSettings();
  assert.deepEqual([kept.show, kept.hide], [["Bread Pudding", "Plain Cheesecake"], ["Raisin Bread Pudding", "Pumpkin Cheesecake", "Triple Chocolate Chip (2)"]]);
  rows = signs.fridgeRows(items);
  assert.deepEqual(rows.filter((r) => r.on).map((r) => r.key), ["Bread Pudding", "Plain Cheesecake"]);
  const page = signs.fridgePage(rows);
  assert.match(page, /Sauce: Caramel or Chocolate/);
  assert.match(page, /dc-caution--small[\s\S]*Not self serve[\s\S]*Please do not open/, "the small caution panel at the foot");
  const tomorrow = signs.fridgeSettings("2999-01-01");
  assert.deepEqual([tomorrow.show, tomorrow.hide], [[], []], "the next day the ticks are gone and Square decides");
  assert.deepEqual(signs.fridgeRows(items, tomorrow).filter((r) => r.on).map((r) => r.key), ["Raisin Bread Pudding", "Pumpkin Cheesecake", "Triple Chocolate Chip (2)"]);
  signs.saveFridge(["Raisin Bread Pudding", "Pumpkin Cheesecake", "Triple Chocolate Chip (2)"], rows);
  assert.deepEqual([signs.fridgeSettings().show, signs.fridgeSettings().hide], [[], []], "ticks that agree with Square keep nothing");
});

test("signs: a fridge file from before day-only ticks follows Square and the new defaults", () => {
  const fs = require("fs");
  const path = require("path");
  const { DATA } = require("../../../lib/config");
  const file = path.join(DATA, "signs-mock.json");
  fs.writeFileSync(file, JSON.stringify({ skipItems: ["Cheesecake", "Cinnamon Roll", "Pecan Sticky Bun"], treats: ["Cookies", "Dessert Bar"], show: ["Lemon Layered Dessert"], hide: ["Carrot Cake"] }));
  const o = signs.fridgeSettings();
  assert.deepEqual([o.show, o.hide], [[], []], "old ticks with no day are dropped");
  assert.deepEqual(o.skipItems, ["Cinnamon Roll", "Pecan Sticky Bun"], "the old default skip list means the new default");
  assert.equal(o.caution, "Not self serve");
  fs.writeFileSync(file, JSON.stringify({ caution: "" }));
  assert.doesNotMatch(signs.fridgePage([{ name: "Carrot Cake", price: 3, lists: [], on: true, treat: false }]), /dc-caution/, "caution \"\" drops the panel");
  fs.rmSync(file, { force: true });
});

test("signs: the fridge's drinks are off until ticked, and a tick stays", async () => {
  const fs = require("fs");
  const path = require("path");
  const { DATA } = require("../../../lib/config");
  const file = path.join(DATA, "signs-mock.json");
  fs.rmSync(file, { force: true });
  const items = [{ name: "Carrot Cake", price: 3, kinds: [{ name: "Regular", count: 2 }], lists: [] }];
  const drinks = await signs.fridgeDrinks();
  assert.deepEqual(drinks.map((d) => d.name), ["Starbucks Frappuccino (Vanilla)", "Bottle Juice"], "both drinks, from test mode's Square");
  assert.equal(drinks[0].price, 3);
  let rows = signs.fridgeRows(items, signs.fridgeSettings(), drinks);
  assert.deepEqual(rows.filter((r) => r.on).map((r) => r.key), ["Carrot Cake"], "the drinks start off");
  signs.saveFridge(["Carrot Cake", "Starbucks Frappuccino (Vanilla)"], rows);
  const tomorrow = signs.fridgeSettings("2999-01-01");
  assert.deepEqual(tomorrow.drinks, ["Starbucks Frappuccino (Vanilla)"], "a drink's tick isn't for today only");
  rows = signs.fridgeRows(items, tomorrow, drinks);
  assert.deepEqual(rows.filter((r) => r.on).map((r) => r.key), ["Carrot Cake", "Starbucks Frappuccino (Vanilla)"]);
  assert.match(signs.fridgePage(rows, tomorrow), /fd-group-title">Drinks<\/h3>[\s\S]*Starbucks Frappuccino<[\s\S]*\$3\.00/, "under Drinks, by its short name, with Square's price");
  // The colour counter sign (Mitch 2026-12-01): the same rows, in colour,
  // no warning, the Frappuccino under Drinks.
  const colour = signs.fridgePage(rows, tomorrow, { colour: true });
  assert.match(colour, /class="canvas sign fd fd--colour" data-page="desserts"/);
  assert.match(colour, /fd-group-title ink-accent">Drinks<\/h3>[\s\S]*Starbucks Frappuccino<[\s\S]*ink-accent">\$3\.00/);
  assert.doesNotMatch(colour, /dc-caution|Not self serve/);
  assert.match(signs.fridgePage(rows, tomorrow), /Not self serve/, "the fridge's own keeps its warning");
  signs.saveFridge(["Carrot Cake"], rows);
  assert.deepEqual(signs.fridgeSettings().drinks, [], "unticked, it's off");
  assert.doesNotMatch(signs.fridgePage(signs.fridgeRows(items, signs.fridgeSettings(), drinks)), /Drinks/, "no drinks, no heading");
  fs.rmSync(file, { force: true });
});

test("signs: Square is read once and kept, until Refresh, the next day or the board's own write", async () => {
  const kept = require("../../../lib/square-cache");
  kept.forget();
  let reads = 0;
  const read = () => { reads++; return [reads]; };
  assert.deepEqual(await kept.cached("t", read), [1]);
  assert.deepEqual(await kept.cached("t", read), [1], "kept");
  assert.ok(kept.readAt(["t"]) <= Date.now());
  assert.deepEqual(await kept.cached("t", read, true), [2], "Refresh from Square reads again");
  await require("../../../lib/inventory").setCounts([{ id: "VAR-CC-Plain", count: 5 }]);
  assert.equal(kept.readAt(["t"]), null, "a write the board makes drops what was kept");
  assert.deepEqual(await kept.cached("t", read), [3]);
  let fails = true;
  await assert.rejects(kept.cached("u", () => { if (fails) throw new Error("no answer"); return "ok"; }));
  fails = false;
  assert.equal(await kept.cached("u", () => "ok"), "ok", "a failed read isn't kept");
  kept.forget();
  const r = await signs.buildSigns(today, null, ["fridge"]);
  assert.ok(r.squareAt, "the screen says when Square was read");
});

test("signs: only the pages asked for, and none just answers the days", async () => {
  plan.days[today] = day("Meatloaf", "Potato Cheese", { sides: ["Mashed Potatoes", "Corn"] });
  const none = await signs.buildSigns(today, null, []);
  assert.deepEqual(none.has, { today: false, sides: false, day: false, fridge: false, desserts: false, week: false, counter: false, post: false });
  assert.equal(none.html, "");
  assert.deepEqual(none.notes, []);
  assert.ok(none.days.includes(today));
  const one = await signs.buildSigns(today, null, ["day"]);
  assert.deepEqual(one.has, { today: false, sides: false, day: true, fridge: false, desserts: false, week: false, counter: false, post: false });
  assert.deepEqual(one.made, ["day"]);
  assert.equal((one.html.match(/data-page="/g) || []).length - 8, 1, "one page (and the eight rules that hide one)");
});

test("signs: a closed day makes no special signs, and the week's handout shows it", async () => {
  const next = new Date(); next.setHours(12, 0, 0, 0); next.setDate(next.getDate() + ((8 - next.getDay()) % 7 || 7));
  const mon = localDate(next);
  const thu = localDate(new Date(next.getTime() + 3 * 864e5));
  plan.price = 10;
  plan.days[mon] = day("Meatloaf", "Potato Cheese", { sides: ["Mashed Potatoes"], message: "Back after the holiday" });
  plan.days[thu] = { from: "front", items: {}, closed: "Thanksgiving", message: "Happy Thanksgiving!" };
  const shut = await signs.buildSigns(thu, null, ["sides", "day"]);
  assert.deepEqual(shut.has, { today: false, sides: false, day: false, fridge: false, desserts: false, week: false, counter: false, post: false });
  assert.match(shut.notes.join(" "), /Closed for Thanksgiving/);
  const r = await signs.buildSigns(today, null, ["week"], "next");
  assert.equal(r.has.week, true);
  assert.match(r.html, /Closed for Thanksgiving/);
  assert.match(r.html, /Happy Thanksgiving!/);
  assert.match(r.html, /Back after the holiday/);
  assert.equal((r.html.match(/This week&rsquo;s specials/g) || []).length, 2, "two copies on the page");
  assert.equal((r.html.match(/class="sw-qr"/g) || []).length, 2, "the menu's QR code on each");
  delete plan.days[mon]; delete plan.days[thu];
});

test("signs: the week's handout shows a day's price only when it isn't the usual, even before the usual is known", () => {
  const days = [
    { date: "2026-11-23", special: "Meatloaf", soup: "", price: 10, soupSizes: [] },
    { date: "2026-11-24", special: "Ribs", soup: "", price: 12, soupSizes: [] },
    { date: "2026-11-25", special: "Tacos", soup: "", price: 10, soupSizes: [] },
  ];
  const html = signs.weekPage(days, {});
  assert.equal((html.match(/sw-day-price/g) || []).length, 2, "only Ribs, on both copies");
  assert.match(html, /sw-day-price ink-accent">\$12/);
  // Square's prices are text ("10.00"), the website's usual price a number.
  const text = days.map((d) => ({ ...d, price: d.price.toFixed(2) }));
  assert.equal((signs.weekPage(text, { price: 10 }).match(/sw-day-price/g) || []).length, 2, "\"10.00\" is the usual $10");
  assert.equal((signs.weekPage(text, {}).match(/sw-day-price/g) || []).length, 2, "and so is the most common one");
});

test("signs: the week's colour counter sign and the Facebook post, with its caption", async () => {
  const next = new Date(); next.setHours(12, 0, 0, 0); next.setDate(next.getDate() + ((8 - next.getDay()) % 7 || 7));
  const mon = localDate(next);
  const tue = localDate(new Date(next.getTime() + 864e5));
  Object.assign(plan, { price: 10, includesDrink: true, soupSide: true, swapSides: ["Potato Salad", "Coleslaw"] });
  plan.days[mon] = day("Meatloaf", "Potato Cheese", { sides: ["Mashed Potatoes", "Corn"] });
  plan.days[tue] = day("BBQ Ribs", "Chili", { sides: ["Mac & Cheese"] });
  plan.days[tue].items["Lunch Special"].prices = { "": "12.00" };
  const r = await signs.buildSigns(today, null, ["counter", "post"], "next");
  assert.deepEqual(r.has, { today: false, sides: false, day: false, fridge: false, desserts: false, week: false, counter: true, post: true });
  const body = r.html.slice(r.html.indexOf("<body"));
  const counter = body.slice(body.indexOf('data-page="counter"') - 40, body.indexOf('data-page="post"'));
  assert.match(counter, /class="canvas sign" data-page="counter"/, "one whole page, in colour");
  assert.match(counter, /sign-title-ink/, "the logo without the teal box (inkLight)");
  assert.equal((counter.match(/This week&rsquo;s specials/g) || []).length, 1);
  assert.match(counter, /BBQ Ribs <span class="sw-day-price ink-accent">\$12/);
  assert.match(r.html, /wk-kicker">Lunch Specials/);
  assert.match(r.html, /BBQ Ribs <span class="wk-day-price">\$12/, "a day's own price beside its plate on the post");
  assert.doesNotMatch(r.html, /Meatloaf <span class="wk-day-price"/, "the usual price only at the head");
  assert.match(r.html, /wk-col-price wk-col-price--special">\$10, drink included/);
  assert.match(r.html, /<li>Cup of the day&rsquo;s soup<\/li>/);
  assert.match(r.html, /\(913\) 547-9994/, "the phone from the website's site.json");
  assert.match(r.caption, /^Lunch specials at The Café in Leavenworth, KS, /);
  assert.match(r.caption, /Tuesday: BBQ Ribs with Mac & Cheese · Soup: Chili \(\$12\)/);
  assert.match(r.caption, /Monday: Meatloaf with Mashed Potatoes and Corn · Soup: Potato Cheese\n/, "no price on a usual day");
  assert.match(r.caption, /Sides \(pick one[^\n]*Potato Salad, Coleslaw, or a cup of the day's soup/);
  // The website's closed days (site.json) that week are on both, as on its own sign and post.
  const site = require("../../site-bridge/site").data("site.json");
  const week = Array.from({ length: 5 }, (_, i) => localDate(new Date(next.getTime() + i * 864e5)));
  for (const c of (site.closedDays || []).filter((c) => week.includes(c.date))) {
    assert.equal((r.html.match(new RegExp(`Closed for ${c.name}`, "g")) || []).length, 2, `${c.name} on the sign and the post`);
  }
  delete plan.days[mon]; delete plan.days[tue];
});

test("signs: New Year's week wears fireworks in place of the Christmas lights (Mitch 2026-12-28)", () => {
  const sign = (date) => signs.counterPage([{ date, special: "Meatloaf", soup: "Chili" }]);
  assert.match(sign("2026-12-28"), /sign-xmas--ny/);
  assert.match(sign("2026-12-21"), /class="sign-xmas"/);
  // Winter weeks go with the post: snow, icicles, or nothing (Mitch 2026-12-30).
  assert.match(sign("2027-01-04"), /sign-xmas--snow/);
  assert.match(sign("2027-01-11"), /sign-xmas--ice/);
  assert.match(sign("2027-01-11"), /<header class="sign-title-ink">.*class="sign-ice"/s, "icicles on the bar under the logo");
  assert.doesNotMatch(sign("2027-01-04"), /class="sign-ice"/);
  assert.doesNotMatch(sign("2027-10-04"), /sign-xmas/);
});

test("signs: the Signs page names the counter sign's look for this week and next (Mitch 2026-12-30)", async () => {
  assert.deepEqual(signs.signLooks("2026-12-30"), { this: "New Year's fireworks", next: "Blue snow" });
  assert.deepEqual(signs.signLooks("2027-01-06"), { this: "Blue snow", next: "Ice and icicles, with snow" });
  assert.deepEqual(signs.signLooks("2027-10-06"), { this: "", next: "" });
  const r = await signs.buildSigns(today, null, []);
  assert.deepEqual(Object.keys(r.looks), ["this", "next"]);
});

// Starts a real Chrome (about a second, most of the whole run), so only
// when asked: KITCHEN_CHROME_TEST=1 npm test. The post's markup and caption
// are checked above without it.
const chrome = process.env.KITCHEN_CHROME_TEST === "1" && require("../../../lib/report-mail").chromePath();
test("signs: the post's picture is 1080 x 1350", { skip: !chrome && "starts Chrome: set KITCHEN_CHROME_TEST=1", timeout: 90000 }, async () => {
  const next = new Date(); next.setHours(12, 0, 0, 0); next.setDate(next.getDate() + ((8 - next.getDay()) % 7 || 7));
  const mon = localDate(next);
  plan.days[mon] = day("Meatloaf", "Potato Cheese", { sides: ["Mashed Potatoes", "Corn"] });
  const r = await signs.postPicture("next");
  assert.equal(r.ok, true, r.message);
  const png = Buffer.from(r.png.split(",")[1], "base64");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350]);
  assert.equal(r.file, `weekly-specials-${mon}.png`);
  assert.match(r.caption, /Meatloaf/);
  delete plan.days[mon];
});

test("signs: a cookie that doesn't say so gets Cookie on the end (Mitch 2026-12-15)", () => {
  const items = [{ name: "Homemade Cookies", price: 1.75, kinds: [{ name: "Snicker Doodle", count: 5 }, { name: "Snicker Doodle (2)", count: 5 }, { name: "Triple Chocolate Chip (2)", count: 5 }, { name: "Sugar Cookie", count: 5 }] },
    { name: "Pie", price: 3.5, kinds: [{ name: "Banana Pie", count: 2 }] }];
  const names = signs.fridgeRows(items, { ...signs.fridgeSettings(), show: [], hide: [] }).map((r) => r.name);
  assert.deepEqual(names, ["Banana Pie", "Snicker Doodle Cookie", "Snicker Doodle Cookies (2)", "Triple Chocolate Cookies (2)", "Sugar Cookie"]);
});

test("signs: a sign name typed in Desserts wins; blank goes back to the sign's own (Mitch 2026-12-15)", () => {
  const items = () => [{ name: "Homemade Cookies", price: 1.75, kinds: [{ name: "Snicker Doodle (2)", count: 5 }, { name: "Triple Chocolate Chip (2)", count: 5 }] }];
  const shown = signs.withSignSettings(items());
  assert.deepEqual(shown[0].kinds.map((k) => [k.sign, k.signAuto]), [["", "Snicker Doodle Cookies (2)"], ["Triple Chocolate Cookies (2)", "Triple Chocolate Chip Cookies (2)"]]);
  signs.saveSignSettings({ names: [{ item: "Homemade Cookies", kind: "Snicker Doodle (2)", name: "Snickerdoodles (2)" }, { item: "Homemade Cookies", kind: "Triple Chocolate Chip (2)", name: "" }] });
  const rows = (o = signs.fridgeSettings()) => signs.fridgeRows(items(), { ...o, show: [], hide: [] }).map((r) => r.name);
  assert.deepEqual(rows(), ["Snickerdoodles (2)", "Triple Chocolate Chip Cookies (2)"], "typed wins; blank clears even a default name");
  signs.saveSignSettings({ names: [{ item: "Homemade Cookies", kind: "Snicker Doodle (2)", name: "" }, { item: "Homemade Cookies", kind: "Triple Chocolate Chip (2)", name: "Triple Chocolate Cookies (2)" }] });
  assert.deepEqual(rows(), ["Snicker Doodle Cookies (2)", "Triple Chocolate Cookies (2)"]);
  assert.equal(signs.fridgeSettings().names["M&M Brown Butter Chocolate Chip (2)"], "M&M Cookies (2)", "the other defaults are still there");
});

test("signs: Cinnamon Roll is a treat; the Treat tick in Desserts adds and takes one off (Mitch 2026-12-15)", () => {
  const items = () => [{ name: "Cinnamon Roll", price: 2.5, kinds: [{ name: "Regular", count: 4 }] }, { name: "Pie", price: 3.5, kinds: [{ name: "Banana Pie", count: 2 }] }];
  assert.deepEqual(signs.withSignSettings(items()).map((i) => i.treat), [true, false]);
  signs.saveSignSettings({ treats: [{ item: "Pie", on: true }, { item: "Cinnamon Roll", on: false }] });
  assert.deepEqual(signs.withSignSettings(items()).map((i) => i.treat), [false, true]);
  const rows = signs.fridgeRows(items(), { ...signs.fridgeSettings(), show: ["Cinnamon Roll"], hide: [] });
  assert.deepEqual(rows.map((r) => [r.name, r.treat]), [["Banana Pie", true], ["Cinnamon Roll", false]]);
  signs.saveSignSettings({ treats: [{ item: "Pie", on: false }, { item: "Cinnamon Roll", on: true }] });
  assert.deepEqual(signs.fridgeSettings().treats, ["Cookies", "Homemade Cookies", "Specialty Cookies", "Dessert Bar", "Cinnamon Roll"], "back to the default");
});

test("signs: a dessert off the POS is left off the fridge sign", () => {
  const { fridgeRows } = signs;
  const rows = fridgeRows([
    { name: "Cream Puffs", price: 3, pos: false, kinds: [{ name: "Regular", count: 4 }], lists: [] },
    { name: "Dessert Bar", price: 1.5, pos: true, kinds: [{ name: "Magic Bar", count: null }], lists: [] },
  ], { skipItems: [], treats: [], names: {}, show: [], hide: [] });
  assert.deepEqual(rows.map((r) => r.name), ["Magic Bar"]);
});

// Moved from tests/outside.test.js (KDS split A8): it needs cafe\.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const KITCHEN = path.join(__dirname, "..", "..", "..");

test("without the website beside it, the board still starts and Signs says so", () => {
  const empty = fs.mkdtempSync(path.join(require("os").tmpdir(), "kitchen-nosite-"));
  try {
    const out = execFileSync(process.execPath, ["-e", `
      require(${JSON.stringify(path.join(KITCHEN, "tests", "board.js"))});
      const site = require(${JSON.stringify(path.join(KITCHEN, "lib", "site.js"))});
      const signs = require(${JSON.stringify(path.join(__dirname, "..", "module.js"))});
      Promise.resolve(signs.routes[0].handle({})).then((r) => { console.log(JSON.stringify({ present: site.present(), r })); process.exit(0); });
    `], { env: { ...process.env, KITCHEN_SITE: empty }, encoding: "utf8", timeout: 30000 });
    const { present, r } = JSON.parse(out.trim().split("\n").pop());
    assert.equal(present, false);
    assert.equal(r.ok, false);
    assert.match(r.message, /website isn't beside the board/);
  } finally {
    fs.rmSync(empty, { recursive: true, force: true });
  }
});
