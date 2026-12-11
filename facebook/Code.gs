/**
 * The Café — the weekly specials post, approved by email, posted by itself.
 *
 * A Google Apps Script, kept under the cafe's Google account (the same one as
 * the reservations script). Setup and every setting: facebook/README.md.
 * After any change here: paste it into the script again, Save, then
 * Deploy > Manage deployments > Edit > Version: New version > Deploy.
 *
 * What it does, every 10 minutes (tick):
 *   1. Reads the weekly post from the website (/studio/fb-weekly.json: its
 *      pictures, caption and days, made by the site's build).
 *   2. From ASK_DAY at ASK_TIME (Friday 2:30pm), once next week's specials are
 *      on the website, emails everyone in APPROVERS the post with a link.
 *      The link opens the approval page on the website (/studio/weekly-post),
 *      which asks this script for the post and sends the buttons back to it
 *      (doGet with api=1, doPost) without any Google sign-in, so a phone
 *      signed in to several Google accounts can't break it (Google's own
 *      script pages do). The page has Post it, Don't post and Fix something,
 *      and, when the post has two pictures, a tick to leave the second (the
 *      food photos) off.
 *   3. Post it (any one of them): posts to Facebook and Instagram at once, or
 *      at POST_DAY / POST_TIME if those are set, and edits last week's post to
 *      start "Outdated. Thank You". Everyone gets an email saying who did it.
 *   4. Fix something: sends the corrected days to GitHub, which puts them on
 *      the website (and so on the kitchen board); the post is remade and a
 *      new email goes out, usually within 15 minutes.
 *   5. A change to next week's specials after the email (from the board, or a
 *      fix) means a new email, and an approval that hadn't posted yet is
 *      cancelled. Nobody answers: nothing is posted.
 *   6. Nothing for next week by LATE_TIME on ASK_DAY: one email saying so.
 *
 * POST_BY_HAND (yes unless set to no, Mitch 2026-12-11): step 3 is done by a
 * person instead. The email attaches the pictures and has the caption to
 * copy, and the page's Post it button is "I posted it", which only marks the
 * week done and tells everyone. Until the Meta app is Live (business
 * verification), its posts are hidden from the public.
 *
 * Nothing secret is in this file. The keys live in Project Settings > Script
 * properties, never here.
 */

const TZ = "America/Chicago";
const PROPS = PropertiesService.getScriptProperties();
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function cfg(key, fallback) {
  const v = PROPS.getProperty(key);
  return v === null || String(v).trim() === "" ? fallback : String(v).trim();
}

const settings = () => ({
  feedUrl: cfg("FEED_URL", "https://lvcafetogo.com/studio/fb-weekly.json"),
  askDay: cfg("ASK_DAY", "Friday"),
  askTime: cfg("ASK_TIME", "14:30"),
  lateTime: cfg("LATE_TIME", "18:30"),
  postDay: cfg("POST_DAY", ""),
  postTime: cfg("POST_TIME", ""),
  test: /^(yes|true|on)$/i.test(cfg("TEST_MODE", "no")),
  graph: cfg("GRAPH_VERSION", "v23.0"),
  // By hand (Mitch 2026-12-11): Meta won't show the app's posts to the public
  // until the business is verified, so the email hands over the pictures and
  // caption, someone posts them, and Post it becomes "I posted it". Set
  // POST_BY_HAND to no once the Meta app is Live.
  byHand: cfg("POST_BY_HAND", "yes").toLowerCase() !== "no",
  pageId: cfg("PAGE_ID", ""),
  igUserId: cfg("IG_USER_ID", ""),
  metaToken: cfg("META_TOKEN", ""),
  githubToken: cfg("GITHUB_TOKEN", ""),
  githubRepo: cfg("GITHUB_REPO", "MitchDizzle/TheCafeSite"),
  webAppUrl: cfg("WEB_APP_URL", "") || ScriptApp.getService().getUrl(),
  // The website's approval page; "none" = this script's own page instead.
  pageUrl: cfg("PAGE_URL", "https://lvcafetogo.com/studio/weekly-post"),
});

/** The link in the emails: the website's page, told where this script is. */
function approvalLink(t) {
  const s = settings();
  const id = (String(s.webAppUrl).match(/\/s\/([A-Za-z0-9_-]+)\/exec/) || [])[1];
  if (s.pageUrl === "none" || !id) return `${s.webAppUrl}?t=${encodeURIComponent(t)}`;
  return `${s.pageUrl}?t=${encodeURIComponent(t)}&s=${id}`;
}

// "Mitch <a@x.com>, Terry <b@y.com>" → [{ name, email }].
function people(key) {
  return cfg(key, "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^(.*?)\s*<([^>]+)>$/);
    return m ? { name: m[1].trim() || m[2], email: m[2].trim() } : { name: s.split("@")[0], email: s };
  });
}
const approvers = () => (settings().test && people("TEST_APPROVERS").length ? people("TEST_APPROVERS") : people("APPROVERS"));
const admin = () => cfg("ADMIN_EMAIL", (people("APPROVERS")[0] || {}).email || Session.getEffectiveUser().getEmail());

// ---------------------------------------------------------------- state ---

function loadState() {
  try { return JSON.parse(PROPS.getProperty("STATE") || "{}"); } catch (e) { return {}; }
}
function saveState(st) { PROPS.setProperty("STATE", JSON.stringify(st)); }

// ---------------------------------------------------------------- dates ---

const fmt = (d, pattern) => Utilities.formatDate(d, TZ, pattern);
const today = () => fmt(new Date(), "yyyy-MM-dd");
const at = (isoDate, hhmm) => Utilities.parseDate(`${isoDate} ${hhmm}`, TZ, "yyyy-MM-dd HH:mm");

function addDays(isoDate, n) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// The Monday that starts next week (from any day this week, Monday included).
function nextMonday() {
  const t = today();
  const dow = (new Date(`${t}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday 0
  return addDays(t, 7 - dow);
}
// A day of the week before the week starting `monday`, by name ("Friday").
function dayBefore(monday, name) {
  const i = DAY_NAMES.findIndex((d) => d.toLowerCase() === String(name).toLowerCase());
  return addDays(monday, -7 + (i < 0 ? 4 : i));
}
const words = (isoDate, pattern) => fmt(new Date(`${isoDate}T12:00:00Z`), pattern);
/** Every email about one week's post has this subject, so Gmail keeps them in one conversation. */
function threadSubject(feed, test) {
  return `${test ? "[TEST] " : ""}Lunch specials post for ${weekWords(feed)}`;
}
function weekWords(feed) {
  const a = words(feed.weekStart, "MMMM d");
  const b = words(feed.weekEnd, "MMMM d");
  return a.split(" ")[0] === b.split(" ")[0] ? `${a}–${b.split(" ")[1]}` : `${a} – ${b}`;
}
function whenWords(date) {
  return fmt(date, "EEEE, MMMM d 'at' h:mm a").replace(":00 ", " ").replace("AM", "am").replace("PM", "pm");
}

// ------------------------------------------------------------ the clock ---

/** Runs every 10 minutes (setup() makes the trigger). */
function tick() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    tickInner();
  } catch (e) {
    problem("The weekly post script ran into a problem", e);
  }
  try {
    cleanUp(false);
  } catch (e) {
    console.log(`Clean-up: ${e.message}`);
  } finally {
    lock.releaseLock();
  }
}

function tickInner() {
  const s = settings();
  let st = loadState();
  const now = new Date();

  // An approved post whose time has come.
  if (st.status === "approved" && st.postAt && now >= new Date(st.postAt)) {
    postNow(st);
    return;
  }

  const feed = fetchFeed();
  if (!feed) return;
  const monday = nextMonday();

  if (feed.weekStart !== monday) {
    // Next week isn't on the website yet: say so once, at LATE_TIME.
    if (now >= at(dayBefore(monday, s.askDay), s.lateTime) && st.missingFor !== monday && st.week !== monday) {
      st.missingFor = monday;
      saveState(st);
      tell(`Next week's specials aren't on the website yet`, [
        `It's ${s.askDay} and the lunch specials for the week of ${words(monday, "MMMM d")} aren't on the website, so there is no post to approve yet.`,
        `Type them on the kitchen board (Manage > Specials) or ask Mitch. The email comes by itself once they're on the website, usually within an hour of saving.`,
      ], null, true);
    }
    return;
  }

  // A fix that changed nothing on the website: back to waiting, and say so.
  if (st.status === "fixing" && st.week === feed.weekStart && feed.hash === st.hash && now - new Date(st.fixedAt) > 40 * 60000) {
    st.status = "asked";
    saveState(st);
    tell("The fix didn't change the post", [`${st.fixedBy}'s fix didn't change anything on the website, so the post is as it was. The link in the approval email works again: post it, skip it, or try the fix again.`]);
    return;
  }

  const fresh = st.week !== feed.weekStart || st.test;
  // A test run (testNow) after this week's real post: nothing more to ask.
  if (fresh && st.test && st.prev && st.prev.week === feed.weekStart) return;
  if (fresh) {
    // A week that looks unfinished waits until LATE_TIME for the rest (the
    // board's end-of-day run), then is sent anyway with "Check before posting".
    const from = (feed.problems || []).length && !st.test ? s.lateTime : s.askTime;
    if (now >= at(dayBefore(monday, s.askDay), from)) ask(feed, st, false);
    return;
  }
  if (feed.hash === st.hash) return;

  // Next week changed since the email went out.
  if (st.status === "posted") {
    if (st.changedNotified === feed.hash) return;
    st.changedNotified = feed.hash;
    saveState(st);
    tell("The specials changed after the post went out", [
      `Next week's specials changed on the website after the post went up on Facebook${st.ig ? " and Instagram" : ""}. The post was not changed.`,
      `Fix the post by hand if it matters (Facebook: edit the post's text; the picture can't be changed, so delete it and post the new one from /studio/downloads/ instead).`,
      `The website now says:\n\n${feed.caption}`,
    ], admin());
    return;
  }
  ask(feed, st, true);
}

function fetchFeed() {
  const s = settings();
  const res = UrlFetchApp.fetch(`${s.feedUrl}?t=${Date.now()}`, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) {
    console.warn(`The website answered ${res.getResponseCode()} for the weekly post.`);
    return null;
  }
  const feed = JSON.parse(res.getContentText());
  return feed && feed.weekStart && feed.images && feed.images.length ? feed : null;
}

// ------------------------------------------------------------ the email ---

function ask(feed, st, changed) {
  const s = settings();
  const list = approvers();
  if (!list.length) throw new Error("No one to ask: set APPROVERS in Script properties.");

  // The last real post, for "Outdated. Thank You".
  const prev = st.status === "posted" && !st.test && st.fb ? { week: st.week, fbId: st.fb.id } : st.prev || null;
  // One email per address. People who share an inbox share a link, which
  // signs as "Someone at the cafe" (who exactly doesn't matter, Mitch 2026-12-02).
  const groups = {};
  list.forEach((p) => {
    const k = p.email.toLowerCase();
    (groups[k] = groups[k] || { email: p.email, names: [] }).names.push(p.name);
  });
  const tokens = {};
  const sendTo = {};
  Object.keys(groups).forEach((k) => {
    const t = Utilities.getUuid();
    tokens[t] = groups[k].names.length > 1 ? "Someone at the cafe" : groups[k].names[0];
    sendTo[t] = groups[k];
  });

  const next = {
    week: feed.weekStart,
    hash: feed.hash,
    feed: { weekStart: feed.weekStart, weekEnd: feed.weekEnd, images: feed.images, caption: feed.caption, days: feed.days, usualPrice: feed.usualPrice, problems: feed.problems || [] },
    status: "asked",
    tokens,
    askedAt: new Date().toISOString(),
    test: s.test,
    prev,
  };
  saveState(next);

  const images = inlinePictures(feed);
  const files = s.byHand ? attachedPictures(feed) : [];
  const when = s.postDay && s.postTime ? `on ${s.postDay} at ${s.postTime.replace(/^0/, "")}` : "as soon as someone approves it";
  const label = s.byHand ? "Open it to say it's posted, fix or skip" : "Open it to post, fix or skip";
  const intro = s.byHand
    ? `<p>Here is next week's lunch specials post, to <strong>post by hand</strong> on Facebook and Instagram: save the pictures (attached to this email, and on the page the button opens) and copy the caption below. Then press <strong>I posted it</strong> on the page, so everyone knows it's done. Remember to edit last week's post to start "Outdated. Thank You".</p>`
    : `<p>Here is next week's lunch specials post. It goes on Facebook${s.igUserId === "none" ? "" : " and Instagram"} ${esc(when)}. Nothing is posted until one of you approves it.</p>`;
  Object.keys(tokens).forEach((t) => {
    const person = sendTo[t];
    const link = approvalLink(t);
    MailApp.sendEmail({
      to: person.email,
      name: "The Café",
      subject: threadSubject(feed, s.test),
      htmlBody: emailHtml([
        `<p style="font-size:17px"><strong>${changed ? "Changed: please approve again" : "Please approve"}</strong></p>`,
        changed ? `<p><strong>The specials changed</strong>, so here is the post again. Any earlier approval is cancelled.</p>` : "",
        checkBox(feed.problems),
        intro,
        button(link, label),
        images.html,
        `<p style="white-space:pre-wrap;font-size:15px;line-height:1.45;background:#FAF7F2;padding:14px;border-radius:8px">${esc(feed.caption)}</p>`,
        button(link, label),
        `<p style="color:#666;font-size:13px">A newer email replaces this one.${s.test ? " TEST: Facebook gets a hidden post only you can see by its link, and Instagram is skipped." : ""}</p>`,
      ]),
      inlineImages: images.blobs,
      attachments: files,
    });
  });
}

function inlinePictures(feed) {
  const blobs = {};
  const html = feed.images.map((img, i) => {
    try {
      blobs[`pic${i}`] = UrlFetchApp.fetch(img.png).getBlob().setName(`${img.slug}.png`);
      return `<p><img src="cid:pic${i}" alt="" style="width:100%;max-width:540px;border-radius:8px"></p>`;
    } catch (e) {
      return `<p><a href="${esc(img.png)}">Picture ${i + 1}</a></p>`;
    }
  }).join("");
  return { html, blobs };
}

/** The pictures as files to save (JPEG: Facebook and Instagram both take it), for posting by hand. */
function attachedPictures(feed) {
  const out = [];
  feed.images.forEach((img, i) => {
    try { out.push(UrlFetchApp.fetch(img.jpg || img.png).getBlob().setName(`specials-${feed.weekStart}-${i + 1}.${img.jpg ? "jpg" : "png"}`)); }
    catch (e) { console.warn(`Couldn't attach picture ${i + 1}: ${e.message}`); }
  });
  return out;
}

/** ownThread: not about the week in hand (e.g. next week isn't in yet). */
function tell(subject, paragraphs, to, ownThread) {
  const s = settings();
  const st = loadState();
  const test = s.test || st.test;
  const inThread = !ownThread && st.feed;
  const emails = approvers().map((p) => p.email.toLowerCase()).filter((e, i, a) => a.indexOf(e) === i);
  MailApp.sendEmail({
    to: to || emails.join(","),
    name: "The Café",
    subject: inThread ? threadSubject(st.feed, test) : `${test ? "[TEST] " : ""}${subject}`,
    htmlBody: emailHtml([
      inThread ? `<p style="font-size:17px"><strong>${esc(subject)}</strong></p>` : "",
      ...paragraphs.map((p) => `<p style="white-space:pre-wrap">${esc(p)}</p>`),
    ]),
  });
}

function problem(subject, e) {
  console.error(e && e.stack ? e.stack : e);
  MailApp.sendEmail({ to: admin(), name: "The Café", subject, body: `${e && e.message ? e.message : e}\n\nThe script's Executions list has the details.` });
}

function emailHtml(parts) {
  return `<div style="font-family:Arial,sans-serif;color:#22323A;max-width:560px">${parts.join("")}</div>`;
}
function button(href, label) {
  return `<p><a href="${esc(href)}" style="display:inline-block;background:#C0392F;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;
}
function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ------------------------------------------------------------- the page ---

/** The status line, in words. */
function statusWords(st) {
  return {
    asked: "Waiting for someone to approve it.",
    approved: `Approved by ${st.approvedBy}. It goes up ${st.postAt ? whenWords(new Date(st.postAt)) : "now"}.`,
    rejected: `${st.rejectedBy} chose not to post it. You can still post it, or fix it.`,
    fixing: `${st.fixedBy} sent a fix. A new email with the new post comes in about 15 minutes.`,
    posted: st.byHand ? `Posted by hand (${esc(st.approvedBy)} said so).` : `Posted${st.fb && st.fb.link ? ` (<a href="${esc(st.fb.link)}">see it on Facebook</a>)` : ""}.`,
    failed: `Posting didn't work: ${esc(st.error || "")}. Mitch has been emailed.`,
  }[st.status] || "";
}

const json = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

/**
 * The page the email's link opens. With api=1 it answers the website's
 * approval page (/studio/weekly-post) with the post as JSON instead; that
 * page fetches it with no Google sign-in.
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const t = p.t || "";
  const st = loadState();
  const name = st.tokens && st.tokens[t];
  if (p.api) {
    if (!name) return json({ ok: false, outOfDate: true });
    const f = st.feed;
    return json({
      ok: true,
      week: weekWords(f),
      test: !!st.test,
      byHand: !!settings().byHand,
      status: st.status,
      statusText: statusWords(st).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">"),
      fbLink: st.fb && st.fb.link || "",
      open: ["asked", "rejected"].includes(st.status),
      images: f.images,
      caption: f.caption,
      days: f.days,
      usualPrice: f.usualPrice,
      problems: f.problems || [],
    });
  }
  const page = (body) => HtmlService.createHtmlOutput(pageHtml(body))
    .setTitle("The Café weekly post")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
  if (!name) return page(`<h1>This link is out of date</h1><p>A newer email about the weekly post has gone out. Use the link in that one.</p>`);

  const f = st.feed;
  const status = statusWords(st);

  const days = f.days.map((d, i) => `
    <fieldset>
      <legend>${esc(words(d.date, "EEEE, MMMM d"))}${d.missing ? " (not filled in yet)" : ""}</legend>
      <label>Plate <input name="special" data-i="${i}" value="${esc(d.special || "")}"></label>
      <label class="tick"><input type="checkbox" name="anySide" data-i="${i}"${d.anySide ? " checked" : ""}> Choice of side</label>
      <label>Sides, with commas between <input name="sides" data-i="${i}" value="${esc((d.sides || []).join(", "))}"></label>
      <label>Soup <input name="soup" data-i="${i}" value="${esc(d.soup || "")}"></label>
      <label>Price (blank = the usual $${esc(f.usualPrice)}) <input name="price" data-i="${i}" inputmode="decimal" value="${d.price ? esc(d.price) : ""}"></label>
      <label>Closed? Say why, or leave blank <input name="closed" data-i="${i}" value="${d.closed === true ? "Closed" : esc(d.closed || "")}"></label>
      <label>A line for the day (optional) <input name="message" data-i="${i}" value="${esc(d.message || "")}"></label>
    </fieldset>`).join("");

  const open = ["asked", "rejected"].includes(st.status);
  return page(`
    <h1>Lunch specials post, ${esc(weekWords(f))}${st.test ? " (TEST)" : ""}</h1>
    <p class="status">${status}</p>
    ${open ? checkBox(f.problems) : ""}
    ${open && f.images.length > 1 ? `<label class="tick"><input type="checkbox" id="photos" checked> Post the food photos too (the second picture)</label>` : ""}
    ${open ? `<div class="actions">
      <button class="go" onclick="act('approve')">${settings().byHand ? "I posted it" : "Post it"}</button>
      <button onclick="act('reject')">Don't post</button>
      <button onclick="document.getElementById('fix').hidden=false;this.scrollIntoView()">Fix something</button>
    </div>` : ""}
    <p id="msg" role="status"></p>
    ${f.images.map((img) => `<img src="${esc(img.png)}" alt="">`).join("")}
    <p class="cap">${esc(f.caption)}</p>
    <form id="fix" hidden onsubmit="sendFix(event)">
      <h2>Fix something</h2>
      <p>Change what's wrong and press Send the fix. It goes on the website and the kitchen board, the post is remade, and a new email comes in about 15 minutes.</p>
      ${days}
      <button class="go" type="submit">Send the fix</button>
    </form>
    <script>
      const T = ${JSON.stringify(t)};
      const days = ${JSON.stringify(f.days)};
      const PROBLEMS = ${JSON.stringify(f.problems || [])};

      function busy(on, text) {
        document.querySelectorAll('button').forEach((b) => b.disabled = on);
        document.getElementById('msg').textContent = text || '';
      }
      function done(text) { busy(false, text); document.querySelectorAll('.actions, #fix').forEach((x) => x.hidden = true); }
      function act(what) {
        if (what === 'reject' && !confirm("Don't post this week's specials?")) return;
        if (what === 'approve' && PROBLEMS.length && !confirm(PROBLEMS.join("
") + "

Post it anyway?")) return;
        busy(true, what === 'approve' ? 'Posting…' : 'Saving…');
        const ph = document.getElementById('photos');
        google.script.run.withSuccessHandler(done).withFailureHandler((e) => busy(false, e.message))[what](T, { photos: ph ? ph.checked : true });
      }
      function sendFix(ev) {
        ev.preventDefault();
        const out = days.map((d) => ({ date: d.date }));
        document.querySelectorAll('#fix input').forEach((el) => {
          const d = out[+el.dataset.i];
          if (el.type === 'checkbox') d[el.name] = el.checked;
          else d[el.name] = el.value;
        });
        busy(true, 'Sending the fix…');
        google.script.run.withSuccessHandler(done).withFailureHandler((e) => busy(false, e.message)).fix(T, out);
      }
    </script>`);
}

/** "Check before posting" with what looks unfinished, or nothing. */
function checkBox(problems) {
  if (!problems || !problems.length) return "";
  return `<div style="background:#FFF4CC;border:2px solid #C0392F;border-radius:8px;padding:10px 14px;margin:10px 0">
    <p style="margin:4px 0"><strong>Check before posting:</strong></p>
    <ul style="margin:4px 0;padding-left:20px">${problems.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
    <p style="margin:4px 0">Fix something fills in what's missing. A day the cafe is closed: write the reason in its Closed box.</p>
  </div>`;
}

function pageHtml(body) {
  return `<!DOCTYPE html><html><head><base target="_top"><style>
    body{font-family:Arial,sans-serif;color:#22323A;background:#FAF7F2;margin:0;padding:16px;max-width:600px}
    h1{font-size:22px;color:#1F4552} h2{font-size:20px;color:#1F4552}
    img{width:100%;border-radius:8px;margin:8px 0;display:block}
    .cap{white-space:pre-wrap;background:#fff;padding:12px;border-radius:8px;line-height:1.45}
    .status{font-weight:bold}
    button{font-size:18px;padding:12px 16px;margin:4px 4px 4px 0;border-radius:8px;border:2px solid #2C5E70;background:#fff;color:#1F4552}
    button.go{background:#C0392F;border-color:#C0392F;color:#fff;font-weight:bold}
    button:disabled{opacity:.5}
    fieldset{border:1px solid #ccc;border-radius:8px;margin:12px 0;background:#fff}
    legend{font-weight:bold}
    label{display:block;margin:8px 0;font-size:15px}
    label input{display:block;width:100%;box-sizing:border-box;font-size:17px;padding:8px;margin-top:4px}
    label.tick input{display:inline;width:auto}
    #msg{font-weight:bold;color:#A02F26}
  </style></head><body>${body}</body></html>`;
}

// ------------------------------------------------ the page's three buttons ---

/**
 * The website's approval page sends its buttons here: a text/plain body of
 * { t, action: "approve" | "reject" | "fix", photos, days }. Text, not JSON,
 * so the browser sends it straight (no preflight) and with no sign-in.
 */
function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const t = String(b.t || "");
    let message;
    if (b.action === "approve") message = approve(t, { photos: b.photos !== false });
    else if (b.action === "reject") message = reject(t);
    else if (b.action === "fix") message = fix(t, b.days);
    else throw new Error("Unknown button.");
    return json({ ok: true, message });
  } catch (err) {
    return json({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function withToken(t, allowed) {
  const st = loadState();
  const name = st.tokens && st.tokens[t];
  if (!name) throw new Error("This link is out of date. Use the newest email.");
  if (allowed && !allowed.includes(st.status)) {
    throw new Error({ approved: `Already approved by ${st.approvedBy}.`, posted: "Already posted.", fixing: `${st.fixedBy} already sent a fix; a new email is on its way.` }[st.status] || "This can't be done now.");
  }
  return { st, name };
}

function approve(t, opts) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const { st, name } = withToken(t, ["asked", "rejected"]);
    // What they saw must still be what the website has.
    const feed = fetchFeed();
    if (feed && feed.weekStart === st.week && feed.hash !== st.hash) {
      ask(feed, st, true);
      return "The specials changed since this email, so nothing was posted. A new email is on its way.";
    }
    const s = settings();
    if (s.byHand) {
      st.status = "posted";
      st.byHand = true;
      st.approvedBy = name;
      st.postedAt = new Date().toISOString();
      saveState(st);
      tell(`${name} posted the specials post by hand`, [
        `${name} says next week's lunch specials post is up on Facebook${s.igUserId === "none" ? "" : " and Instagram"}, posted by hand.`,
        `If it isn't done yet: edit last week's post to start "Outdated. Thank You".`,
      ]);
      return "Marked as posted. Everyone has been emailed.";
    }
    let postAt = null;
    if (s.postDay && s.postTime) {
      const when = at(dayBefore(st.week, s.postDay), s.postTime);
      if (when > new Date()) postAt = when.toISOString();
    }
    // Leave the second picture (the food photos) off, when asked.
    if (opts && opts.photos === false && st.feed.images.length > 1) {
      st.feed.images = st.feed.images.slice(0, 1);
      st.noPhotos = true;
    }
    st.status = "approved";
    st.approvedBy = name;
    st.postAt = postAt;
    saveState(st);
    if (postAt) {
      tell(`${name} approved the specials post`, [`${name} approved next week's lunch specials post. It goes up ${whenWords(new Date(postAt))}.`]);
      return `Approved. It goes up ${whenWords(new Date(postAt))}. Everyone has been emailed.`;
    }
    const after = postNow(st);
    return after.status === "posted" ? `Posted. Everyone has been emailed.` : `Approved, but posting didn't work: ${after.error}. Mitch has been emailed.`;
  } finally {
    lock.releaseLock();
  }
}

function reject(t) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const { st, name } = withToken(t, ["asked"]);
    st.status = "rejected";
    st.rejectedBy = name;
    saveState(st);
    tell(`${name} chose not to post the specials`, [
      `${name} chose not to post next week's lunch specials. Nothing was posted.`,
      `To post it after all, or to fix it, open the link in the approval email again.`,
    ]);
    return "Not posted. Everyone has been emailed.";
  } finally {
    lock.releaseLock();
  }
}

function fix(t, days) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const { st, name } = withToken(t, ["asked", "rejected"]);
    const s = settings();
    if (!s.githubToken) throw new Error("Fixing from here isn't set up yet (GITHUB_TOKEN). Ask Mitch.");
    const known = new Set(st.feed.days.map((d) => d.date));
    const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 120);
    const out = (days || []).filter((d) => d && known.has(d.date)).map((d) => {
      const price = parseFloat(String(d.price || "").replace(/[$\s]/g, ""));
      const closed = clean(d.closed);
      return {
        date: d.date,
        special: clean(d.special),
        soup: clean(d.soup),
        anySide: d.anySide === true,
        sides: clean(d.sides).split(",").map((x) => x.trim()).filter(Boolean),
        price: price > 0 ? price : null,
        closed: closed ? (/^closed$/i.test(closed) ? true : closed) : false,
        message: clean(d.message),
      };
    });
    if (!out.length) throw new Error("Nothing to send.");
    const res = UrlFetchApp.fetch(`https://api.github.com/repos/${s.githubRepo}/dispatches`, {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: `Bearer ${s.githubToken}`, Accept: "application/vnd.github+json" },
      payload: JSON.stringify({ event_type: "specials-fix", client_payload: { days: out } }),
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() !== 204) throw new Error(`GitHub didn't take the fix (${res.getResponseCode()}). Mitch has been emailed.`);
    st.status = "fixing";
    st.fixedBy = name;
    st.fixedAt = new Date().toISOString();
    saveState(st);
    tell(`${name} sent a fix for the specials post`, [`${name} fixed next week's specials. A new email with the new post comes in about 15 minutes. The earlier email's link no longer works.`]);
    return "Fix sent. A new email comes in about 15 minutes.";
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------- the posting ---

function postNow(st) {
  const s = settings();
  const notes = [];
  try {
    const pageToken = getPageToken();
    st.fb = postFacebook(st.feed, pageToken, st.test);
    if (st.test) {
      // A full rehearsal that nobody outside sees: the hidden post, then each
      // step a real Friday takes, short of publishing on Instagram.
      notes.push("TEST: Facebook has a hidden post (only people with the link who manage the Page can see it).");
      try { markOutdated(st.fb.id, pageToken); notes.push(`TEST: marking a post "Outdated. Thank You" works (the hidden post now starts with it).`); }
      catch (e) { notes.push(`TEST PROBLEM: editing a post didn't work (${e.message}), so last week's post won't be marked.`); }
      const ig = igUser();
      if (!ig) notes.push("TEST: no Instagram account linked, so Instagram was skipped.");
      else {
        try { postInstagram(st.feed, ig, true); notes.push("TEST: Instagram took the pictures and caption and was ready to publish; it stopped there, so nothing went on Instagram."); }
        catch (e) { notes.push(`TEST PROBLEM: Instagram didn't work: ${e.message}`); }
      }
    } else {
      const ig = igUser();
      if (ig) {
        try { st.ig = postInstagram(st.feed, ig); }
        catch (e) { notes.push(`Instagram didn't work: ${e.message}. Post it there by hand.`); }
      }
      if (st.prev && st.prev.fbId) {
        try { markOutdated(st.prev.fbId, pageToken); notes.push(`Last week's post now starts "Outdated. Thank You".`); }
        catch (e) { notes.push(`Last week's post couldn't be changed (${e.message}). Edit it by hand to start "Outdated. Thank You".`); }
      }
    }
    st.status = "posted";
    st.postedAt = new Date().toISOString();
    saveState(st);
    tell(`The specials post is up`, [
      `${st.approvedBy} approved it and it's on Facebook${st.ig ? " and Instagram" : ""}.`,
      st.fb.link ? `Facebook: ${st.fb.link}` : "",
      st.ig && st.ig.link ? `Instagram: ${st.ig.link}` : "",
      ...notes,
    ].filter(Boolean));
  } catch (e) {
    st.status = "failed";
    st.error = e.message;
    saveState(st);
    problem("The specials post didn't go up", e);
    tell("The specials post didn't go up", [`It was approved, but posting didn't work: ${e.message}`, "Mitch has been emailed. Post it by hand from the email's pictures if it can't wait."]);
  }
  return st;
}

function graph(method, path, params, token) {
  const s = settings();
  const url = `https://graph.facebook.com/${s.graph}/${path}`;
  const options = { method, muteHttpExceptions: true };
  let full = url;
  if (method === "get") {
    const q = Object.keys(params || {}).map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`);
    q.push(`access_token=${encodeURIComponent(token)}`);
    full = `${url}?${q.join("&")}`;
  } else {
    options.payload = Object.assign({}, params, { access_token: token });
  }
  const res = UrlFetchApp.fetch(full, options);
  const json = JSON.parse(res.getContentText() || "{}");
  if (json.error) throw new Error(`Facebook said: ${json.error.message}`);
  return json;
}

/**
 * The Page's ID: PAGE_ID if it's set, otherwise looked up from the key (the
 * Pages the System User was given) and saved, so nobody has to find it.
 */
function pageId() {
  const s = settings();
  if (s.pageId) return s.pageId;
  if (!s.metaToken) throw new Error("META_TOKEN isn't set in Script properties.");
  const pages = graph("get", "me/accounts", { fields: "id,name" }, s.metaToken).data || [];
  if (!pages.length) throw new Error("The key can't see any Page. In Business Settings, give the System User the Page (README step 3), or set PAGE_ID.");
  if (pages.length > 1) throw new Error(`The key can see more than one Page (${pages.map((p) => `${p.name}: ${p.id}`).join(", ")}). Put the cafe's number in PAGE_ID.`);
  PROPS.setProperty("PAGE_ID", pages[0].id);
  return pages[0].id;
}

function getPageToken() {
  const s = settings();
  if (!s.metaToken) throw new Error("META_TOKEN isn't set in Script properties.");
  const page = graph("get", pageId(), { fields: "access_token" }, s.metaToken);
  if (!page.access_token) throw new Error("The System User can't post to the Page. In Business Settings, give it the Page with Create content.");
  return page.access_token;
}

function igUser() {
  const s = settings();
  if (s.igUserId === "none") return null;
  if (s.igUserId) return s.igUserId;
  const page = graph("get", pageId(), { fields: "instagram_business_account" }, s.metaToken);
  return page.instagram_business_account ? page.instagram_business_account.id : null;
}

function postFacebook(feed, pageToken, test) {
  const s = settings();
  // Each picture uploaded unpublished, then one post with them all.
  const ids = feed.images.map((img) => graph("post", `${pageId()}/photos`, { url: img.png, published: "false" }, pageToken).id);
  const params = { message: feed.caption, published: test ? "false" : "true" };
  ids.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  const post = graph("post", `${pageId()}/feed`, params, pageToken);
  let link = "";
  try { link = graph("get", post.id, { fields: "permalink_url" }, pageToken).permalink_url || ""; } catch (e) { /* the post is up either way */ }
  return { id: post.id, link };
}

/** With dryRun, does everything but the last step (publish): Instagram has no hidden posts. */
function postInstagram(feed, ig, dryRun) {
  const s = settings();
  const tok = s.metaToken;
  let container;
  if (feed.images.length === 1) {
    container = graph("post", `${ig}/media`, { image_url: feed.images[0].jpg, caption: feed.caption }, tok).id;
  } else {
    const children = feed.images.map((img) => graph("post", `${ig}/media`, { image_url: img.jpg, is_carousel_item: "true" }, tok).id);
    children.forEach((c) => waitReady(c, tok));
    container = graph("post", `${ig}/media`, { media_type: "CAROUSEL", children: children.join(","), caption: feed.caption }, tok).id;
  }
  waitReady(container, tok);
  if (dryRun) return { id: "", link: "" };
  const media = graph("post", `${ig}/media_publish`, { creation_id: container }, tok);
  let link = "";
  try { link = graph("get", media.id, { fields: "permalink" }, tok).permalink || ""; } catch (e) { /* posted either way */ }
  return { id: media.id, link };
}

function waitReady(id, tok) {
  for (let i = 0; i < 20; i++) {
    const st = graph("get", id, { fields: "status_code" }, tok).status_code;
    if (st === "FINISHED") return;
    if (st === "ERROR" || st === "EXPIRED") throw new Error(`Instagram couldn't take the picture (${st}).`);
    Utilities.sleep(3000);
  }
  throw new Error("Instagram took too long with the picture.");
}

function markOutdated(postId, pageToken) {
  const post = graph("get", postId, { fields: "message" }, pageToken);
  const msg = post.message || "";
  if (/^outdated/i.test(msg)) return;
  graph("post", postId, { message: `Outdated. Thank You\n\n${msg}` }, pageToken);
}

/**
 * Moves this script's weekly emails to the Trash in the cafe's own Gmail once
 * they are CLEAN_AFTER_DAYS old (default 7; 0 turns it off). Only messages
 * this account sent with this script's subjects; the Trash keeps them 30 days.
 * Other people's inboxes can't be reached. Runs once a day.
 */
const OUR_SUBJECTS = /^(\[TEST\] )?(Lunch specials post for |Next week's specials aren't on the website)/;
function cleanUp(force) {
  const days = parseInt(cfg("CLEAN_AFTER_DAYS", "7"), 10);
  if (!(days > 0)) return 0;
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  if (!force && PROPS.getProperty("CLEANED_ON") === today) return 0;
  PROPS.setProperty("CLEANED_ON", today);
  const cutoff = Date.now() - days * 86400000;
  const threads = GmailApp.search(`from:me older_than:${days}d (subject:"Lunch specials post for" OR subject:"specials aren't on the website")`, 0, 100);
  let n = 0;
  threads.forEach((th) => th.getMessages().forEach((m) => {
    if (m.isInTrash() || m.getDate().getTime() > cutoff || !OUR_SUBJECTS.test(m.getSubject())) return;
    m.moveToTrash();
    n++;
  }));
  return n;
}

// ------------------------------------------- run these from the editor ---

/** Runs the clean-up now and logs how many emails went to the Trash. */
function cleanUpNow() {
  console.log(`Moved ${cleanUp(true)} old weekly post email(s) to the Trash.`);
}

/** Once, after the settings are in: makes the 10-minute clock and checks everything. */
function setup() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "tick").forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("tick").timeBased().everyMinutes(10).create();
  checkSetup();
}

/** Checks every setting and says what's wrong, in the log and by email. */
function checkSetup() {
  const s = settings();
  const lines = [];
  const ok = (good, text) => lines.push(`${good ? "OK     " : "PROBLEM"}  ${text}`);
  try {
    const feed = fetchFeed();
    ok(!!feed, feed ? `Website: the post for ${weekWords(feed)} with ${feed.images.length} picture(s)` : `Website: can't read ${s.feedUrl}`);
    if (feed && (feed.problems || []).length) ok(true, `Website: that week isn't finished (the email will say so): ${feed.problems.join(" ")}`);
  } catch (e) { ok(false, `Website: ${e.message}`); }
  const list = approvers();
  ok(list.length > 0, `Approvers: ${list.map((p) => `${p.name} <${p.email}>`).join(", ") || "none (set APPROVERS)"}`);
  ok(!!s.webAppUrl, `Approval page: ${s.webAppUrl || "not deployed yet (Deploy > New deployment > Web app)"}`);
  ok(true, `Asks on ${s.askDay} from ${s.askTime}; posts ${s.postDay && s.postTime ? `on ${s.postDay} at ${s.postTime}` : "as soon as it's approved"}; TEST_MODE ${s.test ? "on" : "off"}`);
  if (s.byHand) ok(true, "Posting: by hand (POST_BY_HAND), so the Meta checks are skipped. The email attaches the pictures; I posted it on the page marks the week done");
  else try {
    // The key's permissions, so a missing tick shows now rather than on Friday.
    const granted = (graph("get", "me/permissions", {}, s.metaToken).data || []).filter((p) => p.status === "granted").map((p) => p.permission);
    const needed = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"];
    const missing = needed.filter((p) => granted.indexOf(p) < 0);
    ok(!missing.length, missing.length ? `Meta key: missing ${missing.join(", ")} (make a new key with them ticked, README step 3)` : "Meta key: has every permission it needs");
    const pt = getPageToken();
    const page = graph("get", pageId(), { fields: "name" }, pt);
    ok(true, `Facebook Page: ${page.name} (ID ${page.id || pageId()})`);
    try {
      const ig = igUser();
      if (!ig) ok(s.igUserId === "none", s.igUserId === "none" ? "Instagram: off (IG_USER_ID is none)" : "Instagram: no account linked to the Page");
      else ok(true, `Instagram: ${graph("get", ig, { fields: "username" }, s.metaToken).username}`);
    } catch (e) { ok(false, `Instagram: ${e.message}`); }
  } catch (e) { ok(false, `Facebook: ${e.message}`); }
  const keep = parseInt(cfg("CLEAN_AFTER_DAYS", "7"), 10);
  try {
    GmailApp.search("from:me", 0, 1);
    ok(true, keep > 0 ? `Clean-up: the weekly emails go to the Trash ${keep} days after they're sent` : "Clean-up: off (CLEAN_AFTER_DAYS is 0)");
  } catch (e) { ok(false, `Clean-up: can't reach Gmail (${e.message})`); }
  if (!s.githubToken) ok(false, "Fix something: GITHUB_TOKEN not set (the page will say to ask Mitch)");
  else {
    const res = UrlFetchApp.fetch(`https://api.github.com/repos/${s.githubRepo}`, { headers: { Authorization: `Bearer ${s.githubToken}` }, muteHttpExceptions: true });
    ok(res.getResponseCode() === 200, `Fix something: GitHub ${res.getResponseCode() === 200 ? `can reach ${s.githubRepo}` : `answered ${res.getResponseCode()}`}`);
  }
  const text = lines.join("\n");
  console.log(text);
  MailApp.sendEmail({ to: admin(), name: "The Café", subject: "Weekly post script: setup check", body: text });
  return text;
}

/**
 * A test you can run any day: emails the post that's on the website now (this
 * week's, if next week isn't in yet) with TEST in the subject. Approving it
 * makes a hidden Facebook post (link in the email) and skips Instagram. The
 * real Friday email still goes out as usual afterwards.
 */
function testNow() {
  const feed = fetchFeed();
  if (!feed) throw new Error("Can't read the weekly post from the website.");
  PROPS.setProperty("TEST_MODE", "yes");
  try { ask(feed, loadState(), false); } finally { PROPS.setProperty("TEST_MODE", "no"); }
}

/** Post an approved post again after fixing a setting (status "failed"). */
function retryPost() {
  const st = loadState();
  if (st.status !== "failed") throw new Error(`Nothing to retry: the post is ${st.status || "not started"}.`);
  postNow(st);
}

/**
 * Put this week's approved post on Facebook again, as a new public post
 * (Instagram is left alone). For a post that went up but that the public
 * can't see, e.g. made while the Meta app was still in Development: set the
 * app Live first, delete the hidden post on Facebook, then run this. It
 * takes the website's pictures and caption as they are now (a new look, a
 * fix), when they are still for the same week.
 */
function repostFacebook() {
  const st = loadState();
  if (st.status !== "posted" || st.test || !st.feed) throw new Error(`Nothing to repost: the post is ${st.status || "not started"}${st.test ? " (a test)" : ""}.`);
  const feed = fetchFeed();
  if (feed && feed.weekStart === st.week) {
    st.feed = Object.assign({}, st.feed, { images: feed.images, caption: feed.caption, days: feed.days });
    st.hash = feed.hash;
  }
  st.fb = postFacebook(st.feed, getPageToken(), false);
  saveState(st);
  console.log(`Posted again: ${st.fb.link || st.fb.id}`);
}

/** Forget everything about this week (asks again on the next tick, if it's time). */
function resetWeek() {
  const st = loadState();
  saveState({ prev: st.status === "posted" && !st.test && st.fb ? { week: st.week, fbId: st.fb.id } : st.prev || null });
}
