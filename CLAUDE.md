# TheCafeSite — Claude instructions

Static site for The Cafe (breakfast, lunch & catering, Leavenworth KS), built with **Eleventy 3 + Nunjucks**. Mirrors the setup of the `mtch.tech` project (where it is on each PC: the table under Planning & tasks) — check there first when a convention is unclear.

## Where the rest is
This file is only what every task needs. Each area keeps its own `CLAUDE.md`, which Claude Code reads by itself once a file in that folder is opened. **Read the right one before starting a task in that area**, even if no file there has been opened yet:

| Task | Read |
|---|---|
| Specials, menu, desserts, catering packages, `site.json` switches (closed days, dinners, gift cards), photos, survey questions | `src/_data/CLAUDE.md` |
| Printed menus, counter signs, posts, catering print, studio auto-archive and downloads | `src/studio/CLAUDE.md` |
| Website pages and partials (reserve, menu board, music, feedback, reviews, survey, gallery, home, 404) | `src/CLAUDE.md` |
| Weekly Facebook/Instagram post and its approval email | `facebook/CLAUDE.md` |
| Kitchen order board (mini PC) | `kitchen/CLAUDE.md` |
| Order Up, the game at `/play` | `game/CLAUDE.md` |

`.eleventy.js` keeps every `CLAUDE.md` out of the build; a new rule goes in the area's file, not here, unless every task needs it.

## How to report
The owner often works between serving customers and types requests in parts as new issues come up. So:
- **Work quietly, report once.** No step-by-step narration; at the end of a task, a short report: what changed, anything they must do, anything you need from them.
- **Short and scannable.** A few bullets, not paragraphs. Skip what didn't change and how you got there unless asked.
- **A new message mid-task is an addition, not a restart.** Fold it in and keep going.
- Ask only when truly blocked, in one line.

## Planning & tasks
Project planning, decisions, and the task backlog live OUTSIDE this public repo in **CafeWork** (private repo) — read `PLAN.md` there first, take tasks from `TASKS.md`. Never commit business/planning details, pricing strategy, or outreach scripts to this repo.

Where the sibling repos are depends on the PC (run `hostname`):

| PC | CafeWork | mtch.tech |
|---|---|---|
| `DESKTOP-TMUCNUU` | `C:\Projects\CafeWork` | `C:\Projects\mtch.tech` |
| the PC with the `E:` drive | `E:\GitHub\CafeWork` | `E:\ScriptsGit\mtch.tech` |

On a PC not listed, find them and add a row.

## Branches
- **`main` is what's live.** A push to `main` deploys the website (GitHub Actions; a push touching only `kitchen/`, `.claude/`, the `.md` docs or the folders kept out of the build doesn't, and `[skip ci]` in the commit message skips one on purpose), and the kitchen PC pulls `main` when it starts or on Check for updates.
- **`dev` is where work happens.** Commit there, test locally (`npm start` for the site, `kitchen/start-dev.bat` for the board), and merge `dev` into `main` to ship both. Don't commit straight to `main` unless asked.
- **`kitchen-board` is retired** (merged 2026-10-08). It is kept pointing at `main` only so a kitchen PC still on it moves over by itself; don't work on it.
- **Check the branch before every commit** (`git status -sb`): the owner switches branches in his own terminal during a session.

## Build
- `npm start` — Eleventy dev server with live reload on `http://localhost:8080`. Its extensionless URL resolution matches `.htaccess`, so `/catering` works locally exactly as it does in production. **Use this rather than opening files from `file://`**, which cannot resolve extensionless links.
- `npm run build` — clean build into `_site/`, then exports every `/studio/` piece to PNG/PDF via headless Chrome (`src/studio/CLAUDE.md`). **`_site/` is what gets uploaded**, not `src/`. Both `_site/` and `node_modules/` are gitignored.
- Other scripts: `npm run desserts`, `npm run square` (after any menu change) and `npm run thumbs` (after adding a photo) — see `src/_data/CLAUDE.md`; `npm run new-sign` — see `src/studio/CLAUDE.md`.
- `social/`, `archive/`, `square/`, `kitchen/`, `personal/`, `facebook/`, `game/` (except the game's parts, `game/js`, `game/css` and `game/art`, which the build joins), and the `.md` docs stay out of the build entirely. `personal/` holds the owner's non-cafe pieces made with the site's fonts (each folder's README says how to print it); copy one into `src/` only to print it, and never commit it there. **Retired pieces go to `archive/site-src/`** at the path they had under `src/`, never deleted; `archive/README.md` lists them and how to restore one.

## Structure
- `src/*.njk` — one file per page. `src/src.11tydata.js` sets `permalink` so pages build to flat files (`catering.njk` → `catering.html`) instead of Eleventy's default `catering/index.html`. This keeps every live URL, canonical tag, and sitemap entry unchanged. Don't remove it without planning redirects.
- `src/_includes/layouts/base.njk` — `<head>`, fonts, canonical/og tags, body shell. `layouts/page.njk` adds nav, `<main>`, and footer; inner pages use it.
- `src/_includes/partials/` — `site/` for the website's pages, `studio/` for the `/studio/` pieces.
- `src/_data/` — the data every page and piece is built from (`site.json`, `nav.json`, `menu.json`, `specials.json`, …).
- `src/_lib/` — the build's own JavaScript, not templates: `studio-archive.js` (the auto-archive) and `specials-caption.js` (the specials wording, also read by the kitchen board).
- Page-specific CSS lives in `src/assets/css/<page>.css` and is wired up with `pageCss` front matter; shared styles are `style.css` and `tokens.css`. The `/studio/` pieces' stylesheets live in `src/assets/css/studio/` (`piece.css` is their shared base).
- **A tidy-up commit** (moving files, rewriting paths, nothing anyone would see) ends with the trailer `Studio-Dates: unchanged`, so the studio auto-archive doesn't date every piece it touched as new.

## Front matter
`title` and `description` are required. Optional: `ogTitle`, `ogDescription`, `pageCss`, `headExtra`, `bodyClass`, `noSiteJs`, `noindex`, `favicon` (an SVG for the tab and bookmarks; `/play` uses the game's home-screen icon).

Write `&` as a literal in front matter, never `&amp;` — Nunjucks escapes these values on output, so a pre-escaped entity ships as `&amp;amp;`.

## Config filters
- `bust` — content-hash query string on asset URLs. Required for CSS/JS because `.htaccess` caches them for 7 days.
- `hasAsset` — true if a file exists in `src/`, for artwork-with-text-fallback patterns.
- `thumb` — a photo's gallery thumbnail (`/assets/photos/x.jpg` → `/assets/photos/thumbs/x.jpg`), or the photo itself when there isn't one yet.
- `inlineSvg` — inlines an SVG's markup so page CSS can color it. An `<img>` is a separate document, so an SVG with no `fill` of its own renders **black** inside one; `assets/thecafe.svg` is outlined with no fill and must be inlined to pick up a color.

## Conventions
- **`STYLE.md` is the style guide**: voice, wording, colour, type, logo, sizes, posts, print and photos in one place. Keep it in step when a rule below or in the code changes.
- Palette: cream `#FAF7F2`, teal `#2C5E70` / `#1F4552`, accent red `#C0392F` / `#A02F26`, mint `#8ED9D4`, `--text-dark #22323A`. Teal and teal-dark are **grounds only** (hero, footer, overlay); red on teal is 1.3:1, never put one on the other. Red accent carries every interactive element. Playfair Display headings, Lato body, via Google Fonts.
- Images lazy-loaded; respect `prefers-reduced-motion`; keep pages accessible (this audience skews older).
- Live site: `https://lvcafetogo.com` (canonical/og:url/sitemap use this host). Internal links are root-absolute and extensionless (`/about`) — `src/.htaccess` rewrites them to the real files.
- Food and places only in photos, never people: the staff don't want photos of themselves online.
- Social and print artwork is built in `/studio/` (see `src/studio/README.md`). `social/` holds the older fixed-size HTML templates, the LinkedIn kit among them.

## Safety
Public repo: no secrets, no API keys, no customer data — ever. Formspree endpoints are OK (domain-restricted).
