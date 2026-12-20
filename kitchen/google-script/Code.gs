/**
 * The kitchen board's Google Apps Script: one script for any business.
 * Table requests from the website, a copy of every reservation in a Google
 * Sheet, and the emails (the business's, its customers', the day's report).
 *
 * Nothing about the business is written here. Its name, email, phone,
 * address, website, time zone, open days, closed days and table rules come
 * from the kitchen board, which sends them (the "settings" action) whenever
 * they change; the script keeps them in its Script Properties. Until the
 * board has sent them, it uses the plain defaults in DEFAULTS below and the
 * Google account's own email.
 *
 * Not part of the board program or the website. It runs on Google, as a
 * script inside a Google Sheet (Extensions -> Apps Script), deployed as a
 * web app: kitchen/README.md, "Reservations", says how to set it up. Edit it
 * here, in git, then paste it over the script in the sheet and deploy a new
 * version (Deploy -> Manage deployments -> Edit -> New version).
 *
 * Who talks to it:
 *   - the website's reservation form (anyone): a new row, status "request",
 *     and an email to the business;
 *   - the kitchen PC (with the key in its config.json): "settings" (the
 *     business's details), "pull" the new requests, "ack" them once saved,
 *     "save" a reservation as Manage -> Reservations has it now (and email
 *     the customer when asked), "report": an email to the business (the
 *     day's report, the drawer check) with the PDF the PC made attached,
 *     and "ping". The PC only ever calls out, so it stays closed to the
 *     internet.
 *   - one hourly timer made by setup(): the morning list of the day's
 *     tables (morningHour) and the customers' reminder the day before
 *     (reminderHour), in the business's time zone.
 *
 * The kitchen PC is where reservations are changed. Changes typed into the
 * sheet by hand are not read back by the PC.
 */

const DEFAULTS = {
  name: "",                 // the business's name; "" says "us"
  email: "",                // where requests and reports go; "" = this Google account
  phone: "",
  address: "",
  website: "",              // "https://example.com"
  reservePage: "/reserve",  // the form's page on the website
  timeZone: "",             // "" = the script's own (Project Settings)
  openDays: [1, 2, 3, 4, 5], // 0 = Sunday ... 6 = Saturday
  closedDays: {},           // { "2026-11-11": "Veterans Day" }
  firstSeating: "06:00",    // earliest table
  lastSeating: "13:30",     // latest table
  holdMinutes: 20,          // the table is held this long after its time
  maxAheadDays: 90,
  maxParty: 80,
  maxRequestsPerHour: 30,   // the whole form; a flood stops here
  morningHour: 5,           // the day's tables, to the business
  reminderHour: 15,         // tomorrow's customers, reminded
};
const SHEET = "Reservations";
const COLS = ["id", "status", "date", "time", "party", "name", "phone", "email", "notes", "source",
  "received", "updated", "pulled", "confirmEmailed", "reminderEmailed"];

// The business's details: what the board sent, over DEFAULTS.
function biz_() {
  let saved = {};
  try { saved = JSON.parse(PropertiesService.getScriptProperties().getProperty("SETTINGS") || "{}"); } catch (err) { saved = {}; }
  const b = Object.assign({}, DEFAULTS, saved);
  if (!b.email) b.email = Session.getEffectiveUser().getEmail();
  if (!b.timeZone) b.timeZone = Session.getScriptTimeZone();
  b.who = b.name || "us";
  b.reserveUrl = b.website ? b.website.replace(/\/$/, "") + b.reservePage : "";
  return b;
}

// ---------------------------------------------------------------- set up

// Run once from the editor (pick setup, press Run, allow access). Makes the
// sheet's columns, the kitchen PC's key and the hourly timer. Running it
// again is safe: it keeps the sheet, the key and the settings, and remakes
// the timer.
//
// The sheet is the one the script sits in (Extensions -> Apps Script). A
// script made on its own at script.google.com has none, so the first setup
// makes a "Reservations" sheet in the account's Drive and logs its address.
function setup() {
  const props = PropertiesService.getScriptProperties();
  const known = props.getProperty("SHEET_ID");
  let book = SpreadsheetApp.getActiveSpreadsheet() || (known ? SpreadsheetApp.openById(known) : null);
  if (!book) {
    book = SpreadsheetApp.create("Reservations");
    Logger.log("Made the Reservations sheet in Google Drive: " + book.getUrl());
  }
  props.setProperty("SHEET_ID", book.getId());
  let sh = book.getSheetByName(SHEET);
  if (!sh) sh = book.insertSheet(SHEET);
  sh.getRange(1, 1, 1, COLS.length).setValues([COLS]).setFontWeight("bold");
  sh.setFrozenRows(1);
  // Dates, times, phone numbers and stamps as typed, never turned into
  // Sheets dates or numbers.
  for (const cols of ["C:D", "G:G", "K:O"]) sh.getRange(cols).setNumberFormat("@");
  let key = props.getProperty("KEY");
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
    props.setProperty("KEY", key);
  }
  // One timer, every hour; it does each job at its hour in the business's
  // time zone, so a change of zone or hour needs no new timer. (Before
  // 2026-12-20 there were two daily ones; they go too.)
  for (const t of ScriptApp.getProjectTriggers()) {
    if (["morningList", "sendReminders", "everyHour"].includes(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  }
  ScriptApp.newTrigger("everyHour").timeBased().everyHours(1).create();
  Logger.log("Set up. The kitchen PC's key (googleScriptKey in config.json):\n" + key);
}

// The hourly timer: each job at its hour.
function everyHour() {
  const b = biz_();
  const hour = Number(Utilities.formatDate(new Date(), b.timeZone, "H"));
  if (hour === Number(b.morningHour)) morningList();
  if (hour === Number(b.reminderHour)) sendReminders();
}

// ---------------------------------------------------------------- web app

function doPost(e) {
  let body = {};
  try {
    body = e.postData && /json/i.test(e.postData.type || "") ? JSON.parse(e.postData.contents) : (e.parameter || {});
  } catch (err) {
    return json_({ ok: false, message: "Unreadable request." });
  }
  if (body.action) return json_(pcAction_(body));
  let r;
  try {
    r = formRequest_(body);
  } catch (err) {
    // The website can't read this reply (it takes Google's redirect as the
    // answer), so a request that breaks here would be lost without a word.
    // The business gets it by email instead, to call them back.
    const b = biz_();
    r = { ok: false, message: b.phone ? `Sorry, that didn't save. Please call us at ${b.phone}.` : "Sorry, that didn't save. Please call us." };
    try {
      const fields = ["name", "phone", "email", "date", "time", "party", "notes"].map((k) => `${k}: ${String(body[k] || "").slice(0, 400)}`);
      MailApp.sendEmail({ to: b.email, subject: "Table request that didn't save", body: `The reservations script failed (${err.message}).\nCall them back:\n\n${fields.join("\n")}`, name: b.name ? `${b.name} website` : "Website" });
    } catch (mailErr) {
      console.error(`Couldn't email the failed request: ${mailErr.message}`);
    }
    console.error(`Table request failed: ${err.stack || err.message}`);
  }
  return body._js ? json_(r) : thanksPage_(r);
}

// Opening the address in a browser: say what it is, nothing more.
function doGet() {
  const b = biz_();
  const form = b.reserveUrl ? ` Use the form at <a href="${esc_(b.reserveUrl)}">${esc_(b.reserveUrl)}</a>.` : "";
  return HtmlService.createHtmlOutput(`<p>${esc_(b.name || "Table requests")}: table requests.${form}</p>`);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Without JavaScript the browser lands here after sending the form.
function thanksPage_(r) {
  const b = biz_();
  const msg = r.ok
    ? "Thank you! We got your request. We'll call or email to confirm your table."
    : `Sorry, that didn't go through: ${esc_(r.message)}`;
  return HtmlService.createHtmlOutput(
    `<div style="font:18px/1.5 system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem">
      <p>${msg}</p>${b.phone ? `<p>Questions? Call ${esc_(b.phone)}.</p>` : ""}
      ${b.reserveUrl ? `<p><a href="${esc_(b.reserveUrl)}" target="_top">Back to ${esc_(b.name || "the website")}</a></p>` : ""}</div>`
  ).setTitle(b.name || "Table request");
}

// ---------------------------------------------------------------- the form

function formRequest_(p) {
  const b = biz_();
  // The hidden field only a bot fills in: told it worked, nothing kept.
  // (It was "website" until 2026-10-19, which browsers autofilled.) Every
  // way out says why in the log: Executions -> the run -> its log lines.
  if (p.hp_x7) {
    console.log(`Not kept: the hidden spam-trap field was filled ("${String(p.hp_x7).slice(0, 40)}"). Name: ${String(p.name || "").slice(0, 40)}`);
    return { ok: true };
  }
  let r;
  try {
    r = clean_(p, b);
  } catch (err) {
    console.log(`Refused: ${err.message} (name "${String(p.name || "").slice(0, 40)}", date ${p.date}, time ${p.time}, party ${p.party}, phone "${String(p.phone || "").slice(0, 30)}", email "${String(p.email || "").slice(0, 60)}")`);
    return { ok: false, message: err.message };
  }
  const cache = CacheService.getScriptCache();
  const hour = "count-" + Utilities.formatDate(new Date(), b.timeZone, "yyyyMMddHH");
  const count = Number(cache.get(hour) || 0);
  if (count >= Number(b.maxRequestsPerHour)) return { ok: false, message: b.phone ? `Too many requests right now. Please call us at ${b.phone}.` : "Too many requests right now. Please call us." };
  cache.put(hour, String(count + 1), 3700);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const now = stamp_();
    r.id = "w" + Utilities.getUuid().replace(/-/g, "").slice(0, 10);
    r.status = "request";
    r.source = "web";
    r.received = now;
    r.updated = now;
    sheet_().appendRow(COLS.map((c) => r[c] || ""));
    console.log(`Saved request ${r.id}: ${r.name}, ${r.party} on ${r.date} at ${r.time}.`);
  } finally {
    lock.releaseLock();
  }
  const lines = [
    `${r.name} asks for a table for ${r.party} on ${dayWords_(r.date)} at ${timeWords_(r.time)}.`,
    "",
    `Phone: ${r.phone}`,
    r.email ? `Email: ${r.email}` : "No email given: call or text to confirm.",
    r.notes ? `Notes: ${r.notes}` : "",
    "",
    "Answer it on the front page: Manage -> Reservations (Accept or Decline).",
  ];
  MailApp.sendEmail({
    to: b.email,
    subject: `Table request: ${r.name}, ${r.party} ${r.party === 1 ? "person" : "people"}, ${dayWords_(r.date)} at ${timeWords_(r.time)}`,
    body: lines.filter((l, i) => l || lines[i - 1]).join("\n"),
    replyTo: r.email || undefined,
    name: b.name ? `${b.name} website` : "Website",
  });
  return { ok: true };
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// "Monday to Friday", "Monday, Wednesday and Friday"
function daysWords_(days) {
  const d = days.slice().sort((a, b) => a - b);
  if (d.length > 2 && d.every((x, i) => !i || x === d[i - 1] + 1)) return `${DAY_NAMES[d[0]]} to ${DAY_NAMES[d[d.length - 1]]}`;
  const names = d.map((x) => DAY_NAMES[x]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names.join("");
}

// The form's fields, checked as the website checks them. Throws a message
// for the customer.
function clean_(p, b) {
  const text = (s, max) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);
  const name = text(p.name, 60);
  const phone = text(p.phone, 30);
  const email = text(p.email, 100).toLowerCase();
  const date = text(p.date, 10);
  const time = text(p.time, 5);
  const party = Math.floor(Number(p.party));
  const notes = text(p.notes, 400);
  const ahead = Number(b.maxAheadDays);
  if (!name) throw new Error("Please add your name.");
  if (phone.replace(/\D/g, "").length < 10) throw new Error("Please add a phone number we can reach you on.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That email address doesn't look right.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Please pick a date.");
  const today = Utilities.formatDate(new Date(), b.timeZone, "yyyy-MM-dd");
  const last = Utilities.formatDate(new Date(Date.now() + ahead * 864e5), b.timeZone, "yyyy-MM-dd");
  if (date < today) throw new Error("That date has passed.");
  if (date > last) throw new Error(`We take reservations up to ${ahead} days ahead. Please call us for later dates.`);
  if (!b.openDays.includes(new Date(date + "T12:00:00Z").getUTCDay())) {
    const days = daysWords_(b.openDays);
    throw new Error(`We're open ${days}. ${days === "Monday to Friday" ? "Please pick a weekday." : "Please pick another day."}`);
  }
  if (b.closedDays[date]) throw new Error(`We're closed that day for ${b.closedDays[date]}. Please pick another day.`);
  if (!/^\d{2}:\d{2}$/.test(time) || time < b.firstSeating || time > b.lastSeating) {
    throw new Error(`Please pick a time between ${timeWords_(b.firstSeating)} and ${timeWords_(b.lastSeating)}.`);
  }
  if (!(party >= 1 && party <= Number(b.maxParty))) throw new Error("Please say how many people.");
  return { name, phone, email, date, time, party, notes };
}

// ---------------------------------------------------------------- the kitchen PC

function pcAction_(body) {
  const key = PropertiesService.getScriptProperties().getProperty("KEY");
  if (!key || String(body.key || "") !== key) return { ok: false, message: "Wrong key." };
  if (body.action === "ping") return { ok: true };
  if (body.action === "settings") return saveSettings_(body.settings);
  if (body.action === "report") return sendReport_(body);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_();
    const rows = rows_(sh);
    // The website's requests the PC hasn't saved yet. Sent again until
    // the PC acks them, so one lost on the way comes next time. Only rows
    // still waiting for an answer: one the PC has already answered never
    // goes back to it as new.
    if (body.action === "pull") {
      return { ok: true, requests: rows.filter((r) => r.source === "web" && r.status === "request" && !r.pulled).map((r) => pick_(r)) };
    }
    if (body.action === "ack") {
      const ids = new Set(body.ids || []);
      const now = stamp_();
      for (const r of rows) if (ids.has(r.id)) sh.getRange(r.row, COLS.indexOf("pulled") + 1).setValue(now);
      return { ok: true };
    }
    // A reservation as the PC has it now, with an email to the customer
    // when asked: confirm, decline, cancel or change.
    //
    // Google loses this script's reply now and then after it has run, so
    // the PC sends the same change again until it gets one. `op` names the
    // change: one already done answers as it did the first time and emails
    // nobody twice.
    if (body.action === "save") {
      const want = body.reservation || {};
      if (!want.id) return { ok: false, message: "No id." };
      const cache = CacheService.getScriptCache();
      const opKey = body.op ? "op-" + String(body.op).slice(0, 60) : "";
      const before = opKey && cache.get(opKey);
      if (before) return JSON.parse(before);
      const now = stamp_();
      let r = rows.find((x) => x.id === want.id);
      // A reservation the sheet doesn't have yet (typed in on the front page,
      // or a request in an older sheet): a new row, which the PC already has.
      if (!r) r = { id: want.id, source: want.source || "front", received: want.received || now, pulled: now, row: sh.getLastRow() + 1 };
      const was = { date: r.date, time: r.time };
      for (const c of ["status", "date", "time", "party", "name", "phone", "email", "notes"]) {
        if (want[c] !== undefined) r[c] = String(want[c]);
      }
      r.updated = now;
      // A new date or time is a new day before: remind again.
      if (was.date !== r.date || was.time !== r.time) r.reminderEmailed = "";
      let emailed = false;
      if (body.email && r.email) {
        emailed = emailCustomer_(r, body.email);
        if (emailed && body.email !== "decline" && body.email !== "cancel") r.confirmEmailed = now;
      }
      sh.getRange(r.row, 1, 1, COLS.length).setValues([COLS.map((c) => (r[c] === undefined ? "" : r[c]))]);
      const answer = { ok: true, emailed };
      if (opKey) cache.put(opKey, JSON.stringify(answer), 21600); // 6 hours, the most it keeps
      return answer;
    }
    return { ok: false, message: "Unknown action." };
  } finally {
    lock.releaseLock();
  }
}

// The business's details from the board: only the fields DEFAULTS knows,
// each checked, so a slip on the PC can't break the form.
function saveSettings_(s) {
  if (!s || typeof s !== "object") return { ok: false, message: "No settings." };
  const out = {};
  const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
  const hhmm = (v) => (/^\d{2}:\d{2}$/.test(String(v)) ? String(v) : undefined);
  const num = (v, lo, hi) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : undefined);
  for (const k of ["name", "phone", "address", "timeZone", "reservePage"]) if (s[k] !== undefined) out[k] = str(s[k], 120);
  if (s.email !== undefined) out.email = /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(str(s.email, 100)) ? str(s.email, 100).toLowerCase() : "";
  if (s.website !== undefined) out.website = /^https?:\/\/\S+$/.test(str(s.website, 200)) ? str(s.website, 200) : "";
  if (Array.isArray(s.openDays)) out.openDays = s.openDays.map(Number).filter((d) => d >= 0 && d <= 6);
  if (s.closedDays && typeof s.closedDays === "object") {
    out.closedDays = {};
    for (const [d, why] of Object.entries(s.closedDays)) if (/^\d{4}-\d{2}-\d{2}$/.test(d)) out.closedDays[d] = str(why, 80) || "a holiday";
  }
  for (const k of ["firstSeating", "lastSeating"]) if (hhmm(s[k])) out[k] = hhmm(s[k]);
  for (const [k, lo, hi] of [["holdMinutes", 0, 240], ["maxAheadDays", 1, 400], ["maxParty", 1, 500], ["maxRequestsPerHour", 1, 1000], ["morningHour", 0, 23], ["reminderHour", 0, 23]]) {
    if (num(s[k], lo, hi) !== undefined) out[k] = num(s[k], lo, hi);
  }
  if (out.timeZone) {
    try { Utilities.formatDate(new Date(), out.timeZone, "H"); } catch (err) { delete out.timeZone; }
  }
  PropertiesService.getScriptProperties().setProperty("SETTINGS", JSON.stringify(out));
  return { ok: true };
}

// ---------------------------------------------------------------- emails

// An email from the kitchen PC (the day's report, the drawer check): to the
// business, and up to five more addresses set in Manage on the front page.
// The email is a short summary; the full page is attached as the PDF the PC
// printed (pdfBase64), or as the page itself (page) when the PC had no
// Chrome to print it. Like "save", the PC sends the same report again when
// the answer gets lost, so `op` makes sure it goes once.
function sendReport_(body) {
  const b = biz_();
  const cache = CacheService.getScriptCache();
  const opKey = body.op ? "op-" + String(body.op).slice(0, 60) : "";
  const before = opKey && cache.get(opKey);
  if (before) return JSON.parse(before);
  const valid = /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/;
  const own = String(b.email).toLowerCase();
  const extra = (Array.isArray(body.to) ? body.to : []).map((a) => String(a).trim().toLowerCase()).filter((a) => valid.test(a) && a !== own).slice(0, 5);
  const to = [b.email, ...extra].join(",");
  const mail = { to, subject: String(body.subject || (b.name ? `${b.name} report` : "Report")).slice(0, 200), body: String(body.text || ""), htmlBody: String(body.html || ""), name: b.name ? `${b.name} kitchen board` : "Kitchen board" };
  if (body.pdfBase64) {
    mail.attachments = [Utilities.newBlob(Utilities.base64Decode(String(body.pdfBase64)), MimeType.PDF, String(body.pdf || "report.pdf").slice(0, 80))];
  } else if (body.page) {
    mail.attachments = [Utilities.newBlob(String(body.page), "text/html", String(body.pageName || "report.html").slice(0, 80))];
  }
  MailApp.sendEmail(mail);
  const answer = { ok: true, to: to.split(",").join(", ") };
  if (opKey) cache.put(opKey, JSON.stringify(answer), 21600);
  return answer;
}

function emailCustomer_(r, kind) {
  const b = biz_();
  const at = b.name ? ` at ${b.name}` : "";
  const first = String(r.name).split(" ")[0];
  const when = `${dayWords_(r.date, true)} at ${timeWords_(r.time)}`;
  const people = `${r.party} ${Number(r.party) === 1 ? "person" : "people"}`;
  const call = b.phone ? `call us at ${b.phone}` : "call us";
  const visit = [
    `We'll hold your table for ${b.holdMinutes} minutes after that. When you get here, check in at the counter.`,
    "Everyone orders and pays at the counter, so each person can pay on their own.",
  ];
  const signature = [b.name, b.address, b.website].filter(Boolean);
  const sign = ["", `Need to change it? ${call[0].toUpperCase() + call.slice(1)} or reply to this email.`, "", ...signature];
  const mails = {
    confirm: { subject: `Your table${at}: ${when}`, lines: [`Hi ${first},`, "", `You're all set: a table for ${people} on ${when}.`, "", ...visit, ...sign] },
    change: { subject: `Your table${at} has changed: ${when}`, lines: [`Hi ${first},`, "", `Your reservation is now a table for ${people} on ${when}.`, "", ...visit, ...sign] },
    decline: { subject: `Your table request${at}`, lines: [`Hi ${first},`, "",
      `We're sorry, we can't take a table for ${people} on ${when}.`,
      `Please ${call} and we'll help you find another time.`, "", ...[b.name, b.website].filter(Boolean)] },
    cancel: { subject: `Your table${at} is canceled`, lines: [`Hi ${first},`, "",
      `Your reservation for ${people} on ${when} is canceled.`,
      `If that's a mistake, or you'd like another time, ${call}.`, "", ...[b.name, b.website].filter(Boolean)] },
    reminder: { subject: `See you tomorrow${at}`, lines: [`Hi ${first},`, "", `Just a reminder: your table for ${people} is tomorrow, ${when}.`, "", ...visit, ...sign] },
  };
  const m = mails[kind];
  if (!m) return false;
  try {
    MailApp.sendEmail({ to: r.email, subject: m.subject, body: m.lines.join("\n").replace(/\n+$/, ""), name: b.name || "Reservations", replyTo: b.email });
    return true;
  } catch (err) {
    console.error(`Email to ${r.email}: ${err.message}`);
    return false;
  }
}

// Tomorrow's tables with an email get a reminder, once (reminderHour). Not
// one confirmed in the last 12 hours: that email was the reminder.
function sendReminders() {
  const b = biz_();
  const sh = sheet_();
  const tomorrow = Utilities.formatDate(new Date(Date.now() + 864e5), b.timeZone, "yyyy-MM-dd");
  for (const r of rows_(sh)) {
    if (r.status !== "booked" || r.date !== tomorrow || !r.email || r.reminderEmailed) continue;
    if (r.confirmEmailed && Date.now() - Date.parse(r.confirmEmailed) < 12 * 36e5) continue;
    if (emailCustomer_(r, "reminder")) sh.getRange(r.row, COLS.indexOf("reminderEmailed") + 1).setValue(stamp_());
  }
}

// The day's tables, to the business's inbox (morningHour). Nothing on a day
// with no tables and no requests waiting.
function morningList() {
  const b = biz_();
  const today = Utilities.formatDate(new Date(), b.timeZone, "yyyy-MM-dd");
  const rows = rows_(sheet_());
  const booked = rows.filter((r) => r.status === "booked" && r.date === today).sort((x, y) => (x.time < y.time ? -1 : 1));
  const waiting = rows.filter((r) => r.status === "request" && r.date >= today);
  if (!booked.length && !waiting.length) return;
  const lines = booked.length
    ? booked.map((r) => `${timeWords_(r.time)}  ${r.name}, ${r.party} ${Number(r.party) === 1 ? "person" : "people"}${r.notes ? ` (${r.notes})` : ""}`)
    : ["No tables booked today."];
  if (waiting.length) lines.push("", `${waiting.length} table request${waiting.length === 1 ? "" : "s"} still to answer: Manage -> Reservations on the front page.`);
  MailApp.sendEmail({
    to: b.email,
    subject: booked.length ? `Today's reservations: ${booked.length}` : "Table requests waiting",
    body: lines.join("\n"),
    name: b.name ? `${b.name} reservations` : "Reservations",
  });
}

// ---------------------------------------------------------------- sheet

function sheet_() {
  const id = PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  if (!id) throw new Error("Run setup() first.");
  return SpreadsheetApp.openById(id).getSheetByName(SHEET);
}

function rows_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, COLS.length).getDisplayValues().map((v, i) => {
    const r = { row: i + 2 };
    COLS.forEach((c, j) => (r[c] = v[j]));
    return r;
  });
}

const pick_ = (r) => ({ id: r.id, status: r.status, date: r.date, time: r.time, party: Number(r.party), name: r.name, phone: r.phone, email: r.email, notes: r.notes, received: r.received });
const stamp_ = () => new Date().toISOString();
const esc_ = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// "Fri, Oct 23", or "Friday, October 23" in full.
function dayWords_(date, full) {
  return Utilities.formatDate(new Date(date + "T12:00:00Z"), "UTC", full ? "EEEE, MMMM d" : "EEE, MMM d");
}

// "11:30" -> "11:30am", "13:00" -> "1pm"
function timeWords_(t) {
  const [h, m] = String(t).split(":").map(Number);
  return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`;
}
