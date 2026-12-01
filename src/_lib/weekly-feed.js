// The weekly specials post as data, for the cafe's Google Apps Script that
// asks for approval by email and posts it to Facebook and Instagram
// (facebook/README.md, Mitch 2026-12-01). Published at /studio/fb-weekly.json
// by src/fb-weekly-feed.njk.
//
// Nothing here is new: the pictures are the ones the build already exports to
// /studio/downloads/, and the caption is the one /studio/downloads/ shows with
// its Copy button, read off the pieces themselves so the feed can't disagree
// with them. Which pictures go in the post follows the rule the pieces' notes
// give: three open days or fewer, the one combined picture (fb-weekly-combo);
// a fuller week, the specials picture and, when any of the week's plates has
// a photo, the photos picture beside it.
//
// `hash` changes whenever anything the post shows changes (a plate, a soup, a
// side, the caption, which pictures), so the script can tell an approved post
// from one that has changed since, and ask again.

const crypto = require("crypto");
const { latestWeek, withClosed } = require("./specials-caption.js");

// The fields of a day that the approval page's Fix something form shows and
// sends back (scripts/specials-from-board.js --fix puts them in the file).
const FIELDS = ["date", "closed", "soup", "special", "sides", "anySide", "defaultSide", "price", "message"];

function weeklyFeed(studio, specials, site) {
  const week = latestWeek(specials && specials.days);
  if (!week.length) return { weekStart: null };

  const piece = (slug) => (studio || []).find((p) => (p.data.studioSlug || p.fileSlug) === slug);
  const open = withClosed(week, site.closedDays).filter((d) => !d.closed).length;

  let slugs;
  if (open <= 3) slugs = ["fb-weekly-combo"];
  else {
    const photos = piece("fb-weekly-photos");
    slugs = ["fb-weekly-specials", ...(photos && (photos.data.tiles || []).length ? ["fb-weekly-photos"] : [])];
  }
  const pieces = slugs.map(piece).filter(Boolean);
  const caption = ((pieces[0] && pieces[0].data.caption) || []).join("\n\n");

  const days = week.map((d) => {
    const out = {};
    for (const k of FIELDS) if (d[k] !== undefined) out[k] = d[k];
    return out;
  });

  const hash = crypto.createHash("sha1")
    .update(JSON.stringify({ slugs, caption, days }))
    .digest("hex").slice(0, 12);

  // `?v=` so Facebook and Instagram, which fetch the picture by its address,
  // never get last week's copy from a cache.
  const base = `${site.url}/studio/downloads`;
  const images = pieces.map((p) => {
    const slug = p.data.studioSlug || p.fileSlug;
    return { slug, png: `${base}/${slug}.png?v=${hash}`, jpg: `${base}/${slug}.jpg?v=${hash}` };
  });

  return {
    weekStart: week[0].date,
    weekEnd: week[week.length - 1].date,
    usualPrice: specials.price,
    images,
    caption,
    days,
    hash,
  };
}

module.exports = { weeklyFeed };
