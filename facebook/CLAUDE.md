# Weekly Facebook post — Claude instructions

Read when working on the weekly post. The top-level `CLAUDE.md` still applies; `facebook/README.md` has the setup and what to do when it goes wrong.

- `facebook/` — the weekly specials post, approved by email and posted by itself (Mitch 2026-12-01).
- `facebook/Code.gs` is a Google Apps Script under the cafe's Google account (its keys and the owners' emails only in its Script properties) that reads `/studio/fb-weekly.json` (`src/fb-weekly-feed.njk`, built by `src/_lib/weekly-feed.js` from the weekly pieces' own pictures and caption), emails it out on Friday afternoon with a link to `/studio/weekly-post` (`src/studio/weekly-post.njk`, which talks to the script with no Google sign-in: the script's own page breaks with several Google accounts signed in; a tick there leaves the food photos picture off), and on Post it puts it on Facebook and Instagram (the JPEG copies `studioJpeg` makes) and marks last week's "Outdated. Thank You".
- Its Fix something goes through the `Specials fixed from the approval email` Action (`scripts/specials-from-board.js --fix`, which keeps `boardSavedAt` so the fix reaches the kitchen board).
- A change to the weekly post's caption or pictures reaches it by itself.
- The weekly pieces wear a different look each week (colours, layout, decorations: `src/_data/postThemes.json`, `src/_lib/post-theme.js`, `post-theme.css`, `partials/studio/post-decor.njk`; holidays build up, `weeks` pins one by hand, `?theme=` tries one; `days` puts a drawing in one day's own slot, like the full moon or Christmas Eve, drawn in `partials/studio/post-art-days.njk`); the kitchen board's copy stays plain.
- Facebook caps link posts without Meta Verified: keep URLs out of captions.
