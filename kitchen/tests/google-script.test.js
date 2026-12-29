// google-script/Code.gs, run here against small stand-ins for Google's
// services (a sheet in memory, mail kept in a list), so the one script that
// any business pastes in is checked without Google: the business's details
// from the board, the website's form, the PC's actions and the emails.
// Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const CODE = fs.readFileSync(path.join(__dirname, "..", "google-script", "Code.gs"), "utf8");

// "yyyy-MM-dd", "yyyyMMddHH", "H", "EEE, MMM d", "EEEE, MMMM d" in a zone.
function formatDate(d, tz, f) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "long", month2: undefined })
    .formatToParts(d).map((p) => [p.type, p.value]));
  const long = (o) => new Intl.DateTimeFormat("en-US", { timeZone: tz, ...o }).format(d);
  return f.replace("EEEE", long({ weekday: "long" })).replace("EEE", long({ weekday: "short" })).replace("MMMM", long({ month: "long" })).replace("MMM", long({ month: "short" }))
    .replace("yyyy", parts.year).replace("MM", parts.month).replace("dd", parts.day).replace("HH", parts.hour).replace(/\bH\b/, String(Number(parts.hour))).replace(/\bd\b/, String(Number(parts.day)));
}

function google() {
  const props = new Map();
  const cache = new Map();
  const mail = [];
  const triggers = [];
  const rows = [];
  let header = null;
  const range = (r, c, nr = 1, nc = 1) => ({
    setValues(v) { v.forEach((row, i) => { if (r + i === 1) header = row; else { rows[r + i - 2] = rows[r + i - 2] || []; row.forEach((x, j) => (rows[r + i - 2][c - 1 + j] = String(x))); } }); return this; },
    setValue(x) { rows[r - 2][c - 1] = String(x); return this; },
    getDisplayValues() { return rows.slice(r - 2, r - 2 + nr).map((row) => Array.from({ length: nc }, (_, j) => row[c - 1 + j] || "")); },
    setFontWeight() { return this; }, setNumberFormat() { return this; },
  });
  const sheet = {
    getRange: (r, c, nr, nc) => (typeof r === "string" ? range(1, 1) : range(r, c, nr, nc)),
    appendRow: (row) => rows.push(row.map(String)), getLastRow: () => rows.length + 1, setFrozenRows() {},
  };
  const book = { getId: () => "BOOK", getUrl: () => "url", getSheetByName: () => sheet, insertSheet: () => sheet };
  const g = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => props.set(k, v) }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, openById: () => book, create: () => book },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    MailApp: { sendEmail: (m) => mail.push(m) },
    Session: { getEffectiveUser: () => ({ getEmail: () => "owner@example.com" }), getScriptTimeZone: () => "America/Chicago" },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: (fn) => {
        const t = { create: () => triggers.push({ getHandlerFunction: () => fn }) };
        t.everyHours = t.everyDays = t.atHour = t.inTimezone = () => t;
        return { timeBased: () => t };
      },
    },
    Utilities: { formatDate, getUuid: () => require("crypto").randomUUID(), base64Decode: (s) => Buffer.from(s, "base64"), newBlob: (b, t, n) => ({ t, n }) },
    MimeType: { PDF: "application/pdf" },
    ContentService: { createTextOutput: (s) => ({ setMimeType: () => JSON.parse(s) }), MimeType: { JSON: "json" } },
    HtmlService: { createHtmlOutput: (h) => ({ html: h, setTitle() { return this; } }) },
    Logger: { log() {} },
    console: { log() {}, error() {} },
  };
  vm.createContext(g);
  vm.runInContext(CODE, g);
  g.setup();
  const key = props.get("KEY");
  const pc = (body) => g.doPost({ postData: { type: "application/json", contents: JSON.stringify({ key, ...body }) } });
  const form = (fields) => g.doPost({ parameter: { _js: "1", ...fields } });
  return { g, pc, form, mail, rows, triggers, props };
}

const ahead = (days, tz = "America/Chicago") => formatDate(new Date(Date.now() + days * 864e5), tz, "yyyy-MM-dd");
const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
// The next date at least `from` days out that is on one of `days`.
function nextOn(days, from = 2) { for (let i = from; i < from + 8; i++) if (days.includes(weekday(ahead(i)))) return ahead(i); }

const CAFE = { name: "Test Diner", email: "diner@example.com", phone: "(555) 010-2000", address: "1 Main St, Town", website: "https://diner.example",
  timeZone: "America/Chicago", openDays: [2, 3, 4], closedDays: {}, firstSeating: "07:00", lastSeating: "12:00", holdMinutes: 15, maxAheadDays: 30 };

test("Code.gs: setup makes the key and one hourly timer", () => {
  const { triggers, props } = google();
  assert.match(props.get("KEY"), /^[0-9a-f]{64}$/);
  assert.deepEqual(triggers.map((t) => t.getHandlerFunction()), ["everyHour"]);
});

test("Code.gs: knows nothing of the business until the board says", () => {
  const { form, mail, pc } = google();
  const date = nextOn([1, 2, 3, 4, 5]);
  assert.equal(form({ name: "Ann Lee", phone: "555 123 4567", date, time: "11:00", party: "2" }).ok, true);
  assert.equal(mail[0].to, "owner@example.com", "the Google account's own email");
  assert.equal(mail[0].name, "Website");
  assert.equal(pc({ action: "settings", settings: CAFE }).ok, true);
  assert.equal(pc({ action: "settings", settings: CAFE }).ok, true, "again is fine");
  assert.equal(pc({ action: "settings" }).ok, false);
  assert.equal(pc({ key: "nope", action: "settings", settings: {} }).ok, false, "the key is needed");
});

test("Code.gs: the form checks the business's own days, times and party", () => {
  const { form, pc, mail } = google();
  pc({ action: "settings", settings: { ...CAFE, closedDays: { [nextOn([3], 9)]: "Inventory" } } });
  const open = nextOn([2, 3, 4]);
  const shut = nextOn([1]);
  assert.match(form({ name: "A", phone: "5551234567", date: shut, time: "08:00", party: 2 }).message, /We're open Tuesday to Thursday/);
  assert.match(form({ name: "A", phone: "5551234567", date: open, time: "13:00", party: 2 }).message, /between 7am and 12pm/);
  assert.match(form({ name: "A", phone: "5551234567", date: nextOn([3], 9), time: "08:00", party: 2 }).message, /closed that day for Inventory/);
  assert.match(form({ name: "A", phone: "5551234567", date: ahead(40), time: "08:00", party: 2 }).message, /up to 30 days ahead/);
  assert.equal(form({ name: "Ann Lee", phone: "5551234567", date: open, time: "08:00", party: 3, email: "ann@example.com" }).ok, true);
  const m = mail.pop();
  assert.equal(m.to, "diner@example.com");
  assert.equal(m.name, "Test Diner website");
  assert.match(m.subject, /^Table request: Ann Lee, 3 people/);
});

test("Code.gs: the PC pulls, acks and saves; the customer's email is the business's", () => {
  const { form, pc, mail } = google();
  pc({ action: "settings", settings: CAFE });
  const date = nextOn([2, 3, 4]);
  form({ name: "Ann Lee", phone: "5551234567", date, time: "09:30", party: 1, email: "ann@example.com" });
  const { requests } = pc({ action: "pull" });
  assert.equal(requests.length, 1);
  pc({ action: "ack", ids: [requests[0].id] });
  assert.equal(pc({ action: "pull" }).requests.length, 0, "acked: not sent again");
  mail.length = 0;
  const saved = pc({ action: "save", op: "s1", email: "confirm", reservation: { ...requests[0], status: "booked" } });
  assert.deepEqual(saved, { ok: true, emailed: true });
  assert.deepEqual(pc({ action: "save", op: "s1", email: "confirm", reservation: { ...requests[0], status: "booked" } }), saved);
  assert.equal(mail.length, 1, "the same op emails once");
  assert.equal(mail[0].subject, `Your table at Test Diner: ${formatDate(new Date(`${date}T12:00:00Z`), "UTC", "EEEE, MMMM d")} at 9:30am`);
  assert.match(mail[0].body, /hold your table for 15 minutes/);
  assert.match(mail[0].body, /Call us at \(555\) 010-2000 or reply/);
  assert.match(mail[0].body, /Test Diner\n1 Main St, Town\nhttps:\/\/diner\.example$/);
  assert.equal(mail[0].replyTo, "diner@example.com");
});

test("Code.gs: the report goes to the business and the extra addresses once", () => {
  const { pc, mail } = google();
  pc({ action: "settings", settings: CAFE });
  const a = pc({ action: "report", op: "r1", to: ["boss@example.com", "DINER@example.com", "bad"], subject: "[Report] Tue", text: "t", pdfBase64: "AA==", pdf: "r.pdf" });
  assert.equal(a.to, "diner@example.com, boss@example.com");
  pc({ action: "report", op: "r1", to: [], subject: "again" });
  assert.equal(mail.length, 1);
  assert.equal(mail[0].name, "Test Diner kitchen board");
});

test("Code.gs: the hourly timer sends the morning list at its hour in the business's zone", () => {
  const { g, pc, mail, form } = google();
  const zone = "Pacific/Auckland";
  const hour = Number(formatDate(new Date(), zone, "H"));
  pc({ action: "settings", settings: { ...CAFE, timeZone: zone, openDays: [0, 1, 2, 3, 4, 5, 6], morningHour: hour, reminderHour: (hour + 12) % 24 } });
  form({ name: "Ann Lee", phone: "5551234567", date: ahead(3, zone), time: "09:00", party: 2 });
  mail.length = 0;
  g.everyHour();
  assert.equal(mail.length, 1);
  assert.equal(mail[0].subject, "Table requests waiting");
  pc({ action: "settings", settings: { ...CAFE, timeZone: zone, morningHour: (hour + 1) % 24 } });
  mail.length = 0;
  g.everyHour();
  assert.equal(mail.length, 0, "not its hour");
});

// The board's side (lib/google-script.js): the details go before the first
// call and again only when they change; an older script carries on.
test("the board sends the business's details once, and again when they change", async () => {
  require("./board.js");
  const { cfg } = require("../lib/config");
  const gs = require("../lib/google-script");
  const sent = [];
  let old = false;
  const realFetch = global.fetch;
  global.fetch = async (url, o) => {
    const body = JSON.parse(o.body);
    sent.push(body.action);
    const answer = old && body.action === "settings" ? { ok: false, message: "Unknown action." } : { ok: true };
    return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(answer) };
  };
  Object.assign(cfg, { googleScriptKey: "k", googleScriptUrl: "https://script.example/exec", businessPhone: "(555) 010-2000" });
  try {
    assert.equal(gs.business().phone, "(555) 010-2000", "config.json first");
    assert.equal(gs.business().name, cfg.businessName);
    await gs.callScript({ action: "ping" });
    await gs.callScript({ action: "ping" });
    assert.deepEqual(sent, ["settings", "ping", "ping"]);
    cfg.businessPhone = "(555) 010-3000";
    await gs.callScript({ action: "ping" });
    assert.deepEqual(sent.slice(3), ["settings", "ping"], "changed: sent again");
    old = true;
    cfg.businessPhone = "(555) 010-4000";
    await gs.callScript({ action: "pull" });
    assert.deepEqual(sent.slice(5), ["settings", "pull"], "an older script: the call still goes");
  } finally {
    global.fetch = realFetch;
    Object.assign(cfg, { googleScriptKey: "", googleScriptUrl: "", businessPhone: "" });
  }
});
