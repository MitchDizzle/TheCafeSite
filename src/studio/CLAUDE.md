# Studio pieces — Claude instructions

Read when working on a `/studio/` piece (menus, signs, posts, catering print). The top-level `CLAUDE.md` still applies; `src/studio/README.md` has the full detail. (Eleventy ignores this file: `.eleventy.js` keeps every `CLAUDE.md` out of the build.)

## Build and export
- `npm run build` exports every `/studio/` piece to PNG (and PDF, where the piece sets `pageSize`) via headless Chrome; `npm run export` re-runs just that half. Chrome or Edge is a build dependency; set `CHROME_PATH` if it is not in a standard location.
- Exported pieces are published at `/studio/downloads/` so they can be saved on a phone. `npm start` does not export, so that page is empty until a `npm run build` has run.
- **Studio pieces archive themselves** after 14 days without a change (`src/_lib/studio-archive.js`, dated by git): not built, exported or uploaded, listed under Archive with a GitHub link. `studioPinned: true` keeps one built (the printed menus, the weekly post, the specials signs); `studioWeekly: true` puts it in This week at the top of the downloads page; `studioData` names the data files it's built from. The rule is worked out when a build starts (restart `npm start` after changing it), needs git history (the deploy uses `fetch-depth: 0`), and `STUDIO_ALL=1` builds everything.
- **A tidy-up commit** (moving files, rewriting paths, nothing anyone would see) ends with the trailer `Studio-Dates: unchanged`, so the auto-archive doesn't date every piece it touched as new.
- **Retired pieces go to `archive/site-src/`** at the path they had under `src/`, never deleted; `archive/README.md` lists them and how to restore one.
- Partials for the pieces are in `src/_includes/partials/studio/` (menus, signs, filigree, Square placeholders); stylesheets in `src/assets/css/studio/` (`piece.css` is their shared base).

## Printed menus
- `menu-trifold-bw.njk` and `menu-counter.njk` — the printed menus (client 2026-10-09: the cafe uses the black & white tri-fold and the two-sided 11×17 for ordering), same data, different geometry. Proof both.
- The tri-fold is `partials/studio/menu-trifold-sheets.njk` with `bw: true` (ink palette, type title); it is also the PDF behind `/menu`'s "Print this menu". It is full: its panels are a fixed 8.5in and **clip rather than reflow**, so adding items means moving a whole category between panels and re-proofing the PNG, not shrinking type.
- `menu-counter.njk` is the answer when type needs to be bigger: one 11×17 sheet printed both sides (about 14pt descriptions against the tri-fold's 7.5pt, three columns), printed in colour. It is built on `partials/studio/menu-large-print-parts.njk` and `menu-large-print.css` (base sizes from the archived letter-size large print, scaled up by `.lp-stack--counter`; `.lp-stack--bw` is there if a black & white copy is ever wanted).
- The colour tri-fold, the one-sheet handouts and the 3-page large print are archived (`archive/README.md`).
- **Proof every menu PNG after any menu change** — an overrun is silent.

## Signs
- **A one-off counter sign is a fill-in sign** (`npm run new-sign`, `layouts/quick-sign.njk`; STYLE.md "Counter signs, quickly", and the `signs` skill for the daily routine).
- Counter signs for letter stand-up holders: `sign-drinks(-bw)` from menu.json and `sign-specials(-bw)` from specials.json (and `sign-specials-half-bw`, the same sign twice on a letter page to cut in half and hand out), styled by `sign.css`.
- The kitchen board prints from `sign.css` and `fb-weekly-specials.css` too, with markup copied in `kitchen/lib/signs.js`: a markup change to `sign-specials` or `fb-weekly-specials` wants the same change there.
- The front door's hours sign is `sign-door-hours(-bw)`, 11×17 portrait, sized to read from the parking lot.
- Survey: counter sign `sign-survey(-bw)` (QR `assets/qr-survey.svg`) and the paper `survey-card`, both from `src/_data/survey.json`. Review: `sign-review(-bw)` (QR `assets/qr-review.svg`) points to `/review`.
- Dessert signs come from `desserts.json`, closed-day pieces (`fb-closed`, `sign-closed-bw`) from `site.closedDays`, `sign-dinner-nights` from `site.dinners` — see `src/_data/CLAUDE.md`.

## Posts
- The weekly Facebook post `fb-weekly-specials.njk` (caption in its `.11tydata.js`) shows the newest specials week; how it's approved and posted is in `facebook/CLAUDE.md`.

## Catering print
- `catering-trifold-bw.njk` and `catering-sheet.njk` come from `catering.json` (see `src/_data/CLAUDE.md`).
- Catering requests are tracked in Dalton's Google Sheet (CafeWork `catering/`), fed by two pen-and-paper pieces: `catering-call-slip` (a phone or counter request, two to a sheet; a big order off the regular menu, picked up, is a front order rung in Square instead) and `catering-order-form` (the sit-down for a bigger order), styled by `catering-forms.css`.
