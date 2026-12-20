// Manage -> Desserts as a board module (lib/modules.js): the desserts in
// Square, their kinds and counts, options, photos and new desserts
// (desserts.js); its tile and screen (front.js, front.css). The signs
// (cafe/signs, when it's on), the cookie counts (lib/cookies.js) and the website's
// scripts/desserts.js read desserts.js too.
const { dessertItems, saveDesserts, saveDessertPhoto, newDessert } = require("./desserts");
const { loadCatalog } = require("../../lib/catalog");
const { fileOf } = require("../../lib/modules");
// The signs' own names and treats for each kind, when the Signs module is
// on (cafe/signs); without it, Square's alone.
const signs = () => {
  const f = fileOf("signs", "signs.js");
  return f ? require(f) : { withSignSettings: (items) => items, saveSignSettings: () => [] };
};

// Behind the PIN: read (photos, kinds and counts, options), save kinds and
// options, replace a photo, and make a new dessert.
async function handle(body, url) {
  try {
    if (url.pathname === "/api/front-desserts") return { ok: true, items: signs().withSignSettings(await dessertItems()) };
    if (url.pathname === "/api/front-dessert-photo") {
      await loadCatalog();
      await saveDessertPhoto(body.itemId, body.photo);
      return { ok: true, message: "Photo saved. Online ordering shows it within a few minutes." };
    }
    if (url.pathname === "/api/front-dessert-new") {
      const name = await newDessert(body);
      return { ok: true, message: `${name} is in Square, under Desserts. Online ordering shows it within a minute or so.` };
    }
    await loadCatalog();
    const saved = await saveDesserts({ kinds: body.kinds, lists: body.lists, pos: body.pos });
    // The sign names and treats are the signs', kept here, not Square's.
    const signed = signs().saveSignSettings({ names: body.signNames, treats: body.treats });
    const said = [
      saved.length ? `Saved in Square: ${saved.join(", ")}. Online ordering updates within a minute or so.` : "",
      signed.length ? `For the signs: ${signed.join(", ")}.` : "",
    ].filter(Boolean);
    return { ok: true, message: said.length ? said.join(" ") : "Nothing changed." };
  } catch (err) {
    console.error(`Desserts: ${err.message}`);
    if (err.plain) return { ok: false, message: err.message };
    const conflict = /409|VERSION_MISMATCH|version/i.test(err.message);
    // A kind marked sold out on the iPad: Square won't let another program
    // touch that item until the iPad takes the mark off.
    const soldOut = /may not be changed in place/i.test(err.message);
    return { ok: false, message: conflict
      ? "Someone changed that in Square a moment ago. Open Desserts again."
      : soldOut
        ? "Square won't take that change to this dessert from here. If it's marked sold out on the iPad, take the mark off there and save again."
        : `Square didn't take it: ${err.message}` };
  }
}

module.exports = {
  name: "desserts",
  routes: ["/api/front-desserts", "/api/front-desserts-save", "/api/front-dessert-photo", "/api/front-dessert-new"].map((path) => ({ path, handle })),
};
