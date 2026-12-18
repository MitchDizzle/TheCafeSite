# The weekly specials post, approved by email

Every Friday afternoon, next week's lunch specials post (the same pictures and
caption as `/studio/downloads/`) is emailed to the owners and Mitch. Any one of
them opens the link on a phone and presses **Post it**, **Don't post** or
**Fix something**. When the post has two pictures, a tick on the page leaves
the second one (the food photos) off this week (Mitch 2026-12-05). Post it puts it on the cafe's Facebook Page and Instagram,
and edits last week's post to start "Outdated. Thank You". Nobody answers:
nothing is posted. No kitchen PC and no AI involved (Mitch 2026-12-01).

**For now it is posted by hand** (Mitch 2026-12-11): Meta shows the app's posts to the public only once the business is verified, and that is on hold. So `POST_BY_HAND` is on (the default): the email attaches the pictures and has the caption, someone posts them on Facebook and Instagram from their phone and edits last week's post to start "Outdated. Thank You", then presses **I posted it** on the page (where Post it was), which tells everyone. Fix something and Don't post work as before. Once the Meta app is Live, set the Script property `POST_BY_HAND` to `no`.

The only things people do:

1. **Before Friday:** next week's specials go in (the kitchen board's
   Manage > Specials, saved before the PC turns off at 9pm, or on the website).
2. **On Friday:** someone approves, skips or fixes it from the email.

## How it fits together

| Part | Where | What it does |
|---|---|---|
| The post as data | `src/fb-weekly-feed.njk` → `/studio/fb-weekly.json` (built by `src/_lib/weekly-feed.js`) | Next week's pictures, caption and days, from the same pieces as `/studio/downloads/`. Three open days or fewer: the specials picture alone, closed days as rows (Mitch 2026-12-18, in place of the combined picture); otherwise the specials picture, plus the photos picture when a plate has a photo |
| JPEG copies | `studioJpeg: true` on the three weekly pieces, `scripts/export-studio.js` | Instagram takes JPEG only; Facebook gets the PNG |
| The approval script | `facebook/Code.gs`, pasted into a Google Apps Script under the cafe's Google account | Checks the website every 10 minutes, sends the email, answers the approval page, posts to Facebook and Instagram |
| The approval page | `src/studio/weekly-post.njk` → `/studio/weekly-post` | What the email's link opens. It asks the script for the post and sends the buttons back to it with no Google sign-in, because Google's own script page breaks on a phone signed in to more than one Google account (Mitch 2026-12-05). The link carries the token and the script's deployment id, so neither is in this repo |
| Fix something | `.github/workflows/specials-fix.yml` → `scripts/specials-from-board.js --fix` | Puts the corrected days into `specials.json` on `main` and deploys. The fix reaches the kitchen board too (it keeps each day's `boardSavedAt`) |

The script's settings and keys live in its **Script properties**, never in
this repo. The owners' email addresses go there too.

## The timeline on a Friday

- **2:30pm** (`ASK_DAY`, `ASK_TIME`): once next week is on the website, the
  email goes out. Specials saved on the board after that reach the website at
  the board Action's end-of-day run (about 6pm), and the email follows then.
- **Any change** to next week after the email (a board save, a fix) sends a new
  email and cancels an approval that hasn't posted yet. Old links stop working.
- **6:30pm** (`LATE_TIME`): nothing for next week on the website yet means one
  email saying so.
- **A week that looks unfinished** (a weekday not filled in, not even as
  closed; a day with no plate or no soup) waits until `LATE_TIME` in case the
  rest arrives, then goes out anyway with a **Check before posting** box
  listing what's missing, on the email and the page. Post it then asks "Post it
  anyway?", and Fix something shows the missing days, blank, to fill in. A day
  the cafe is closed: write the reason in its Closed box. (The website works
  this out: `problems` in `/studio/fb-weekly.json`, `src/_lib/weekly-feed.js`.)
- **A word the spelling check doesn't know** ("Krout", "Califlower") goes in
  the same box, with its closest known word: `Thursday, December 10: check the
  spelling of "Krout" (Kraut?)`. It doesn't hold the email back. The check
  knows `src/_data/words.json` and every word in `menu.json`; a new word that's
  right goes in `words.json` (`src/_lib/spelling.js`).
- **Post it**: up straight away, or at `POST_DAY` / `POST_TIME` if set.
- Everyone gets an email when it's approved, skipped, fixed or posted, saying who.
- **One conversation a week:** every email about a week has the same subject,
  "Lunch specials post for December 7–11", with what happened in bold at the
  top, so Gmail keeps them together (one to delete, not five).
- **One email per inbox:** people who share an address (all three use the
  cafe's Gmail) get one approval email, and the emails say "Someone at the
  cafe" approved it rather than a name.
- **It cleans up after itself:** a week after they're sent, the script moves
  that week's emails to the Trash in the cafe's Gmail (sent and inbox; the
  Trash keeps them 30 days). It can't reach anyone else's inbox, so a copy sent
  to a personal address stays until it's deleted there.

---

## Setting it up (once, about an hour)

Do the steps in order. The Meta screens move around from year to year; what
matters is what each step ends with.

### 1. The cafe's Meta business account

At **business.facebook.com**, signed in as someone who is an admin of the Page:

1. Make (or pick) the business portfolio for The Café. The cafe should own it,
   not a person: add Terry and Dalton as admins (**Settings > People**).
2. **Settings > Accounts > Pages**: add the cafe's Facebook Page.
3. **Settings > Accounts > Instagram accounts**: add the cafe's Instagram.
   It must be a **professional (Business)** account and **linked to the Page**
   (in the Instagram app: Settings > Account type and tools > Switch to
   professional account; then link it to the Page when asked). Skip this to
   post on Facebook only (set `IG_USER_ID` to `none` in step 4).

Ends with: the Page and the Instagram account listed in the portfolio.

### 2. A Meta app to post with

At **developers.facebook.com** > My Apps > **Create app**:

1. Name it "The Cafe weekly post". Pick the use cases for **managing a Page**
   and **Instagram (content publishing)**, or "Other" then app type
   **Business**. Connect it to the cafe's business portfolio.
2. Make sure these permissions are on the app (its use cases / Permissions
   list): `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`,
   `business_management`, `instagram_basic`, `instagram_content_publish`.
   Posting to the cafe's own Page and Instagram shouldn't need Meta's App
   Review; if a screen insists on it, stop and tell Mitch.
3. **App settings > Basic**: Privacy policy URL `https://lvcafetogo.com/privacy`,
   a category and an icon (the cafe's logo). Then switch the app from
   **Development** to **Live** at the top of the dashboard. **Don't skip this:**
   posts made by an app still in Development can be hidden from the public.

Ends with: a Live app in the cafe's portfolio.

### 3. The robot that posts (a System User) and its key

Back at **business.facebook.com > Settings > Users > System users**:

1. **Add**: name "Weekly post", role **Employee** (Admin works too).
2. **Assign assets**: the Page (allow **Create content**, or full control),
   the Instagram account (content), and the app from step 2.
3. **Generate new token**: pick the app, expiry **Never**, tick the six
   permissions from step 2, generate. **Copy it now**; it is shown once. This is
   `META_TOKEN`. Keep it only in the script's properties (step 4).
4. The **Page ID** (`PAGE_ID`): **you can skip this.** Leave `PAGE_ID` blank
   and the script finds it from the key and fills it in the first time it
   runs (the setup check shows it). Only if the key can see more than one Page
   does it ask for the number; then it's on the Page's Facebook profile >
   About > Page transparency, or business.facebook.com > Settings > Accounts >
   Pages > the Page.

The key keeps working until someone removes the System User's access or
deletes it. It doesn't depend on anyone's own Facebook login or password.

### 4. The Google script

Signed in to **the cafe's Google account** (the one with the reservations
script), at **script.google.com**:

1. **New project**, named "Cafe weekly post". Delete what's in `Code.gs` and
   paste all of `facebook/Code.gs`. Save.
   **Its own project, never pasted into another one.** The cafe's account
   has other scripts (reservations, the game's results, the catering
   reminders), each in a project of its own. Two scripts in one project
   clash: they share one set of Script properties and the same function
   names (`setup`, `doGet`), so one breaks the other.
2. **Project Settings** (the gear): Time zone **(GMT-06:00) Central Time -
   Chicago**. Then **Script properties > Add script property**, one row each:

   | Property | Value |
   |---|---|
   | `APPROVERS` | Who can approve, each with the address the email goes to: `The Café <theabcafe@gmail.com>`, and a personal address too if wanted (`The Café <theabcafe@gmail.com>, Mitch <…>`). One email per address; names sharing an address sign as "Someone at the cafe" |
   | `ADMIN_EMAIL` | Who hears about problems (default: the first approver) |
   | `META_TOKEN` | The System User's key from step 3 |
   | `PAGE_ID` | Leave blank: the script finds it (step 3.4) |
   | `IG_USER_ID` | Leave blank to find it from the Page; `none` for Facebook only |
   | `GITHUB_TOKEN` | Step 5 (Fix something works without AI only with this) |
   | `WEB_APP_URL` | Step 4.3 |

   Optional, with their defaults:

   | Property | Default | |
   |---|---|---|
   | `ASK_DAY`, `ASK_TIME` | `Friday`, `14:30` | When the email goes out (24-hour time) |
   | `LATE_TIME` | `18:30` | When to say next week isn't on the website yet |
   | `POST_DAY`, `POST_TIME` | blank | Blank: posts when approved. Or e.g. `Sunday`, `14:00`: approved posts wait until then |
   | `POST_BY_HAND` | `yes` | `yes`: the email hands over the pictures and caption to post by hand, and the page says I posted it. `no`: the script posts (the Meta app must be Live) |
| `TEST_MODE` | `no` | `yes`: every email says TEST, Facebook gets a hidden post, Instagram is skipped |
   | `TEST_APPROVERS` | blank | Who gets TEST emails, if not `APPROVERS` |
   | `CLEAN_AFTER_DAYS` | `7` | Days before the script trashes a week's emails in the cafe's Gmail. `0`: never |
   | `FEED_URL` | `https://lvcafetogo.com/studio/fb-weekly.json` | |
   | `GITHUB_REPO` | `MitchDizzle/TheCafeSite` | |
   | `PAGE_URL` | `https://lvcafetogo.com/studio/weekly-post` | Where the email's link goes. `none`: the script's own page instead (it breaks with several Google accounts signed in; open it in a private tab) |
   | `GRAPH_VERSION` | `v23.0` | Meta's API version. Meta retires each one after about two years; if the script starts saying the version is too old, set the newest from developers.facebook.com/docs/graph-api/changelog |

   `STATE` appears by itself: it's the script's memory of the week. Leave it.
3. **Deploy > New deployment** > type **Web app**: Execute as **Me**, Who has
   access **Anyone** (not "Anyone with a Google account": the approval page
   reaches the script signed out). Deploy. Google asks to authorize (one of the permissions is Gmail: that's for the clean-up, which only trashes this script's own weekly emails): Review permissions >
   the cafe account > Advanced > Go to Cafe weekly post > Allow (it's the
   cafe's own script, so Google calls it unverified). Copy the **Web app URL**
   into the `WEB_APP_URL` property.
4. At the top of the editor, pick **`setup`** and press **Run**. It starts the
   10-minute clock and emails `ADMIN_EMAIL` a setup check. Every line should
   start with **OK**; a PROBLEM line says what's missing.

**After changing `Code.gs` later:** paste it again, Save, then **Deploy >
Manage deployments > ✎ Edit > Version: New version > Deploy**. The web
address stays the same. Without a new version the page keeps the old code.

### 5. The GitHub key for Fix something

On github.com, as Mitch: **Settings > Developer settings > Personal access
tokens > Fine-grained tokens > Generate new token**.

- Name "Cafe weekly post fixes", expiry **1 year** (put a reminder in the
  calendar to make a new one).
- Repository access: **Only select repositories > TheCafeSite**.
- Permissions: **Contents: Read and write** (nothing else).

Copy it into the script's `GITHUB_TOKEN` property and run `checkSetup`. When it
runs out, Fix something says to ask Mitch, and everything else keeps working.

### 6. Try it

First **`checkSetup`**: every line should start with OK. It reads the
website, the Page and Instagram, and checks the Meta key has every permission
(a missing one is named, so you can make a new key with it ticked).

Then **`testNow`** in the editor (any day), a full rehearsal nobody outside
sees. Everyone in `APPROVERS` (or `TEST_APPROVERS`) gets a **[TEST]** email
with the post that's on the website now. On a phone: open it, press **Post
it**. Then the script:
- makes a **hidden** Facebook post (the email links to it; only Page managers
  see it), with the real pictures and caption;
- marks that hidden post "Outdated. Thank You", to prove editing works (last
  week's real post is left alone);
- hands Instagram the pictures and caption and waits until it's ready to
  publish, then stops: Instagram has no hidden posts, so nothing goes up.

The "It's up" email lists each step, and any that failed starts **TEST
PROBLEM** with the reason. Delete the hidden post afterwards from Meta
Business Suite. To try **Fix something** for real, use it on a day that isn't
served yet: it changes the website and the kitchen board.

The real Friday email still goes out as usual after a test.

---

## When something goes wrong

| What you see | What to do |
|---|---|
| No email on Friday | Next week isn't on the website yet (a 6:30pm email says so). Save the days on the board, or run the "Specials from the kitchen board" Action (GitHub > Actions > Run workflow). The email follows within the hour |
| "This link is out of date" | A newer email went out (the specials changed or someone fixed them). Use the newest one |
| "The specials post didn't go up" | The email says why. Fix the setting (often the Meta key), then run `retryPost` in the editor. Or post by hand from `/studio/downloads/` |
| Posted, but people can't see it on Facebook (Instagram is fine) | The Meta app is still in **Development**: its posts show only to the app's own people. Set it **Live** (step 2), delete the hidden post on the Page, then run `repostFacebook` in the editor: it posts the approved week again, publicly, and the next week's "Outdated" mark goes on the new one |
| "Instagram didn't work" | Facebook is up; post on Instagram by hand from the same pictures |
| "Last week's post couldn't be changed" | Edit it by hand to start "Outdated. Thank You". (The first week always: last week's was posted by hand) |
| "The specials changed after the post went out" | Goes to `ADMIN_EMAIL` only. Fix the post by hand if it matters |
| Fix something: "isn't set up" / GitHub error | `GITHUB_TOKEN` is missing or expired (step 5) |
| Want to start the week over | Run `resetWeek`: the next tick asks again, if it's past `ASK_TIME` |
| Stop it for a while | Triggers (the clock icon) > delete the `tick` trigger. Run `setup` to start it again |

The script's **Executions** list (left side of the editor) shows every run and
any error in full.
