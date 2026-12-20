// The home folder (KDS split A3, lib/data.js): started with KITCHEN_HOME
// (or --home), the board reads that folder's config.json, keeps its files in
// its data\ and adds its modules\ to the engine's; its theme\ replaces the
// engine's theme file by file, and its businessName is on the pages (A4,
// lib/theme.js). Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

// A home of its own: the example's settings with two modules on, one of
// them the home's, which reaches the engine through KITCHEN_ENGINE.
const home = fs.mkdtempSync(path.join(os.tmpdir(), "kitchen-home-"));
process.on("exit", () => fs.rmSync(home, { recursive: true, force: true }));
const example = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "config.example.json"), "utf8"));
fs.writeFileSync(path.join(home, "config.json"), JSON.stringify({ ...example, modules: ["hello", "tax-exempt"], businessName: "Joe's Diner" }));
fs.mkdirSync(path.join(home, "theme"));
fs.writeFileSync(path.join(home, "theme", "theme.css"), ":root { --action: #000; }");
fs.mkdirSync(path.join(home, "modules", "hello"), { recursive: true });
fs.writeFileSync(path.join(home, "modules", "hello", "module.js"), `
const path = require("path");
const { HOME } = require(path.join(process.env.KITCHEN_ENGINE, "lib", "config"));
module.exports = { name: "hello", routes: [{ path: "/api/hello", pin: false, handle: () => ({ ok: true, home: HOME }) }] };
`);
fs.writeFileSync(path.join(home, "modules", "hello", "front.js"), "/* hello */");
process.env.KITCHEN_MOCK = "1";
process.env.KITCHEN_HOME = home;
delete process.env.KITCHEN_CONFIG;
delete process.env.KITCHEN_DATA;

require("../server.js");
const data = require("../lib/data");
const { cfg } = require("../lib/config");
const modules = require("../lib/modules");
const { handle } = require("../lib/routes");

test("home: its config.json, its data folder, and --home over KITCHEN_HOME", () => {
  assert.equal(data.HOME, home);
  assert.equal(data.DATA, path.join(home, "data"));
  assert.deepEqual(cfg.modules, ["hello", "tax-exempt"]);
  const engine = path.join(__dirname, "..");
  assert.equal(data.homeFolder(["node", "server.js"], {}), engine, "no home: the kitchen folder, as before");
  assert.equal(data.homeFolder(["node", "server.js", "--home", home], { KITCHEN_HOME: engine }), home);
});

test("home: its modules join the engine's, only those switched on", async () => {
  assert.deepEqual(modules.names(), ["hello", "tax-exempt"]);
  assert.ok(modules.frontFiles().some((f) => f.url === "/modules/hello/front.js" && f.file.startsWith(home)));
  const server = await new Promise((resolve) => { const s = http.createServer(handle).listen(0, "127.0.0.1", () => resolve(s)); });
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api/hello`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    assert.deepEqual(await r.json(), { ok: true, home });
    const js = await fetch(`http://127.0.0.1:${server.address().port}/modules/hello/front.js`);
    assert.equal(await js.text(), "/* hello */");
  } finally { server.close(); }
});

test("home: its theme first, the engine's for the rest; its name on the pages", async () => {
  const server = await new Promise((resolve) => { const s = http.createServer(handle).listen(0, "127.0.0.1", () => resolve(s)); });
  const get = async (p) => { const r = await fetch(`http://127.0.0.1:${server.address().port}${p}`); return { status: r.status, type: r.headers.get("content-type"), text: await r.text() }; };
  try {
    assert.equal((await get("/theme/theme.css")).text, ":root { --action: #000; }");
    const fonts = await get("/theme/fonts.css");
    assert.equal(fonts.status, 200);
    assert.match(fonts.text, /fonts\.googleapis\.com/, "fonts.css: the engine's, the home has none");
    assert.equal((await get("/front-wordmark.svg")).status, 404, "never the engine's wordmark: the name shows as words");
    assert.notEqual((await get("/theme/..%2Fconfig.json")).status, 200, "only plain theme file names");
    for (const p of ["/", "/front", "/today"]) {
      const page = (await get(p)).text;
      assert.ok(!page.includes("{{businessName}}"), p);
      assert.ok(page.includes("Joe&#39;s Diner"), p);
      assert.ok(page.includes('href="/theme/theme.css"'), p);
    }
    const manifest = JSON.parse((await get("/front.webmanifest")).text);
    assert.equal(manifest.name, "Joe's Diner · Front");
  } finally { server.close(); }
});
