// Manage -> Signs as a board module (KDS split A5): The Cafe's counter
// signs, the week's specials handout and the Facebook post, drawn in the
// website's own styles (signs.js, through cafe/site-bridge); its tile and
// screen (front.js). The Cafe's own: it moves to CafeKitchen in B.
const { localDate } = require("../../lib/util");

// Behind the PIN. /api/front-signs: the day's signs as letter pages to show
// and print. `fridge` is the desserts ticked for the fridge sign, kept
// before the pages are made; `pages` is which signs to make (none: just the
// days to pick from); `fresh` reads Square again instead of using what was
// kept (Refresh from Square). /api/front-signs-post: Picture for Facebook,
// the week's post as its 1080 x 1350 picture, made by this PC's Chrome,
// with its caption.
const site = require("../site-bridge/site");
const noWebsite = { ok: false, message: "The website isn't beside the board on this PC, so the signs can't be drawn (they use its styles and wording)." };

async function make(body) {
  if (!site.present()) return noWebsite;
  const signs = require("./signs");
  const today = localDate();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || "") && body.date >= today ? body.date : today;
  try {
    return { ok: true, ...(await signs.buildSigns(date, Array.isArray(body.fridge) ? body.fridge : null, Array.isArray(body.pages) ? body.pages : undefined, body.week === "this" ? "this" : "next", body.fresh === true)) };
  } catch (err) {
    console.error(`Signs: ${err.message}`);
    return { ok: false, message: `The signs couldn't be made: ${err.message}` };
  }
}
async function picture(body) {
  if (!site.present()) return noWebsite;
  try {
    return await require("./signs").postPicture(body.week === "this" ? "this" : "next");
  } catch (err) {
    console.error(`Signs: ${err.message}`);
    return { ok: false, message: `The picture couldn't be made: ${err.message}` };
  }
}

module.exports = {
  name: "signs",
  routes: [
    { path: "/api/front-signs", handle: make },
    { path: "/api/front-signs-post", handle: picture },
  ],
};
