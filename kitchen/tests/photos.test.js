// The specials' photos: every photo the board can use (the website's
// photos.json beside it, and Photo post's), and a photo picked for a day in
// Specials, which goes on the item that day instead of the dish's own.
// Run: node --test kitchen/tests/
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { plan } = require("./board.js");
const { allPhotos, photoFile, dayPhotos } = require("../lib/specials/photos");
const { savePlanDays } = require("../lib/specials/plan");
const { localDate } = require("../lib/util");
// Tests of what comes from the website beside the board (the cafe's) are
// skipped on a board without it (KDS split A8: tests/alone.test.js).
const WEB = { skip: !require("../lib/site").present() && "the website isn't beside the board" };

const today = localDate();
const tomorrow = localDate(new Date(Date.now() + 864e5));
const ids = () => new Set(allPhotos().map((p) => p.id));
const ribs = () => allPhotos().find((p) => p.title === "BBQ Ribs");
const day = (special) => ({ from: "site", items: { "Lunch Special": { today: special, prices: {} } } });

test("the website's photos are listed, with an id and where they are", WEB, () => {
  const p = ribs();
  assert.ok(p, "BBQ Ribs is in src/_data/photos.json");
  assert.equal(p.from, "website");
  assert.equal(p.id, "/assets/photos/bbq-ribs.jpg");
  assert.ok(photoFile(p.id).bytes.length > 0);
  assert.equal(photoFile("../config.json"), null);
});

test("a dish's own photo is the usual", WEB, () => {
  plan.photoPick = {};
  assert.match(dayPhotos(today, day("BBQ Ribs"))["Lunch Special"], /bbq-ribs\.jpg$/);
});

test("a photo picked for the day wins, and none means none", WEB, () => {
  const lasagna = allPhotos().find((p) => p.id !== ribs().id);
  savePlanDays({}, {}, { [today]: { "Lunch Special": lasagna.id } }, ids());
  assert.equal(dayPhotos(today, day("BBQ Ribs"))["Lunch Special"].endsWith(lasagna.id.split("/").pop()), true);
  savePlanDays({}, {}, { [today]: { "Lunch Special": "none" } }, ids());
  assert.equal(dayPhotos(today, day("BBQ Ribs"))["Lunch Special"], null);
  savePlanDays({}, {}, { [today]: { "Lunch Special": "" } }, ids());
  assert.equal(plan.photoPick[today], undefined);
  assert.match(dayPhotos(today, day("BBQ Ribs"))["Lunch Special"], /bbq-ribs\.jpg$/);
});

test("a pick doesn't make a website day the front's", WEB, () => {
  plan.days[tomorrow] = day("BBQ Ribs");
  savePlanDays({}, {}, { [tomorrow]: { "Lunch Special": ribs().id } }, ids());
  assert.equal(plan.days[tomorrow].from, "site");
  assert.equal(plan.photoPick[tomorrow]["Lunch Special"], ribs().id);
});

test("a photo that isn't kept, or an item not on the list, is refused", () => {
  assert.throws(() => savePlanDays({}, {}, { [tomorrow]: { "Lunch Special": "/assets/photos/nope.jpg" } }, ids()), /isn't on the kitchen PC/);
  assert.throws(() => savePlanDays({}, {}, { [tomorrow]: { "Pancakes": "none" } }, ids()), /isn't on the specials list/);
});

test("a photo moved to the website is the same photo, so Square doesn't get it again", () => {
  const { samePhoto } = require("../lib/specials/photos");
  const fs = require("fs"), os = require("os"), path = require("path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kitchen-photo-"));
  const pc = path.join(dir, "2026-10-12-fried-potatoes.jpg");
  const site = path.join(dir, "fried-potatoes.jpg");
  const other = path.join(dir, "fried-potatoes-2.jpg");
  fs.writeFileSync(pc, "the same picture");
  fs.writeFileSync(site, "the same picture");
  fs.writeFileSync(other, "a new picture");
  assert.equal(samePhoto(pc, pc), true);
  assert.equal(samePhoto(pc, site), true);
  assert.equal(samePhoto(pc, other), false);
  assert.equal(samePhoto(path.join(dir, "gone.jpg"), site), false);
  assert.equal(samePhoto(undefined, site), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a new photo of a dish shows first, then they take turns (Mitch 2026-12-29)", () => {
  const fs = require("fs"), path = require("path");
  const { PHOTO_DIR } = require("../lib/kept-photos");
  const { savePhotoPost } = require("../modules/photo-post/photo-post");
  const index = path.join(PHOTO_DIR, "photos.json");
  const before = fs.existsSync(index) ? fs.readFileSync(index) : null;
  const jpeg = "data:image/jpeg;base64,AAAA";
  const made = [];
  const take = () => { const f = savePhotoPost({ photo: jpeg, post: jpeg, meta: { title: "Test Ribs Zz", special: true } }); made.push(f); return f; };
  const shown = (date) => path.basename(dayPhotos(date, day("Test Ribs Zz"))["Lunch Special"]);
  plan.photoPick = {};
  try {
    const first = take();
    assert.equal(shown(today), first);
    const retake = take();
    assert.equal(shown(today), retake); // the same day, straight away
    assert.equal(shown(today), retake);
    assert.equal(shown(tomorrow), first); // then turns
    // One saved before new names, under the earlier photo's address.
    const old = JSON.parse(fs.readFileSync(index, "utf8"));
    fs.copyFileSync(path.join(PHOTO_DIR, first), path.join(PHOTO_DIR, "2099-01-01-test-ribs-zz.jpg"));
    made.push("2099-01-01-test-ribs-zz.jpg");
    old.photos.push({ ...old.photos.find((p) => p.saved === first), date: "2099-01-01", saved: "2099-01-01-test-ribs-zz.jpg" });
    fs.writeFileSync(index, JSON.stringify(old));
    assert.equal(shown(tomorrow), "2099-01-01-test-ribs-zz.jpg");
  } finally {
    for (const f of made) for (const x of [f, f.replace(/\.jpg$/, "-post.jpg")]) fs.rmSync(path.join(PHOTO_DIR, x), { force: true });
    if (before) fs.writeFileSync(index, before); else fs.rmSync(index, { force: true });
    delete plan.photoTurn["test ribs zz"];
  }
});

test("a new photo of a dish already on the website isn't taken for the old one", WEB, () => {
  const fs = require("fs"), path = require("path");
  const { PHOTO_DIR } = require("../lib/kept-photos");
  const index = path.join(PHOTO_DIR, "photos.json");
  const before = fs.existsSync(index) ? fs.readFileSync(index) : null;
  const file = path.join(PHOTO_DIR, "2099-01-01-bbq-ribs.jpg");
  const entry = (date) => JSON.stringify({ photos: [{ file: ribs().id, title: "BBQ Ribs", special: true, date, saved: "2099-01-01-bbq-ribs.jpg" }] });
  plan.photoPick = {};
  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  try {
    fs.writeFileSync(file, "x");
    fs.writeFileSync(index, entry("2000-01-01")); // moved to the website: the same photo
    const n = allPhotos().filter((p) => p.title === "BBQ Ribs").length;
    fs.writeFileSync(index, entry("2099-01-01"));
    assert.equal(allPhotos().filter((p) => p.title === "BBQ Ribs").length, n + 1);
    assert.equal(path.basename(dayPhotos(today, day("BBQ Ribs"))["Lunch Special"]), "2099-01-01-bbq-ribs.jpg");
  } finally {
    fs.rmSync(file, { force: true });
    if (before) fs.writeFileSync(index, before); else fs.rmSync(index, { force: true });
    delete plan.photoTurn["bbq ribs"];
  }
});
