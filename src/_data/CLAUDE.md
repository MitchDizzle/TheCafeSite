# Site data — Claude instructions

Read when editing anything in `src/_data/`. The top-level `CLAUDE.md` still applies. (Eleventy ignores this file: `.eleventy.js` keeps every `CLAUDE.md` out of the build.)

## specials.json — the daily specials
- One entry per day in `days` (date, soup, special, sides, and `price` only when a day isn't the usual top-level `price`, which the kitchen PC puts into Square; a holiday is `closed`, `true` or the reason ("Thanksgiving"), with no plate or soup, and any day can carry a `message` ("Happy Thanksgiving!"), both typed on the board's Specials or here, worded by the `closedText` filter on every specials piece, and a closed day also gets the line at the top of every page like `site.closedDays`).
- It holds **this week and next side by side**: next week is added a week ahead while this one is still being served, never by replacing it.
- Feeds the "Today's special" box at the top of `/menu` (`partials/site/specials-today.njk`, which picks today on Central time in the browser, lists only that one Monday–Sunday week, and **hides anything not today or later** — a stale special must never show); the weekly Facebook post `studio/fb-weekly-specials.njk` (caption generated in its `.11tydata.js`) and the counter sign, which both show the **newest** week (`latestWeek` filter); and `/specials.json` (`src/specials-feed.njk`), which the kitchen PC reads to put each day's plate and soup into Square that morning (`kitchen/README.md`, "Specials" — it never changes today once it's in Square, or a day set on its front page).
- **The kitchen board writes it too** (Mitch 2026-11-13): days typed on its front page (Manage → Specials) are pushed to its backup and the `Specials from the kitchen board` Action (`scripts/specials-from-board.js`, after 2pm and at the end of the day) writes them into this file **on `main`** and deploys; such a day carries `boardSavedAt` (leave it). Days typed here still reach the board, and a fix here to a board day sticks unless it's saved on the board again. So **merge `origin/main` into `dev` before editing `specials.json`**.
- Specials typed on the board reach Square as typed; a fix here doesn't reach Square for a day already there. Give Mitch the list of typos to fix on the board.
- Weekly routine: add next week's days (or check the ones the board sent), `npm run build`, upload, approve the Friday email (`facebook/README.md`; once it is set up, it posts and marks last week's post by itself), or post the PNG + caption from `/studio/downloads/` (or the kitchen board's Manage → Signs → Facebook post, which has the board's days before the website does), then edit last week's Facebook post to start "Outdated. Thank You" (Facebook resurfaces old posts when someone comments); delete a week once it's over, after copying it to `SPECIALS-HISTORY.md` in CafeWork.
- The printed menus don't list specials; they point to `/menu` and Facebook for them.

## menu.json — the menu
- Shared by `/menu`, `/menu-board` and both `/studio/` menu pieces. Sandwiches are three categories: `sandwiches` (cold/deli), `build_sandwich` (build-your-own, priced by meat count via `sizing` + `picks`) and `hot_sandwiches` (the griddle — burgers are part of it since 2026-09-29) — see `_note_hot_cold` and `_note_build_sandwich`.
- Items name their DEFAULT bread, which is what goes into Square; the swap is a modifier there.
- A category priced flat carries one `sizing` line instead of a price per row (`_note_flat_price`), and a build-your-own category uses `picks` columns instead of priced rows (`_note_picks`); every template guards `c.items`, so a `picks`-only category is legal.
- Dietary marks (GF/V) come from its `diets` registry; `dietsConfirmed` gates every mark on the public page — while it is false `/menu` renders no marks, key, filter, or `suitableForDiet`, and the tri-fold carries a proof-only warning instead. Read the `_note_diet` keys before touching a mark.
- **After any menu change:** `npm run square` rebuilds `square/catalog-import.csv` (the Square catalog import) via `scripts/square-catalog.py`; commit the CSV with it. Square's modifier lists are not generated — `square/README.md` lists them by hand, so a changed pick list (breads, kids sides, BYO) needs that table updated too. Then **proof every menu PNG** (`src/studio/CLAUDE.md`) — an overrun is silent.

## desserts.json
- `npm run desserts` writes it (names, prices, sold-out kinds) from Square's desserts as the kitchen board's Manage → Desserts has them, for the dessert fridge sign (`studio/sign-desserts-bw.njk`, the cookies and bars under Treats), its colour counter copy (`sign-desserts.njk`, with the fridge's drinks, also in the file since 2026-12-01), the open fridge's not-self-serve sign (`sign-desserts-open-fridge-bw.njk`) and the bars sign.
- Needs the token in `kitchen/config.json`, so it only works on the owner's PC or the kitchen PC; `npm run build` runs it first and, without a token (the deploy), leaves the committed file alone. Commit `desserts.json` when it changes.

## site.json and nav.json
- `site.json` — name, URL, phone, email, address, the `underConstruction` flag that shows/hides the banner site-wide, and `ordering.url` (the Square Online pickup site). Every "Order Online" button is conditional on that URL, so it stays empty until the Square site exists rather than shipping a dead button.
- `closedDays` (holidays): a line at the top of every page for the two weeks before, /reserve refuses the day, and `CLOSED_DAYS` in `kitchen/google-script/Code.gs` must match; the post `studio/fb-closed.njk` and door sign `studio/sign-closed-bw.njk` read the entry by their `closedDate`.
- `dinners` is the dinner nights (Mitch 2026-12-14): the next dates, and the time, price, seats and Square ticket link once decided (empty = left out), read by `studio/sign-dinner-nights`; the plan is CafeWork `DINNERS-AND-NEWSLETTER.md`.
- `giftCards.url` is Square's eGift card page: `/giftcard` (`src/giftcard.njk`, linked from the footer and `/menu` since 2026-12-08) forwards to it, so print and post that address, not Square's.
- `seasonal.christmas` dates show the Christmas lights and snow (`partials/site/christmas.njk`, Central time).
- `game.listed`, `reservations.listed`, `reviews.googleUrl` and `survey.formUrl` are explained with their pages in `src/CLAUDE.md` and `game/CLAUDE.md`.
- `nav.json` — primary and footer link lists.

## catering.json — event and buffet catering
- The event and buffet catering Dalton runs for the cafe (sold as The Café Catering; the D-Ray Catering name is on hold, `brand` in the file): numbered packages, per-person prices, sides lists, how-it-works lines.
- Feeds the printed tri-fold `studio/catering-trifold-bw.njk` (folded like the menu tri-fold, black ink, pinned; Dalton talks clients through it and hands it out) and the two-page letter sheet `studio/catering-sheet.njk` (the one to email: a plain document with clickable phone and emails, Mitch 2026-11-16), both numbered by the `cateringGuide` filter (`src/_lib/catering.js`) in file order, so sections stay in the tri-fold's reading order (flap, back, inside left to right).
- The everyday pickup catering on `/catering` is separate. Open questions with Dalton live in CafeWork `DRAY-CATERING-REVIEW.md`, not here.

## Other data
- `photos.json` (food: On the menu, Daily specials; newest first) and `gallery.json` (catering and cafe photos) build `/gallery`. A new photo is one entry there plus `npm run thumbs` (ImageMagick; makes `thumbs/` beside each photo in `src/assets/photos/` and `src/assets/gallery/`; commit the thumbnail with it — without one the gallery shows the full photo). Both files' notes say what each field is for. Food and places only, never people.
- `feedbackStats.json` is made by the kitchen PC (replace it whole, never edit it); `feedback.json` holds the hand-written themes and "You said, we did". See `/feedback` in `src/CLAUDE.md`.
- `survey.json` — the survey questions, asked by both `/survey` and the paper `survey-card`, so they always match.
- `music.json` — the `/music` playlist (see `src/CLAUDE.md`): **only CC BY, CC BY-SA, CC0 or public domain tracks**.
- `game.json` — everything tunable in Order Up (see `game/CLAUDE.md`).
