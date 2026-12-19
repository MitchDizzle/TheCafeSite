// The weekly specials post as data, for the cafe's Google Apps Script that
// asks for approval by email and posts it to Facebook and Instagram
// (facebook/README.md, Mitch 2026-12-01). Published at /studio/fb-weekly.json
// by src/fb-weekly-feed.njk.
//
// Nothing here is new: the pictures are the ones the build already exports to
// /studio/downloads/, and the caption is the one /studio/downloads/ shows with
// its Copy button, read off the pieces themselves so the feed can't disagree
// with them. Which pictures go in the post follows the rule the pieces' notes
// give, except that a short week (three open days or fewer) is now the
// specials picture alone, not fb-weekly-combo (Mitch 2026-12-18); a fuller
// week, the specials picture and, when any of the week's plates has a photo,
// the photos picture beside it.
//
// `problems` lists what looks unfinished (a weekday not filled in, a day with
// no plate or no soup, a post with no picture or caption), in plain words, so
// the approval email can say "Check before posting" rather than post a short
// week by mistake (Mitch 2026-12-02). A weekday missing from the file gets an
// empty day in `days`, so Fix something can fill it in.
//
// `hash` changes whenever anything the post shows changes (a plate, a soup, a
// side, the caption, which pictures), so the script can tell an approved post
// from one that has changed since, and ask again.

const crypto = require("crypto");
const { latestWeek, withClosed, workWeek } = require("./specials-caption.js");
const { unknownWords, wordLine, dayText } = require("./spelling.js");
const { postTheme } = require("./post-theme.js");

// The fields of a day that the approval page's Fix something form shows and
// sends back (scripts/specials-from-board.js --fix puts them in the file).
const FIELDS = ["date", "closed", "soup", "special", "sides", "anySide", "defaultSide", "price", "message"];

function weeklyFeed(studio, specials, site) {
  const week = latestWeek(specials && specials.days);
  if (!week.length) return { weekStart: null };

  const piece = (slug) => (studio || []).find((p) => (p.data.studioSlug || p.fileSlug) === slug);
  const open = withClosed(week, site.closedDays).filter((d) => !d.closed).length;

  // A short week is the usual specials picture alone, closed days as rows,
  // no food photos and no week's extra (Mitch 2026-12-18: not the combined
  // picture, whose layout he didn't like for Christmas week).
  let slugs;
  if (open <= 3) slugs = ["fb-weekly-specials"];
  else {
    const photos = piece("fb-weekly-photos");
    slugs = ["fb-weekly-specials", ...(photos && (photos.data.tiles || []).length ? ["fb-weekly-photos"] : [])];
  }
  const pieces = slugs.map(piece).filter(Boolean);
  const caption = ((pieces[0] && pieces[0].data.caption) || []).join("\n\n");

  const shown = withClosed(week, site.closedDays);
  const have = new Set(shown.map((d) => d.date));
  const missing = workWeek(week[0].date).filter((date) => !have.has(date));
  const days = [...week.map((d) => {
    const out = {};
    for (const k of FIELDS) if (d[k] !== undefined) out[k] = d[k];
    return out;
  }), ...missing.map((date) => ({ date, missing: true }))].sort((a, b) => a.date.localeCompare(b.date));

  const dayName = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  const problems = [];
  for (const date of missing) problems.push(`${dayName(date)} isn't filled in (not even as closed).`);
  for (const d of week) {
    if (d.closed) continue;
    const blank = (v) => !String(v || "").trim();
    if (blank(d.special) && blank(d.soup)) problems.push(`${dayName(d.date)} has no plate and no soup.`);
    else if (blank(d.special)) problems.push(`${dayName(d.date)} has no plate.`);
    else if (blank(d.soup)) problems.push(`${dayName(d.date)} has no soup.`);
  }
  // Words the spelling check doesn't know (src/_lib/spelling.js).
  for (const d of week) {
    const odd = unknownWords(dayText(d));
    if (odd.length) problems.push(`${dayName(d.date)}: check the spelling of ${odd.map(wordLine).join(", ")}.`);
  }
  if (!pieces.length) problems.push("The post's picture didn't build.");
  if (!caption.trim()) problems.push("The post's caption is empty.");

  // The week's look (postThemes.json), as the pieces work it out. In the
  // hash only when it isn't the plain one, so the weeks posted before looks
  // existed keep the hash they were approved with.
  const look = postTheme(week[0].date, pieces[0] && pieces[0].data.postThemes);
  const hash = crypto.createHash("sha1")
    .update(JSON.stringify({ slugs, caption, days, ...(look.id !== "classic" ? { theme: look.id } : {}) }))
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
    problems,
    theme: { id: look.id, name: look.name },
    hash,
  };
}

module.exports = { weeklyFeed };
