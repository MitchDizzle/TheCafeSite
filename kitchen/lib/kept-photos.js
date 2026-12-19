// The photos kept on this PC for the website (data\\photos\\, photos.json in
// the shape of the site's src/_data/photos.json): what Photo post saves
// (modules/photo-post), what Specials' photo picker offers
// (lib/specials/photos.js) and what the GitHub backup copies
// (lib/offsite.js). Gitignored.
const fs = require("fs");
const path = require("path");
const { DATA, MOCK } = require("./config");
const { REPO } = require("./offsite");

const PHOTO_DIR = path.join(DATA, MOCK ? "photos-mock" : "photos");

// Manage -> Saved photos: what Photo post has kept, newest first, so test
// shots can be deleted. Only names listed in photos.json are ever read or
// deleted, never a path from the phone.
function readIndex() {
  try { return JSON.parse(fs.readFileSync(path.join(PHOTO_DIR, "photos.json"), "utf8")); } catch { return { photos: [] }; }
}

function savedPhotos() {
  return readIndex().photos
    .filter((p) => p.saved)
    .map((p) => ({ saved: p.saved, title: p.title || "", date: p.date || "", special: !!p.special, description: p.description || "",
      hasPost: !!p.post && fs.existsSync(path.join(PHOTO_DIR, p.post)) }))
    .reverse();
}

// The picture for the list: the finished post if there is one (it shows the
// words, so a test is easy to spot), else the photo.
function savedPhotoFile(name) {
  const p = readIndex().photos.find((x) => x.saved === name);
  if (!p) return null;
  for (const f of [p.post, p.saved]) {
    if (f && fs.existsSync(path.join(PHOTO_DIR, f))) return fs.readFileSync(path.join(PHOTO_DIR, f));
  }
  return null;
}

function deleteSavedPhotos(names) {
  const drop = new Set((Array.isArray(names) ? names : []).map(String));
  const index = readIndex();
  const gone = index.photos.filter((p) => drop.has(p.saved));
  if (!gone.length) throw Object.assign(new Error("Nothing was ticked."), { plain: true });
  for (const p of gone) {
    for (const f of [p.saved, p.post]) if (f) fs.rmSync(path.join(PHOTO_DIR, path.basename(f)), { force: true });
  }
  index.photos = index.photos.filter((p) => !drop.has(p.saved));
  fs.writeFileSync(path.join(PHOTO_DIR, "photos.json"), JSON.stringify(index, null, 2));
  console.log(`Saved photos deleted from the front page (${new Date().toLocaleTimeString()}): ${gone.map((p) => p.saved).join(", ")}`);
  return gone.length;
}

// Saved photos -> Move to GitHub, run straight after a backup that pushed:
// every photo already in the backup repo's folder (so on GitHub) leaves this
// PC. photos.json keeps them under `cleared`, which tells the next push to
// leave them in the repo rather than follow a deletion.
function clearBackedUpPhotos() {
  const index = readIndex();
  const inRepo = (f) => !f || fs.existsSync(path.join(REPO, "photos", path.basename(f)));
  const moved = index.photos.filter((p) => p.saved && inRepo(p.saved) && inRepo(p.post));
  if (!moved.length) return 0;
  index.photos = index.photos.filter((p) => !moved.includes(p));
  index.cleared = [...(index.cleared || []), ...moved];
  fs.writeFileSync(path.join(PHOTO_DIR, "photos.json"), JSON.stringify(index, null, 2));
  for (const p of moved) {
    for (const f of [p.saved, p.post]) if (f) fs.rmSync(path.join(PHOTO_DIR, path.basename(f)), { force: true });
  }
  console.log(`Saved photos moved to GitHub from the front page (${new Date().toLocaleTimeString()}): ${moved.map((p) => p.saved).join(", ")}`);
  return moved.length;
}

module.exports = { PHOTO_DIR, savedPhotos, savedPhotoFile, deleteSavedPhotos, clearBackedUpPhotos };
