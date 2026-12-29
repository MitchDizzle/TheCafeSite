// Manage -> Photo post as a board module (lib/modules.js): the phone draws a
// dish's Facebook picture and the PC keeps it for the website
// (photo-post.js); its tile and screen (front.js, front.css). Where it's
// kept, and Saved photos, are the core's (lib/kept-photos.js).
const { photoSetup, savePhotoPost } = require("./photo-post");

// Behind the PIN: what the screen starts from, and keeping the photo and
// the finished post on this PC.
async function handle(body, url) {
  try {
    if (url.pathname === "/api/front-photo") return { ok: true, ...(await photoSetup()) };
    const name = savePhotoPost(body);
    return { ok: true, message: `Kept on the kitchen PC for the website (data\\photos\\${name}).` };
  } catch (err) {
    console.error(`Photo post: ${err.message}`);
    return { ok: false, message: err.plain ? err.message : `Couldn't keep it: ${err.message}` };
  }
}

module.exports = {
  name: "photo-post",
  routes: ["/api/front-photo", "/api/front-photo-save"].map((path) => ({ path, handle })),
};
