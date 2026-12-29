// Every address the board program answers: the two screens, /check, and
// their actions. What another device on the wifi may reach is narrow on
// purpose (NETWORK_PATHS); everything else answers this PC alone.
const fs = require("fs");
const path = require("path");
const { DIR, DEV, cfg } = require("./config");
const { localDate, dayWords } = require("./util");
const { live } = require("./live");
const { catalog, loadCatalog, modifierListsByName } = require("./catalog");
const { bump, bumped, platesDone, handedOff, canceled, sentNow, byHand, doneAtFront, keepOnFront, pinned, autoOff, dueSeen, newTime, state, unbump, saveState, setSkip, skipSummary } = require("./state");
const { poll, repoll, watched, snapshot, frontSnapshot, lastCleared, lastHandedOff, startDemo, endDemo, resetDay } = require("./orders");
const { recordHistoryNow, historyReport, todayView, historyDays } = require("./stats");
const surveys = require("./surveys");
const taxExempt = require("./tax-exempt");
const cashTips = require("./cash-tips");
const { dessertItems, saveDesserts, saveDessertPhoto, newDessert } = require("./desserts");
const { RETRY_MINUTES, pullSite, planView, savePlanDays } = require("./specials/plan");
const { applyToday, recheckToday } = require("./specials/today");
const { plan } = require("./specials/plan");

// The days just saved on Specials, checked against the website's spelling
// list (src/_lib/spelling.js): "Thu Dec 10: "Krout" (Kraut?)", or "" when
// every word is known or the website isn't beside the board.
function spellingOf(dates) {
  let sp;
  try { sp = require(path.join(DIR, "..", "src", "_lib", "spelling.js")); } catch { return ""; }
  const lines = [];
  for (const date of dates) {
    const d = plan.days[date];
    if (!d) continue;
    const text = [...Object.values(d.items || {}).map((it) => it && it.today), ...(d.sides || []), d.defaultSide, d.message,
      typeof d.closed === "string" ? d.closed : ""].filter(Boolean).join(" · ");
    const odd = sp.unknownWords(text);
    if (odd.length) lines.push(`${dayWords(date)}: ${odd.map(sp.wordLine).join(", ")}`);
  }
  return lines.join("; ");
}
const { photoSetup, savePhotoPost, savedPhotos, savedPhotoFile, deleteSavedPhotos, clearBackedUpPhotos } = require("./photo-post");
const { allPhotos, photoFile } = require("./specials/photos");
const { backupNow } = require("./backup");
const { offsiteStatus, pushOffsite } = require("./offsite");
const { checkPage } = require("./check");
const { syncNow, saveReservation, actOn, markSeated, manageView } = require("./reservations");
const { power, checkUpdates, boardCheckedIn, cancelQueuedUpdate } = require("./system");

const BOARD_FILE = path.join(DIR, "board.html");
const FRONT_FILE = path.join(DIR, "front.html");
const TODAY_FILE = path.join(DIR, "today.html");

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

// Up to 20 MB: photos arrive as base64 in JSON. A dessert photo is shrunk
// to about 1600px first, Photo post's to 2000px plus the finished post, so
// one to three MB is usual.
const MAX_BODY = 20 * 1024 * 1024;
function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > MAX_BODY) { data = ""; req.destroy(); }
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(data || "{}"));
      } catch {
        resolve({});
      }
    });
  });
}

// Power menu: close the board window, restart or shut down this PC.
//
// Only the board page itself may ask. The server listens on 127.0.0.1, but
// any web page open in any browser on this PC could still send a request to
// localhost, so the request must carry the X-Kitchen-Board header (a page
// from another site can't add a custom header without a preflight, which
// this server never answers) and, if the browser sent an Origin, it must be
// this board's own.
function fromBoard(req) {
  if (!isLocal(req)) return false;
  if (req.headers["x-kitchen-board"] !== "1") return false;
  const origin = req.headers.origin;
  return !origin || origin === `http://localhost:${cfg.port}` || origin === `http://127.0.0.1:${cfg.port}`;
}

// A request from this PC itself (the kitchen board), as opposed to another
// device on the wifi (the front page).
function isLocal(req) {
  const a = req.socket.remoteAddress || "";
  return a === "127.0.0.1" || a === "::1" || a === "::ffff:127.0.0.1";
}

// What another device on the wifi (or the owner's phone over Tailscale) may
// reach: the front page, the phone page (/today) and their own actions. With frontKey set, it must also carry ?key=<frontKey>.
const NETWORK_PATHS = new Set(["/front", "/today", "/api/front", "/api/front-today", "/api/handoff", "/api/cancel-unpaid", "/api/send-to-kitchen", "/api/front-skip", "/api/front-skip-save", "/api/front-unlock", "/api/front-desserts", "/api/front-desserts-save", "/api/front-dessert-photo", "/api/front-dessert-new", "/api/handoff-undo", "/api/unhandoff", "/api/front-update", "/api/front-reset", "/api/front-plan", "/api/front-plan-save", "/api/front-report", "/api/front-survey", "/api/front-survey-import", "/api/front-survey-remove", "/api/front-survey-website", "/api/front-photo", "/api/front-photo-save", "/api/front-saved-photos", "/api/front-saved-photo", "/api/front-saved-photos-delete", "/api/front-saved-photos-clear", "/api/front-photo-file", "/api/front-backup", "/api/front-reservations", "/api/front-reservation-save", "/api/front-reservation-act", "/api/reservation-seated", "/api/front-pin", "/api/front-print-report", "/api/front-signs", "/api/front-signs-post", "/api/front-mail-report", "/api/front-mail-report-save", "/api/front-mail-report-send", "/api/front-tax-exempt", "/api/front-tax-exempt-save", "/api/front-tax-exempt-not", "/api/front-tax-exempt-add", "/api/front-tax-exempt-remove", "/api/front-cash-tips", "/api/front-day", "/api/front-day-tick", "/api/front-day-desserts", "/api/front-day-desserts-save", "/api/front-day-cookies", "/api/front-day-cookies-zero", "/api/front-day-drawer", "/api/front-day-report", "/api/front-day-shutdown", "/api/front-cash-tips-save", "/api/front-counts", "/api/front-counts-save", "/api/front-invoice-list", "/api/front-invoice", "/api/front-invoice-save", "/api/front-invoice-pdf"]);
// The front page's home-screen icon and app manifest: what a phone fetches to
// put /front on its home screen. Nothing in them is private, and a phone
// fetches the icons without the page's ?key=, so they never need it.
const APP_FILES = {
  "/front.webmanifest": null, // built per request, see below
  "/today.webmanifest": null,
  "/front-icon-180.png": "icon-180.png",
  "/front-icon-192.png": "icon-192.png",
  "/front-icon-512.png": "icon-512.png",
  "/front-wordmark.svg": "wordmark.svg", // drawn into Photo post's pictures
};

// The screens' stylesheets and the front page's Manage jobs (front/*.js).
// Colours and code, nothing private, so like the icons they need no ?key=.
// Never cached: after an update the pages get the new ones straight away.
const STATIC = {
  "/kitchen.css": "kitchen.css",
  "/christmas.css": "christmas.css",
  "/christmas.js": "christmas.js",
  "/front/manage.css": "front/manage.css",
  "/front/dark.css": "front/dark.css",
  "/front/specials.js": "front/specials.js",
  "/front/photo-post.js": "front/photo-post.js",
  "/front/reports.js": "front/reports.js",
  "/front/survey.js": "front/survey.js",
  "/front/desserts.js": "front/desserts.js",
  "/front/counts.js": "front/counts.js",
  "/front/leave-off.js": "front/leave-off.js",
  "/front/saved-photos.js": "front/saved-photos.js",
  "/front/reservations.js": "front/reservations.js",
  "/front/print-report.js": "front/print-report.js",
  "/front/signs.js": "front/signs.js",
  "/front/ticket-names.js": "front/ticket-names.js",
  "/front/ticket-names.html": "front/ticket-names.html",
  "/front/tax-exempt.js": "front/tax-exempt.js",
  "/front/cash-tips.js": "front/cash-tips.js",
  "/front/day-lists.js": "front/day-lists.js",
  "/front/invoice.js": "front/invoice.js",
};

// Wrong update PINs from /front: after 5 in 10 minutes, refuse for 10.
let pinFails = [];
let pinLockedUntil = 0;

// null if the PIN is right, else what to tell the person.
function pinRefusal(pin) {
  const now = Date.now();
  if (!cfg.updatePin) return "Not set up: add \"updatePin\" to config.json on the kitchen PC.";
  if (now < pinLockedUntil) return "Too many wrong PINs. Try again in 10 minutes.";
  if (String(pin || "") !== String(cfg.updatePin)) {
    pinFails = pinFails.filter((t) => now - t < 10 * 6e4).concat(now);
    if (pinFails.length >= 5) { pinLockedUntil = now + 10 * 6e4; pinFails = []; }
    console.log(`Front page: wrong PIN (${new Date().toLocaleTimeString()}).`);
    return "Wrong PIN.";
  }
  pinFails = [];
  return null;
}

function networkAllowed(req, url) {
  if (req.method === "GET" && (url.pathname in APP_FILES || url.pathname in STATIC)) return true;
  if (!NETWORK_PATHS.has(url.pathname)) return false;
  return !cfg.frontKey || url.searchParams.get("key") === cfg.frontKey;
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");

  if (!isLocal(req) && !networkAllowed(req, url)) {
    // The kitchen board's address opened from a laptop: send it to the
    // front page rather than a bare refusal.
    if (req.method === "GET" && url.pathname === "/" && !cfg.frontKey) {
      res.writeHead(302, { Location: "/front" });
      return res.end();
    }
    return send(res, 403, "This page only opens on the kitchen PC. The front page is /front.", "text/plain; charset=utf-8");
  }

  // Someone's here: a press on the board (every POST is one), or the front
  // page or Today open. The closed-day off leaves today alone.
  if (req.method === "POST" || (req.method === "GET" && url.pathname === "/api/front")) require("./auto-off").used();

  if (req.method === "GET" && url.pathname === "/front") {
    return send(res, 200, fs.readFileSync(FRONT_FILE, "utf8"), "text/html; charset=utf-8");
  }
  // The owner's phone page: the day's numbers on top, then the open orders.
  if (req.method === "GET" && url.pathname === "/today") {
    return send(res, 200, fs.readFileSync(TODAY_FILE, "utf8"), "text/html; charset=utf-8");
  }
  // Added to a phone's home screen, /front (or /today) opens like an app:
  // its own icon, full screen, no address bar. start_url carries the key
  // when the page asking for the manifest had the right one, so the icon
  // keeps working with frontKey set.
  if (req.method === "GET" && (url.pathname === "/front.webmanifest" || url.pathname === "/today.webmanifest")) {
    const key = cfg.frontKey && url.searchParams.get("key") === cfg.frontKey ? `?key=${encodeURIComponent(cfg.frontKey)}` : "";
    const today = url.pathname === "/today.webmanifest";
    return send(res, 200, {
      name: today ? "The Café · Today" : "The Café · Front",
      short_name: today ? "Café Today" : "Café Front",
      start_url: `/${today ? "today" : "front"}${key}`,
      scope: "/",
      display: "standalone",
      background_color: "#FAF7F2",
      theme_color: "#1F4552",
      icons: [
        { src: "/front-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
        { src: "/front-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      ],
    }, "application/manifest+json; charset=utf-8");
  }
  if (req.method === "GET" && STATIC[url.pathname]) {
    const file = STATIC[url.pathname];
    return send(res, 200, fs.readFileSync(path.join(DIR, file), "utf8"),
      file.endsWith(".css") ? "text/css; charset=utf-8" : file.endsWith(".html") ? "text/html; charset=utf-8" : "text/javascript; charset=utf-8");
  }
  if (req.method === "GET" && APP_FILES[url.pathname]) {
    res.writeHead(200, { "Content-Type": url.pathname.endsWith(".svg") ? "image/svg+xml" : "image/png", "Cache-Control": "max-age=86400" });
    return res.end(fs.readFileSync(path.join(DIR, APP_FILES[url.pathname])));
  }
  if (req.method === "GET" && url.pathname === "/api/front") {
    watched(); // after hours, someone looking keeps Square checked at full speed
    return send(res, 200, frontSnapshot());
  }
  if (req.method === "POST" && url.pathname === "/api/handoff") {
    const { id, done } = await readBody(req);
    if (typeof id !== "string" || !id) return send(res, 400, { error: "id required" });
    handedOff[id] = new Date().toISOString();
    byHand[id] = handedOff[id];
    // Held on an order still cooking: the front is pressing the kitchen's
    // Done too (client 2026-11-10), so it leaves the board. The front's Undo
    // puts it back on both.
    if (done && !bumped[id]) {
      delete platesDone[id];
      bump(id, false);
      doneAtFront[id] = handedOff[id];
    }
    saveState();
    return send(res, 200, frontSnapshot());
  }
  // An unpaid order that was never going to be paid (card declined, sale
  // abandoned): off the kitchen board and the front page at once. It goes
  // on the front's Undo list like a hand-off, so a wrong tap comes back.
  if (req.method === "POST" && url.pathname === "/api/cancel-unpaid") {
    const { id } = await readBody(req);
    if (typeof id !== "string" || !id) return send(res, 400, { error: "id required" });
    const at = new Date().toISOString();
    canceled[id] = at;
    handedOff[id] = at;
    saveState();
    console.log(`Front page: unpaid order ...${id.slice(-4)} canceled (${new Date().toLocaleTimeString()}).`);
    return send(res, 200, frontSnapshot());
  }
  // Pin on the front page: first in its list on every device, and it never
  // clears itself. No PIN, like Handed off.
  if (req.method === "POST" && url.pathname === "/api/front-pin") {
    const { id, on } = await readBody(req);
    if (typeof id !== "string" || !id) return send(res, 400, { error: "id required" });
    if (on) pinned[id] = pinned[id] || new Date().toISOString();
    else delete pinned[id];
    saveState();
    return send(res, 200, frontSnapshot());
  }
  // An order not on the kitchen board yet, onto it now: a DoorDash order
  // whose Dasher is at the counter before DoorDash has named them in Square
  // (client 2026-11-03), or a pickup whose customer is here early (Mitch
  // 2026-11-19), or the kitchen wants to start it anyway.
  if (req.method === "POST" && url.pathname === "/api/send-to-kitchen") {
    const { id } = await readBody(req);
    if (typeof id !== "string" || !id) return send(res, 400, { error: "id required" });
    sentNow[id] = new Date().toISOString();
    saveState();
    console.log(`Front page: order ...${id.slice(-4)} sent to the kitchen early (${new Date().toLocaleTimeString()}).`);
    return send(res, 200, frontSnapshot());
  }
  // Change a pickup time (Mitch 2026-12-17): a customer calls to come later,
  // or earlier, or a phone order rung up without a time gets one. time is
  // "13:15" today, or empty for the order's own time again. No PIN, like
  // Send to kitchen now. The kitchen board goes by the new time. An online
  // pickup (not DoorDash's) is changed in Square too, with squareStatus on;
  // if Square won't take it, the board still goes by it, and the front is
  // told. Not a DoorDash delivery: DoorDash sets that.
  if (req.method === "POST" && url.pathname === "/api/front-time") {
    const body = await readBody(req);
    const id = String(body.id || "").replace(/\+\d+$/, ""); // an added-items card is its order's
    const t = live.all.find((x) => x.id === id);
    if (!t) return send(res, 200, { ok: false, message: "That order isn't on the board any more." });
    if (t.kind === "DELIVERY") return send(res, 200, { ok: false, message: "DoorDash sets a delivery's time; change it in DoorDash." });
    // The order's time in Square (or its name) now, and before any change here.
    const entry = t.timeMoved ? newTime[id] : null;
    const current = entry ? entry.from || null : t.dueAt || null;
    const orig = entry ? ("was" in entry ? entry.was : entry.from || null) : current;
    let want = orig;
    if (body.time) {
      const m = /^(\d{1,2}):(\d{2})$/.exec(String(body.time));
      if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return send(res, 200, { ok: false, message: "Give it a time, like 12:30 PM." });
      const at = new Date();
      at.setHours(Number(m[1]), Number(m[2]), 0, 0);
      want = orig && Math.abs(at - Date.parse(orig)) < 6e4 ? orig : at.toISOString();
    }
    const at = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "no time");
    const same = (a, b) => (a || null) === (b || null) || (a && b && Math.abs(Date.parse(a) - Date.parse(b)) < 6e4);
    // Square: an online pickup of its own, when the time it has isn't it already.
    let inSquare = null, squareError = null;
    if (cfg.squareStatus && !t.demo && t.kind === "PICKUP" && !/doordash/i.test(t.source || "") && want && !same(want, current)) {
      try {
        await require("./square-status").setPickupTime(id, want);
        inSquare = true;
      } catch (err) {
        squareError = err.message;
        console.error(`Front page: order ...${id.slice(-4)} (${t.label}): Square didn't take the new pickup time (${err.message}); the board goes by it anyway.`);
      }
    }
    const now = new Date().toISOString();
    const squareHas = inSquare ? want : current;
    if (same(want, squareHas) && same(squareHas, orig)) delete newTime[id];
    else newTime[id] = { from: squareHas, to: want, was: orig, at: now };
    // Not a time changed in Square: nothing done is undone (lib/orders.js
    // retimed). One sent to the kitchen early waits for its new time.
    if (want) dueSeen[id] = { due: want, at: now };
    delete sentNow[id];
    saveState();
    console.log(`Front page: order ...${id.slice(-4)} (${t.label}) due ${at(t.dueAt)} -> ${at(want)}${same(want, orig) ? " (its own time again)" : ""}${inSquare ? ", in Square too" : ""} (${new Date().toLocaleTimeString()}).`);
    await repoll();
    const message = inSquare ? `Changed in Square too: the order says ${at(want)} there. Square may not tell the customer, so call them if they need to know.`
      : squareError ? `The kitchen board goes by ${at(want)}, but Square didn't take it (${squareError}), so the order still says ${at(current)} there. Call the customer if they need to know.`
      : null;
    return send(res, 200, { ok: true, message, warn: !!squareError, ...frontSnapshot() });
  }
  // Desserts, behind the PIN: read (photos, kinds and counts, options), save
  // kinds and options, replace a photo, and make a new dessert.
  if (req.method === "POST" && /^\/api\/front-dessert(s|s-save|-photo|-new)$/.test(url.pathname)) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      if (url.pathname === "/api/front-desserts") return send(res, 200, { ok: true, items: require("./signs").withSignSettings(await dessertItems()) });
      if (url.pathname === "/api/front-dessert-photo") {
        await loadCatalog();
        await saveDessertPhoto(body.itemId, body.photo);
        return send(res, 200, { ok: true, message: "Photo saved. Online ordering shows it within a few minutes." });
      }
      if (url.pathname === "/api/front-dessert-new") {
        const name = await newDessert(body);
        return send(res, 200, { ok: true, message: `${name} is in Square, under Desserts. Online ordering shows it within a minute or so.` });
      }
      await loadCatalog();
      const saved = await saveDesserts({ kinds: body.kinds, lists: body.lists, pos: body.pos });
      // The sign names and treats are the signs', kept here, not Square's.
      const signed = require("./signs").saveSignSettings({ names: body.signNames, treats: body.treats });
      const said = [
        saved.length ? `Saved in Square: ${saved.join(", ")}. Online ordering updates within a minute or so.` : "",
        signed.length ? `For the signs: ${signed.join(", ")}.` : "",
      ].filter(Boolean);
      return send(res, 200, { ok: true, message: said.length ? said.join(" ") : "Nothing changed." });
    } catch (err) {
      console.error(`Desserts: ${err.message}`);
      if (err.plain) return send(res, 200, { ok: false, message: err.message });
      const conflict = /409|VERSION_MISMATCH|version/i.test(err.message);
      // A kind marked sold out on the iPad: Square won't let another program
      // touch that item until the iPad takes the mark off.
      const soldOut = /may not be changed in place/i.test(err.message);
      return send(res, 200, { ok: false, message: conflict
        ? "Someone changed that in Square a moment ago. Open Desserts again."
        : soldOut
          ? "Square won't take that change to this dessert from here. If it's marked sold out on the iPad, take the mark off there and save again."
          : `Square didn't take it: ${err.message}` });
    }
  }
  // Counts, behind the PIN (lib/counts.js): what's counted and what's left,
  // and a count set, changed or stopped.
  if (req.method === "POST" && (url.pathname === "/api/front-counts" || url.pathname === "/api/front-counts-save")) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    const counts = require("./counts");
    try {
      if (url.pathname === "/api/front-counts") return send(res, 200, { ok: true, pools: counts.countsView() });
      const said = await counts.saveCounts(body.changes);
      return send(res, 200, { ok: true, message: said.length ? `${said.join(". ")}. Square shows each size sold out once there isn't enough left for it.` : "Nothing changed." });
    } catch (err) {
      console.error(`Counts: ${err.message}`);
      if (err.plain) return send(res, 200, { ok: false, message: err.message });
      return send(res, 200, { ok: false, message: /may not be changed in place/i.test(err.message)
        ? "Square won't take that change from here. If it's marked sold out on the iPad, take the mark off there and save again."
        : `Square didn't take it: ${err.message}` });
    }
  }
  // Reservations, behind the PIN: the book (Google's new requests fetched
  // first), a new or changed reservation, and Accept / Decline / Cancel /
  // Seated and the rest. A change that emails the customer waits for Google
  // so the front can say whether it went.
  if (req.method === "POST" && /^\/api\/front-reservation(s|-save|-act)$/.test(url.pathname)) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      // Google gets a few seconds to hand over new requests; a slow one
      // carries on behind the screen (it's checked every 2 minutes anyway).
      if (url.pathname === "/api/front-reservations") {
        const done = await Promise.race([syncNow().then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))]);
        return send(res, 200, { ok: true, ...manageView(), stillChecking: !done });
      }
      const done = url.pathname === "/api/front-reservation-save"
        ? await saveReservation(body.reservation || {}, !!body.email)
        : { message: await actOn(String(body.id || ""), String(body.act || ""), !!body.email) };
      return send(res, 200, { ok: true, ...done, ...manageView() });
    } catch (err) {
      console.error(`Reservations: ${err.message}`);
      return send(res, 200, { ok: false, message: err.plain ? err.message : `Didn't work: ${err.message}` });
    }
  }
  // Seated, from the band at the top of the front page: no PIN, like
  // Handed off. Anything else about a reservation is in Manage.
  if (req.method === "POST" && url.pathname === "/api/reservation-seated") {
    const { id } = await readBody(req);
    if (typeof id !== "string" || !id) return send(res, 400, { error: "id required" });
    markSeated(id);
    return send(res, 200, frontSnapshot());
  }
  // Manage's first screen: is the PIN right? (Every action checks it again;
  // this only lets the front say "Wrong PIN" before showing the menu.)
  if (req.method === "POST" && url.pathname === "/api/front-unlock") {
    const refused = pinRefusal((await readBody(req)).pin);
    return send(res, 200, refused ? { ok: false, message: refused } : { ok: true });
  }
  // Leave off kitchen tickets, behind the PIN: read it (with a fresh read of
  // the Square catalog to choose from) and save it. A save applies at once,
  // to the tickets already up too.
  if (req.method === "POST" && (url.pathname === "/api/front-skip" || url.pathname === "/api/front-skip-save")) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    if (url.pathname === "/api/front-skip-save") {
      setSkip(body.skip || {});
      state.skipEdited = true;
      saveState();
      console.log(`Skip list changed from the front page (${new Date().toLocaleTimeString()}): ${skipSummary()}.`);
      await poll();
      return send(res, 200, { ok: true, message: "Saved. The kitchen board is updated." });
    }
    await loadCatalog();
    return send(res, 200, { ok: true, skip: state.skip, categories: catalog.categories, catalogError: catalog.error });
  }
  // Specials, behind the PIN: read the plan (with Square's sizes and prices
  // for the boxes, and today's names as Square has them) and save the days
  // the front changed. Saving today puts it into Square straight away; other
  // days go in on their morning. Through saveDaily, this is the board's only
  // write to Square besides Desserts.
  if (req.method === "POST" && (url.pathname === "/api/front-plan" || url.pathname === "/api/front-plan-save")) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      if (url.pathname === "/api/front-plan") {
        await pullSite(); // so the website's latest is what's shown
        // Square's lists for the plate's picker, but not the board's own.
        const own = new Set([...cfg.sideLists, cfg.leaveOffList, cfg.modifiersList, cfg.specialSideList].filter(Boolean).map((n) => n.trim().toLowerCase()));
        let squareLists = [];
        try {
          squareLists = [...(await modifierListsByName()).values()].map((l) => String(l.modifier_list_data.name || "").trim())
            .filter((n) => n && !own.has(n.toLowerCase())).sort((a, b) => a.localeCompare(b));
        } catch (err) { console.error(`Specials, Square's lists: ${err.message}`); }
        return send(res, 200, { ok: true, ...(await planView(squareLists)), photos: allPhotos() });
      }
      const saved = savePlanDays(body.days, body.notes, body.photos, new Set(allPhotos().map((p) => p.id)), body.lists, { mods: body.mods, extras: body.extras });
      const dates = [...new Set([...saved.days, ...saved.notes, ...saved.photos, ...saved.lists])].sort();
      if (!dates.length) return send(res, 200, { ok: true, message: "Nothing changed." });
      // Any change here: the next signs read Square and the website again.
      require("./square-cache").markStale();
      let message = `Saved: ${dates.map(dayWords).join(", ")}.`;
      if (saved.days.includes(localDate()) || saved.photos.includes(localDate()) || saved.lists.includes(localDate())) {
        const r = await recheckToday();
        message += r && r.error ? ` Today's didn't go into Square yet (${r.error}); the board tries again in ${RETRY_MINUTES} minutes.`
          : " Today's is in Square now.";
      }
      if (saved.days.some((d) => d > localDate())) message += " The rest go into Square by themselves on the morning of each day.";
      // The days saved go to the website through the GitHub backup (plan.js,
      // siteExport); the site picks them up after 2pm and at the end of the
      // day (.github/workflows/specials-from-board.yml).
      if (saved.days.length && cfg.backupRepo) {
        pushOffsite();
        message += " The website gets them this afternoon (after 2pm) or by the end of the day.";
      } else if (saved.photos.length && cfg.backupRepo) pushOffsite(); // the pick backed up too
      // Words the website's spelling check doesn't know (Mitch 2026-12-02:
      // "Califlower" got printed), said before anything is printed from them.
      const spelling = spellingOf(saved.days);
      if (spelling) message += ` Check the spelling: ${spelling}. If a word is right, ask Mitch to add it to the word list.`;
      return send(res, 200, { ok: true, message, ...(spelling ? { warn: true } : {}) });
    } catch (err) {
      console.error(`Specials: ${err.message}`);
      return send(res, 200, { ok: false, message: err.plain ? err.message : `Didn't work: ${err.message}` });
    }
  }
  // Photo post, behind the PIN: what the screen starts from, and keeping
  // the photo and the finished post on this PC.
  if (req.method === "POST" && (url.pathname === "/api/front-photo" || url.pathname === "/api/front-photo-save")) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      if (url.pathname === "/api/front-photo") return send(res, 200, { ok: true, ...(await photoSetup()) });
      const name = savePhotoPost(body);
      return send(res, 200, { ok: true, message: `Kept on the kitchen PC for the website (data\\photos\\${name}).` });
    } catch (err) {
      console.error(`Photo post: ${err.message}`);
      return send(res, 200, { ok: false, message: err.plain ? err.message : `Couldn't keep it: ${err.message}` });
    }
  }
  // Saved photos, behind the PIN: the list, one picture (as a JPEG, for the
  // list's thumbnails), deleting the ticked ones, and moving them all to the
  // GitHub backup (a backup first; only what it pushed leaves this PC).
  if (req.method === "POST" && /^\/api\/front-saved-photo(s|s-delete|s-clear)?$/.test(url.pathname)) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      // `others`: every other photo the board can use (the website's, the
      // GitHub backup's), shown but never deleted from here.
      if (url.pathname === "/api/front-saved-photos") {
        return send(res, 200, { ok: true, photos: savedPhotos(), others: allPhotos().filter((p) => p.from !== "pc"), backup: !!cfg.backupRepo });
      }
      if (url.pathname === "/api/front-saved-photos-clear") {
        console.log(`Move to GitHub from the front page (${new Date().toLocaleTimeString()}).`);
        const b = await backupNow();
        if (!cfg.backupRepo || DEV || offsiteStatus.error) {
          return send(res, 200, { ok: false, message: `Nothing was moved: the backup didn't reach GitHub. ${b.message}` });
        }
        const n = clearBackedUpPhotos();
        return send(res, 200, { ok: true, message: n
          ? `Moved ${n} photo${n === 1 ? "" : "s"} to GitHub. They're off the kitchen PC now.`
          : "Nothing to move: no photo here is in the GitHub backup yet." });
      }
      if (url.pathname === "/api/front-saved-photo") {
        const jpeg = savedPhotoFile(String(body.name || ""));
        return jpeg ? res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" }).end(jpeg) : send(res, 404, { ok: false });
      }
      const n = deleteSavedPhotos(body.names);
      return send(res, 200, { ok: true, message: `Deleted ${n} photo${n === 1 ? "" : "s"} from the kitchen PC.` });
    } catch (err) {
      console.error(`Saved photos: ${err.message}`);
      return send(res, 200, { ok: false, message: err.plain ? err.message : `Didn't work: ${err.message}` });
    }
  }
  // Any kept photo's picture by its id, behind the PIN: Saved photos' and
  // Specials' thumbnails.
  if (req.method === "POST" && url.pathname === "/api/front-photo-file") {
    const body = await readBody(req);
    if (pinRefusal(body.pin)) return send(res, 403, { ok: false });
    try {
      const f = photoFile(body.id);
      return f ? res.writeHead(200, { "Content-Type": f.type, "Cache-Control": "no-store" }).end(f.bytes) : send(res, 404, { ok: false });
    } catch (err) {
      console.error(`Photo: ${err.message}`);
      return send(res, 404, { ok: false });
    }
  }
  // Reports, behind the PIN: the saved daily history for a date range.
  // Today is saved first, so a report that ends today is up to the minute.
  if (req.method === "POST" && url.pathname === "/api/front-report") {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    const day = /^\d{4}-\d{2}-\d{2}$/;
    if (!day.test(body.from || "") || !day.test(body.to || "") || body.from > body.to) {
      return send(res, 200, { ok: false, message: "Pick a start date on or before the end date." });
    }
    recordHistoryNow();
    return send(res, 200, { ok: true, ...historyReport(body.from, body.to, !!body.orders) });
  }
  // Manage -> Tax exempt, behind the PIN: the tax-free counter sales for a
  // range with their exemption numbers, a number saved against one, one
  // marked not an exemption, a sale added or taken out by hand
  // (lib/tax-exempt.js). Today is saved first, so a sale just rung is there.
  if (req.method === "POST" && url.pathname.startsWith("/api/front-tax-exempt")) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    const id = String(body.id || "");
    if (url.pathname === "/api/front-tax-exempt") {
      const day = /^\d{4}-\d{2}-\d{2}$/;
      if (!day.test(body.from || "") || !day.test(body.to || "") || body.from > body.to) {
        return send(res, 200, { ok: false, message: "Pick a start date on or before the end date." });
      }
      recordHistoryNow();
      return send(res, 200, { ok: true, ...taxExempt.taxExemptReport(body.from, body.to, historyDays()) });
    }
    if (url.pathname === "/api/front-tax-exempt-save") return send(res, 200, taxExempt.setNumber(id, { number: body.number, name: body.name }));
    if (url.pathname === "/api/front-tax-exempt-not") return send(res, 200, taxExempt.setNotExempt(id, !!body.on));
    if (url.pathname === "/api/front-tax-exempt-add") return send(res, 200, taxExempt.addSale(body));
    if (url.pathname === "/api/front-tax-exempt-remove") return send(res, 200, taxExempt.removeAdded(id));
  }
  // Manage -> Cash tips, behind the PIN: the tip jar's count for a day
  // (lib/cash-tips.js). The list is the recent days saved and the chosen
  // day's amount; saving an empty amount takes the day off again.
  if (req.method === "POST" && url.pathname.startsWith("/api/front-cash-tips")) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    if (url.pathname === "/api/front-cash-tips") {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || "") ? body.date : localDate();
      return send(res, 200, { ok: true, date, today: localDate(), amount: cashTips.cashTipsOn(date), recent: cashTips.recent() });
    }
    if (url.pathname === "/api/front-cash-tips-save") return send(res, 200, cashTips.setCashTips(body.date, body.amount));
  }
  // Manage -> Open the day and Close the day, behind the PIN
  // (lib/day-lists.js). Every answer but the desserts' has the list as it is
  // now, so the screen redraws from it.
  if (req.method === "POST" && /^\/api\/front-day(-|$)/.test(url.pathname)) {
    const lists = require("./day-lists");
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    const today = localDate();
    const list = body.list === "open" ? "open" : "close";
    const say = (extra) => send(res, 200, { ok: true, ...lists.view(list, today), ...extra });
    try {
      switch (url.pathname.slice("/api/front-day".length)) {
        case "": return say();
        case "-tick": lists.tick(today, String(body.id || ""), body.on !== false); return say();
        case "-desserts": return send(res, 200, { ok: true, items: await lists.dessertCounts() });
        case "-desserts-save": {
          // Only the counts typed over, as Desserts sends them.
          const kinds = (Array.isArray(body.kinds) ? body.kinds : []).map((k) => ({ item: String(k.item), counts: (k.counts || []).map((c) => ({ id: String(c.id), count: c.count })) })).filter((k) => k.counts.length);
          if (kinds.length) {
            await loadCatalog();
            await saveDesserts({ kinds });
            require("./square-cache").markStale(); // the signs, printed next, read them again
          }
          lists.tick(today, "desserts");
          return say();
        }
        case "-cookies": return send(res, 200, { ok: true, cookies: await lists.cookiesLeft() });
        case "-cookies-zero": await loadCatalog(); return send(res, 200, { ok: true, cookies: await lists.zeroCookies() });
        case "-drawer": { const drawer = await lists.checkDrawer(today); return say({ drawer }); }
        case "-report": { const sent = await require("./report-mail").sendClosing(today); return say({ message: `Emailed to ${sent.to}.` }); }
        case "-shutdown": {
          await repoll().catch(() => {});
          const why = lists.notYet(lists.view("close", today), body.anyway === true);
          if (why) return send(res, 200, { ok: false, message: why });
          recordHistoryNow();
          const r = power("shutdown", "Close the day");
          return send(res, 200, r.ok ? { ok: true, message: "The kitchen PC is shutting down. See you tomorrow." } : r);
        }
      }
    } catch (err) {
      console.error(`Day list: ${err.message}`);
      return send(res, 200, { ok: false, message: err.plain ? err.message : `Didn't work: ${err.message}` });
    }
  }
  // Manage -> Survey, behind the PIN: the answers for a range, importing a
  // sheet (preview first), taking an import back out, and the summary for
  // the website's /feedback page (lib/surveys.js).
  if (req.method === "POST" && url.pathname.startsWith("/api/front-survey")) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      if (url.pathname === "/api/front-survey") {
        const day = /^\d{4}-\d{2}-\d{2}$/;
        if (!day.test(body.from || "") || !day.test(body.to || "") || body.from > body.to) {
          return send(res, 200, { ok: false, message: "Pick a start date on or before the end date." });
        }
        return send(res, 200, { ok: true, ...surveys.surveyReport(body.from, body.to) });
      }
      if (url.pathname === "/api/front-survey-import") {
        const r = surveys.importSheet({ text: body.text, xlsx: body.xlsx, file: body.file, date: body.date, source: body.source, preview: !!body.preview });
        if (r.ok && !body.preview) console.log(`Survey: ${r.added} answer(s) imported from ${body.file || "a pasted sheet"}`);
        return send(res, 200, r);
      }
      if (url.pathname === "/api/front-survey-remove") {
        const n = surveys.removeImport(String(body.batch || ""));
        return send(res, 200, { ok: true, message: `Took out ${n} answer${n === 1 ? "" : "s"}.` });
      }
      if (url.pathname === "/api/front-survey-website") return send(res, 200, { ok: true, stats: surveys.websiteStats() });
    } catch (err) {
      return send(res, 200, { ok: false, message: `Couldn't read that: ${err.message}` });
    }
  }
  // Manage -> Signs, behind the PIN: the day's counter signs as letter pages
  // to show and print (lib/signs.js). `fridge` is the desserts ticked for
  // the fridge sign, kept before the pages are made; `pages` is which signs
  // to make (none: just the days to pick from); `fresh` reads Square again
  // instead of using what was kept (Refresh from Square).
  if (req.method === "POST" && url.pathname === "/api/front-signs") {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    const today = localDate();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || "") && body.date >= today ? body.date : today;
    try {
      return send(res, 200, { ok: true, ...(await require("./signs").buildSigns(date, Array.isArray(body.fridge) ? body.fridge : null, Array.isArray(body.pages) ? body.pages : undefined, body.week === "this" ? "this" : "next", body.fresh === true)) });
    } catch (err) {
      console.error(`Signs: ${err.message}`);
      return send(res, 200, { ok: false, message: `The signs couldn't be made: ${err.message}` });
    }
  }
  // Manage -> Signs -> Picture for Facebook, behind the PIN: the week's post
  // as its 1080 x 1350 picture, made by this PC's Chrome, with its caption.
  if (req.method === "POST" && url.pathname === "/api/front-signs-post") {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      return send(res, 200, await require("./signs").postPicture(body.week === "this" ? "this" : "next"));
    } catch (err) {
      console.error(`Signs: ${err.message}`);
      return send(res, 200, { ok: false, message: `The picture couldn't be made: ${err.message}` });
    }
  }
  // Manage -> Numbers -> Print a report, behind the PIN: the page for a
  // day, a week or any dates, to show and print (lib/report.js), and the
  // last day with orders before today, for its "Last day open".
  if (req.method === "POST" && url.pathname === "/api/front-print-report") {
    const report = require("./report");
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    const day = /^\d{4}-\d{2}-\d{2}$/;
    const today = localDate();
    const from = day.test(body.from || "") ? body.from : today;
    const to = day.test(body.to || "") ? body.to : from;
    recordHistoryNow();
    const r = report.buildReport(from, to);
    const base = { today, lastDay: report.lastDayBefore(today) };
    if (!r) return send(res, 200, { ok: false, ...base, message: from === to ? "No orders saved that day." : "No orders saved in those days." });
    const t = report.titleOf(r);
    return send(res, 200, { ok: true, ...base, title: `${t.kind}, ${t.when}`, html: report.renderHtml(r) });
  }
  // Manage -> Numbers -> Paid invoice, behind the PIN (lib/invoice.js): the
  // sales to pick from, one sale from Square with what's been typed for it,
  // saving that and the page, and the page as a PDF made by this PC's Chrome.
  if (req.method === "POST" && url.pathname.startsWith("/api/front-invoice")) {
    const invoice = require("./invoice");
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      if (url.pathname === "/api/front-invoice-list") {
        recordHistoryNow();
        return send(res, 200, { ok: true, ...invoice.choices(body.date) });
      }
      const id = typeof body.id === "string" && /^[\w-]{1,64}$/.test(body.id) ? body.id : null;
      if (!id) return send(res, 200, { ok: false, message: "Pick a sale." });
      const sale = await invoice.sale(id);
      const saved = invoice.saved(id);
      const page = (d) => ({ html: invoice.renderInvoice(sale, d), number: invoice.numberOf(sale), check: invoice.linesCheck(d, sale) });
      if (url.pathname === "/api/front-invoice") {
        const details = saved || { billTo: {}, eventDate: "", reference: "", lines: invoice.startingLines(sale), notes: "" };
        return send(res, 200, { ok: true, sale, details, saved: !!saved, ...(saved ? page(saved) : {}) });
      }
      if (url.pathname === "/api/front-invoice-save") {
        const c = invoice.clean(body.details);
        if (!c.ok) return send(res, 200, c);
        return send(res, 200, { ok: true, sale, details: invoice.saveDetails(id, c.details), saved: true, ...page(c.details) });
      }
      if (url.pathname === "/api/front-invoice-pdf") {
        if (!saved) return send(res, 200, { ok: false, message: "Save it first." });
        const pdf = await require("./report-mail").makePdf(invoice.renderInvoice(sale, saved));
        if (!pdf) return send(res, 200, { ok: false, message: "No PDF: Chrome wasn't found on the kitchen PC. Use Print, then Save as PDF." });
        return send(res, 200, { ok: true, name: `Invoice ${invoice.numberOf(sale)}.pdf`, pdfBase64: pdf.toString("base64") });
      }
    } catch (err) {
      console.error(`Invoice: ${err.message}`);
      return send(res, 200, { ok: false, message: err.plain ? err.message : `Couldn't read the sale from Square: ${err.message}` });
    }
  }
  // Print a report's "Emailed every day", behind the PIN: when it goes and
  // to whom (and saving that), and emailing the report shown now
  // (lib/report-mail.js).
  if (req.method === "POST" && url.pathname.startsWith("/api/front-mail-report")) {
    const mail = require("./report-mail");
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    try {
      if (url.pathname === "/api/front-mail-report") return send(res, 200, { ok: true, ...mail.status() });
      if (url.pathname === "/api/front-mail-report-save") {
        mail.saveSettings(body.settings || {});
        return send(res, 200, { ok: true, message: "Saved.", ...mail.status() });
      }
      if (url.pathname === "/api/front-mail-report-send") {
        const day = /^\d{4}-\d{2}-\d{2}$/;
        const from = day.test(body.from || "") ? body.from : localDate();
        const to = day.test(body.to || "") ? body.to : from;
        const sent = await mail.email(from <= to ? from : to, from <= to ? to : from, "Manage");
        return send(res, 200, { ok: true, message: `Emailed to ${sent.to}${sent.pdf ? "" : " (as a page: no PDF, Chrome wasn't found)"}.` });
      }
    } catch (err) {
      console.error(`Emailed report: ${err.message}`);
      return send(res, 200, { ok: false, message: err.plain ? err.message : `Didn't go: ${err.message}` });
    }
  }
  // The phone page's numbers, behind the PIN like Reports: sales are the
  // owner's business, not the counter's.
  if (req.method === "POST" && url.pathname === "/api/front-today") {
    const refused = pinRefusal((await readBody(req)).pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    // cashTips: today's tip jar count (Manage -> Cash tips), null until saved.
    return send(res, 200, { ok: true, ...todayView(), cashTips: cashTips.cashTipsOn(localDate()) });
  }
  if (req.method === "POST" && url.pathname === "/api/unhandoff") {
    const { id } = await readBody(req);
    if (typeof id !== "string" || !id) return send(res, 400, { error: "id required" });
    if (doneAtFront[id]) unbump(id); // the Done the front pressed goes too
    delete handedOff[id];
    delete canceled[id];
    delete byHand[id];
    delete doneAtFront[id];
    // Back on the front page to stay: it won't clear itself again.
    keepOnFront[id] = new Date().toISOString();
    autoOff.delete(id);
    saveState();
    return send(res, 200, frontSnapshot());
  }
  if (req.method === "POST" && url.pathname === "/api/reset-day") {
    if (!fromBoard(req)) return send(res, 403, { ok: false, message: "Not from the board." });
    const { clearBoard } = await readBody(req);
    resetDay(!!clearBoard, "the board");
    return send(res, 200, snapshot());
  }
  if (req.method === "POST" && url.pathname === "/api/handoff-undo") {
    const last = lastHandedOff();
    if (last) {
      if (doneAtFront[last.id]) unbump(last.id); // the Done the front pressed goes too
      delete handedOff[last.id];
      delete canceled[last.id];
      delete byHand[last.id];
      delete doneAtFront[last.id];
      keepOnFront[last.id] = new Date().toISOString();
      autoOff.delete(last.id);
      saveState();
    }
    return send(res, 200, frontSnapshot());
  }

  // Check for updates and Reset for the day from the front page, both
  // behind the PIN in config.json. Same actions as the board's own.
  // Back up now, behind the PIN: the same backup as at start and at 2pm,
  // waited for so the phone can say how it went. git runs as its own
  // process, so orders keep coming in meanwhile.
  if (req.method === "POST" && url.pathname === "/api/front-backup") {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    console.log(`Back up now from the front page (${new Date().toLocaleTimeString()}).`);
    return send(res, 200, await backupNow());
  }
  if (req.method === "POST" && (url.pathname === "/api/front-update" || url.pathname === "/api/front-reset")) {
    const body = await readBody(req);
    const refused = pinRefusal(body.pin);
    if (refused) return send(res, 200, { ok: false, message: refused });
    if (url.pathname === "/api/front-update") {
      console.log(`Update from the front page (${new Date().toLocaleTimeString()}).`);
      if (body.cancel) return send(res, 200, cancelQueuedUpdate("the front page"));
      return send(res, 200, await checkUpdates("the front page", { whenClear: true, now: !!body.now }));
    }
    resetDay(!!body.clearBoard, "the front page");
    return send(res, 200, { ok: true, message: body.clearBoard
      ? "Reset: the Undo lists and today's stats start fresh, and every order on the board was cleared."
      : "Reset: the Undo lists and today's stats start fresh." });
  }
  if (req.method === "POST" && url.pathname === "/api/demo") {
    if (!fromBoard(req)) return send(res, 403, { ok: false, message: "Not from the board." });
    const { on } = await readBody(req);
    if (on) startDemo();
    else if (live.demo) endDemo();
    await poll();
    return send(res, 200, snapshot());
  }
  if (req.method === "POST" && url.pathname === "/api/update") {
    if (!fromBoard(req)) return send(res, 403, { ok: false, message: "Not from the board." });
    const body = await readBody(req).catch(() => ({}));
    if (body && body.cancel) return send(res, 200, cancelQueuedUpdate("the board"));
    return send(res, 200, await checkUpdates("the board", { whenClear: true, now: !!(body && body.now) }));
  }
  // The menu's "Turn off at 9pm" switch, and the countdown's Keep it on.
  if (req.method === "POST" && url.pathname === "/api/auto-off") {
    if (!fromBoard(req)) return send(res, 403, { ok: false, message: "Not from the board." });
    const { on } = await readBody(req);
    return send(res, 200, { ok: true, autoOff: require("./auto-off").setOn(on) });
  }
  if (req.method === "POST" && url.pathname === "/api/power") {
    if (!fromBoard(req)) return send(res, 403, { ok: false, message: "Not from the board." });
    const { action } = await readBody(req);
    return send(res, 200, power(action));
  }

  if (req.method === "GET" && url.pathname === "/") {
    return send(res, 200, fs.readFileSync(BOARD_FILE, "utf8"), "text/html; charset=utf-8");
  }
  // One order exactly as Square sent it, for checking how the POS recorded
  // something (a split to-go order, say). This PC only, like /check.
  if (req.method === "GET" && url.pathname === "/check/raw") {
    const o = live.rawOrders.get(url.searchParams.get("id") || "");
    return o ? send(res, 200, JSON.stringify(o, null, 2)) : send(res, 404, { error: "not in the last check; refresh /check" });
  }
  if (req.method === "GET" && url.pathname === "/check") {
    return send(res, 200, checkPage(), "text/html; charset=utf-8");
  }
  if (req.method === "GET" && url.pathname === "/api/tickets") {
    boardCheckedIn();
    return send(res, 200, snapshot());
  }
  if (req.method === "POST" && url.pathname === "/api/refresh") {
    await poll();
    return send(res, 200, snapshot());
  }
  if (req.method === "POST" && url.pathname === "/api/undo") {
    const last = lastCleared();
    if (last) {
      unbump(last.id);
      saveState();
    }
    return send(res, 200, snapshot());
  }
  if (req.method === "POST" && (url.pathname === "/api/bump" || url.pathname === "/api/unbump")) {
    const { id } = await readBody(req);
    if (typeof id !== "string" || !id) return send(res, 400, { error: "id required" });
    if (url.pathname === "/api/bump") {
      const t = live.all.find((x) => x.id === id);
      bump(id, !!t && t.items.some((it) => it.toGo));
    }
    else unbump(id);
    saveState();
    return send(res, 200, snapshot());
  }
  send(res, 404, { error: "not found" });
}

module.exports = { handle };
