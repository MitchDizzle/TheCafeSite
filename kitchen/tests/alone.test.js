// The standing test (KDS split A8): the board's own part (everything but
// cafe\, the cafe's modules) copied alone to an empty folder, with no
// website and no git checkout around it, passes every one of its tests.
// It fails when an engine file reaches outside its folder or leans on the
// cafe's. Tests of what only the website gives are skipped there (WEB).
// Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const KITCHEN = path.join(__dirname, "..");
// Not the engine's: the cafe's modules, this PC's settings and files.
const LEAVE = new Set(["cafe", "data", "node_modules", "photos", "photos-mock", ".git"]);
const isOwn = (name) => /\.json$/.test(name) && name !== "config.example.json"; // config.json, state, plan, stats

function copy(from, to, top) {
  fs.mkdirSync(to, { recursive: true });
  for (const d of fs.readdirSync(from, { withFileTypes: true })) {
    if (top && (LEAVE.has(d.name) || (d.isFile() && isOwn(d.name)))) continue;
    if (d.isDirectory()) copy(path.join(from, d.name), path.join(to, d.name), false);
    else fs.copyFileSync(path.join(from, d.name), path.join(to, d.name));
  }
}

// The copy runs this file too: there it has nothing to do.
test("the board alone in an empty folder passes all its tests", { skip: process.env.KITCHEN_ALONE === "1" && "the copy itself", timeout: 180000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kitchen-alone-"));
  try {
    const board = path.join(dir, "board");
    copy(KITCHEN, board, true);
    const nosite = path.join(dir, "no-website");
    fs.mkdirSync(nosite);
    const env = { ...process.env, KITCHEN_ALONE: "1", KITCHEN_SITE: nosite };
    for (const k of ["KITCHEN_MOCK", "KITCHEN_DEV", "KITCHEN_CONFIG", "KITCHEN_DATA", "KITCHEN_HOME", "KITCHEN_ENGINE", "NODE_TEST_CONTEXT"]) delete env[k];
    const run = spawnSync(process.execPath, ["--test", "tests/*.test.js", "modules/*/tests/*.test.js"], { cwd: board, env, encoding: "utf8", timeout: 170000 });
    const failed = (run.stdout || "").split(/\r?\n/).filter((l) => /^✖ /.test(l) && !/failing tests/.test(l));
    assert.equal(run.status, 0, `failing alone:\n${[...new Set(failed)].join("\n")}\n${(run.stderr || "").slice(-2000)}`);
    assert.match(run.stdout, /ℹ pass [1-9]/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
