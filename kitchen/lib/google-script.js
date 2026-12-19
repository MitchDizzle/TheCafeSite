// The cafe's Google Apps Script (google-script/Code.gs): where it is, the
// key, and one call to it. Reservations sync through it, and the emailed
// report (report-mail.js) and the drawer check (drawer-check.js) send
// through its "report" action. Without reservationsKey in config.json
// there is no Google, and in test mode never.
const fs = require("fs");
const path = require("path");
const { DIR, MOCK, cfg } = require("./config");

// The website's settings (src/_data/site.json, reservations): the script's
// address and how long a table is held. config.json can override the address.
function siteSettings() {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(DIR, "..", "src", "_data", "site.json"), "utf8"));
    return { ...(s.reservations || {}), phone: s.phone || "" };
  } catch {
    return {};
  }
}
const scriptUrl = () => cfg.reservationsUrl || siteSettings().formUrl || "";
const holdMinutes = () => Number(siteSettings().holdMinutes) || 20;
const google = () => !MOCK && !!cfg.reservationsKey && !!scriptUrl();

// One call to the script. Google runs it on the POST and answers with a
// redirect to a second address that hands over the reply; that second step
// loses the reply about one time in three (2026-10-19), after the script
// has run. So the redirect is followed here by hand, and a lost reply is
// tried again: up to TRIES times, a few seconds apart. That's safe because
// pull and ack can be repeated, and a save carries its `op`, which the
// script answers from memory the second time instead of doing (and
// emailing) it again.
const TRIES = 3;
async function callScript(body) {
  let last;
  for (let i = 0; i < TRIES; i++) {
    if (i) await new Promise((r) => setTimeout(r, 2000 * i));
    try {
      const post = await fetch(scriptUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: cfg.reservationsKey, ...body }),
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
      });
      let res = post;
      if (post.status >= 300 && post.status < 400 && post.headers.get("location")) {
        res = await fetch(post.headers.get("location"), { redirect: "manual", signal: AbortSignal.timeout(15000) });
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

module.exports = { siteSettings, holdMinutes, scriptUrl, google, callScript };
