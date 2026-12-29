// The board's Google Apps Script (google-script/Code.gs): where it is, the
// key, the business's details it needs, and one call to it. Reservations
// sync through it, and the emailed report (report-mail.js) and the drawer
// check send through its "report" action. Without googleScriptKey in
// config.json (reservationsKey, its older name, still works) there is no
// Google, and in test mode never.
//
// The script is the same for any business: it knows nothing about this one
// until the board sends it the details below (the "settings" action). They
// go before the first call after a start, and again whenever they change.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DATA, MOCK, cfg } = require("./config");

// The website's settings (src/_data/site.json, through the cafe's
// site-bridge), or {} without it.
function siteJson() {
  try { return require("./site").json("site.json") || {}; } catch { return {}; }
}
// Its reservations block: the script's address and the table rules.
function siteSettings() {
  const s = siteJson();
  return s.reservations || s.phone ? { ...(s.reservations || {}), phone: s.phone || "" } : {};
}
const scriptKey = () => cfg.googleScriptKey || cfg.reservationsKey || "";
const scriptUrl = () => cfg.googleScriptUrl || cfg.reservationsUrl || siteSettings().formUrl || "";
const holdMinutes = () => Number(siteSettings().holdMinutes) || 20;
const google = () => !MOCK && !!scriptKey() && !!scriptUrl();

// What the script needs to know about the business: config.json first, then
// the website beside the board.
function business() {
  const s = siteJson();
  const r = s.reservations || {};
  const a = s.address || {};
  const closed = {};
  for (const d of s.closedDays || []) if (d && d.date) closed[d.date] = d.name || "a holiday";
  return {
    name: cfg.businessName || s.name || "",
    email: cfg.businessEmail || s.email || "",
    phone: cfg.businessPhone || s.phone || "",
    address: cfg.businessAddress || (typeof a === "string" ? a : [a.street, a.locality].filter(Boolean).join(", ")),
    website: cfg.businessWebsite || s.url || "",
    timeZone: cfg.timeZone || "",
    openDays: cfg.openDays || [],
    closedDays: closed,
    ...(r.firstSeating ? { firstSeating: r.firstSeating } : {}),
    ...(r.lastSeating ? { lastSeating: r.lastSeating } : {}),
    holdMinutes: holdMinutes(),
    ...(r.maxAheadDays ? { maxAheadDays: Number(r.maxAheadDays) } : {}),
    ...(r.maxParty ? { maxParty: Number(r.maxParty) } : {}),
  };
}

// What was last sent, so the details go only when they change.
const STATE = path.join(DATA, "google-script.json");
let state = {};
try { state = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch {}
const saveState = () => { try { fs.writeFileSync(STATE, JSON.stringify(state, null, 1)); } catch {} };
const hashOf = (o) => crypto.createHash("sha1").update(JSON.stringify(o)).digest("hex").slice(0, 12);

// Before a call: the details, if the script doesn't have these yet. A script
// from before 2026-12-20 doesn't know "settings" (it has the cafe written
// into it): then the call goes on as before, and /check says to paste the
// new Code.gs.
async function sendSettings() {
  const details = business();
  const hash = hashOf(details);
  if (state.sent === hash && !state.oldScript) return;
  // An older script: asked again once an hour, to see when it's been replaced.
  if (state.oldScript && state.sent === hash && Date.now() - Date.parse(state.checkedAt || 0) < 36e5) return;
  try {
    await post({ action: "settings", settings: details });
    state = { sent: hash, sentAt: new Date().toISOString() };
    console.log("Google script: sent the business's details.");
  } catch (err) {
    if (/Unknown action/i.test(err.message)) {
      if (!state.oldScript) console.log("Google script: it's an older version without \"settings\"; paste the new google-script/Code.gs and deploy a new version.");
      state = { ...state, sent: hash, oldScript: true, checkedAt: new Date().toISOString() };
    } else {
      throw err;
    }
  }
  saveState();
}

// One call to the script. Google runs it on the POST and answers with a
// redirect to a second address that hands over the reply; that second step
// loses the reply about one time in three (2026-10-19), after the script
// has run. So the redirect is followed here by hand, and a lost reply is
// tried again: up to TRIES times, a few seconds apart. That's safe because
// pull, ack and settings can be repeated, and a save or report carries its
// `op`, which the script answers from memory the second time instead of
// doing (and emailing) it again.
const TRIES = 3;
async function post(body) {
  let last;
  for (let i = 0; i < TRIES; i++) {
    if (i) await new Promise((r) => setTimeout(r, 2000 * i));
    try {
      const sent = await fetch(scriptUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: scriptKey(), ...body }),
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
      });
      let res = sent;
      if (sent.status >= 300 && sent.status < 400 && sent.headers.get("location")) {
        res = await fetch(sent.headers.get("location"), { redirect: "manual", signal: AbortSignal.timeout(15000) });
      }
      if (res.status === 401 || res.status === 403) throw Object.assign(new Error("Google wants a sign-in: deploy the script to Anyone, executed as Me"), { final: true });
      const text = await res.text().catch(() => "");
      let json = null;
      try { json = JSON.parse(text); } catch {}
      if (!json) throw new Error(`Google's answer got lost on the way (${res.status}${res.status === 200 ? `: ${text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120)}` : ""})`);
      if (!json.ok) throw Object.assign(new Error(json.message || "Google refused it"), { final: true });
      return json;
    } catch (err) {
      last = err;
      if (err.final) break;
    }
  }
  throw last;
}

async function callScript(body) {
  await sendSettings();
  return post(body);
}

// For /check.
function line() {
  if (MOCK) return "test mode: never called.";
  if (!scriptKey()) return "not set up (no googleScriptKey in config.json).";
  if (!scriptUrl()) return "googleScriptKey is set, but there's no script address (googleScriptUrl, or reservations.formUrl on the website).";
  if (state.oldScript) return "an older version of Code.gs: paste the new google-script/Code.gs into the script and deploy a new version (Reservations in the README).";
  return state.sentAt ? `the business's details sent ${new Date(state.sentAt).toLocaleString()}.` : "the business's details go with the first call.";
}

module.exports = { siteSettings, holdMinutes, scriptUrl, scriptKey, google, callScript, business, line };
