// The module registry (lib/modules.js), with Reservations and Tax exempt:
// found, their actions answered behind the PIN (Seated without) and open to
// the front page, their files in the backups (Tax exempt's never GitHub),
// their page parts put in /front and /today, their parts of /api/front, the
// report and /check. Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const board = require("./board.js");
const modules = require("../lib/modules");
const { handle } = require("../lib/routes");

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer(handle).listen(0, "127.0.0.1", () => resolve(server));
  });
}
async function call(server, method, path, body) {
  const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, type: r.headers.get("content-type"), text: await r.text() };
}

test("modules: tax-exempt is found, with its actions, backup file and page parts", () => {
  assert.ok(modules.names().includes("tax-exempt"));
  assert.ok(modules.all().some((m) => m.name === "tax-exempt"));
  assert.ok(modules.networkPaths().includes("/api/front-tax-exempt-save"));
  assert.ok(modules.backupFiles().includes("tax-exempt.json"));
  assert.ok(!modules.offsiteFiles().includes("tax-exempt.json"), "exemption numbers never go to GitHub");
  assert.deepEqual(modules.frontFiles().filter((f) => f.url.startsWith("/modules/tax-exempt/")).map((f) => f.url),
    ["/modules/tax-exempt/front.css", "/modules/tax-exempt/front.js"]);
  const page = modules.frontPage("<head><!-- module styles --></head><body><!-- module scripts --></body>");
  assert.match(page, /<link rel="stylesheet" href="\/modules\/tax-exempt\/front.css">/);
  assert.match(page, /<script src="\/modules\/tax-exempt\/front.js"><\/script>/);
  assert.ok(Array.isArray(modules.snapshots()["tax-exempt"]));
});

test("modules: reservations' parts: backups, the report, /check, the screens", () => {
  for (const name of ["reservations", "tax-exempt", "drawer-check"]) assert.ok(modules.names().includes(name), name);
  assert.ok(modules.checkLines().some((l) => l.startsWith("Drawer check: ")));
  assert.ok(modules.backupFiles().includes("reservations.json"));
  assert.ok(modules.offsiteFiles().includes("reservations.json"), "the book goes to the private GitHub backup, as before");
  const part = modules.reportParts(["2000-01-01"]).reservations;
  assert.deepEqual(part, { tables: 0, people: 0 });
  assert.ok(modules.checkLines().some((l) => l.startsWith("Reservations: ")));
  const view = modules.snapshots().reservations;
  assert.ok(Array.isArray(view.today) && Array.isArray(view.upcoming));
  assert.ok(!JSON.stringify(view).includes("555-01"), "no phone numbers on the screens");
  const page = modules.frontPage("<!-- module styles --><!-- module scripts -->", "today");
  assert.match(page, /\/modules\/reservations\/today.css/);
  assert.match(page, /\/modules\/reservations\/today.js/);
  assert.doesNotMatch(page, /tax-exempt/, "Tax exempt has no Today card");
});

test("modules: config.json's modules list switches them off", () => {
  const was = board.cfg.modules;
  board.cfg.modules = [];
  try { assert.deepEqual(modules.names(), []); } finally { board.cfg.modules = was; }
  assert.ok(modules.names().includes("tax-exempt"));
});

test("modules: the core answers a module's actions behind the PIN, and serves its front files", async () => {
  const pinWas = board.cfg.updatePin;
  board.cfg.updatePin = "2468";
  const server = await serve();
  try {
    let r = await call(server, "POST", "/api/front-tax-exempt", { pin: "0000", from: "2026-11-01", to: "2026-11-30" });
    assert.equal(JSON.parse(r.text).message, "Wrong PIN.");
    r = await call(server, "POST", "/api/front-tax-exempt", { pin: "2468", from: "2026-11-30", to: "2026-11-01" });
    assert.equal(JSON.parse(r.text).ok, false);
    r = await call(server, "POST", "/api/front-tax-exempt", { pin: "2468", from: "2026-11-01", to: "2026-11-30" });
    const report = JSON.parse(r.text);
    assert.equal(report.ok, true);
    assert.ok(Array.isArray(report.rows));
    r = await call(server, "GET", "/modules/tax-exempt/front.js");
    assert.equal(r.status, 200);
    assert.match(r.type, /javascript/);
    assert.match(r.text, /Front\.tile\(/);
    r = await call(server, "GET", "/modules/tax-exempt/module.js");
    assert.notEqual(r.status, 200, "only front.css and front.js are served");
    r = await call(server, "GET", "/front");
    assert.match(r.text, /\/modules\/tax-exempt\/front.js/);
    assert.ok(!r.text.includes("<!-- module scripts -->"));
    r = await call(server, "GET", "/api/front");
    assert.ok(Array.isArray(JSON.parse(r.text).modules["tax-exempt"]));
    // Seated: no PIN, and an id it needs.
    r = await call(server, "POST", "/api/reservation-seated", {});
    assert.equal(r.status, 400);
    r = await call(server, "POST", "/api/reservation-seated", { id: "no-such-table" });
    assert.equal(r.status, 200);
    assert.ok(JSON.parse(r.text).modules.reservations, "answers with the front page's data");
    r = await call(server, "GET", "/today");
    assert.match(r.text, /\/modules\/reservations\/today.js/);
    r = await call(server, "GET", "/modules/reservations/today.js");
    assert.match(r.text, /Today\.card\(/);
  } finally {
    board.cfg.updatePin = pinWas;
    server.close();
  }
});
