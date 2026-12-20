// The updater finds its checkouts (lib/repos.js, KDS split A7) and the
// board's one command for other programs (cli.js).
// Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");
require("./board.js");
const repos = require("../lib/repos");

const KITCHEN = path.join(__dirname, "..");

test("repos: the board's checkout is found, not assumed", { skip: !repos.ENGINE && "this copy isn't a git checkout" }, () => {
  const top = execFileSync("git", ["-C", KITCHEN, "rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  assert.equal(path.resolve(repos.ENGINE), path.resolve(top));
  assert.equal(repos.inEngine("start-kitchen.bat"), path.relative(top, path.join(KITCHEN, "start-kitchen.bat")).split(path.sep).join("/"));
  const head = execFileSync("git", ["-C", KITCHEN, "rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim();
  assert.equal(repos.version(), head);
  assert.equal(repos.HOME_REPO, null, "the kitchen folder is its own home");
});

test("repos: a board that is a repo of its own, and a folder that is none", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kitchen-repo-"));
  try {
    const board = path.join(dir, "board");
    fs.mkdirSync(path.join(board, ".git", "refs", "heads"), { recursive: true });
    fs.writeFileSync(path.join(board, ".git", "HEAD"), "ref: refs/heads/main\n");
    fs.writeFileSync(path.join(board, ".git", "refs", "heads", "main"), "abcdef1234567890\n");
    fs.mkdirSync(path.join(board, "lib"));
    assert.equal(repos.findRepo(path.join(board, "lib")), board);
    assert.equal(repos.commitOf(board), "abcdef1");
    assert.equal(repos.findRepo(path.parse(dir).root), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("cli: desserts as JSON, and exit 2 without a Square token", () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "kitchen-cli-"));
  try {
    const env = { ...process.env, KITCHEN_CONFIG: path.join(data, "none.json"), KITCHEN_DATA: data };
    delete env.KITCHEN_MOCK;
    const none = spawnSync(process.execPath, [path.join(KITCHEN, "cli.js"), "desserts"], { env, encoding: "utf8" });
    assert.equal(none.status, 2);
    assert.equal(none.stdout, "");
    const mock = spawnSync(process.execPath, [path.join(KITCHEN, "cli.js"), "desserts"], { env: { ...env, KITCHEN_MOCK: "1" }, encoding: "utf8", timeout: 60000 });
    assert.equal(mock.status, 0, mock.stderr);
    const answer = JSON.parse(mock.stdout);
    assert.ok(answer.items.some((i) => i.name === "Cheesecake"));
    assert.ok(Array.isArray(answer.drinks));
    assert.equal(spawnSync(process.execPath, [path.join(KITCHEN, "cli.js"), "nope"], { env }).status, 64);
  } finally {
    fs.rmSync(data, { recursive: true, force: true });
  }
});
