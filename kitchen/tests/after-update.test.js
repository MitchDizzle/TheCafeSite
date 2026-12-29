// The first start after an update (lib/after-update.js): a copy of the data
// as it was, the checks, and the board's banner when one fails.
// Run: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
require("./board.js");
const { DATA } = require("../lib/config");
const after = require("../lib/after-update");

test("after an update: copied once, checked, quiet when all is well", () => {
  fs.writeFileSync(path.join(DATA, "invoices.json"), '{"kept":1}');
  const first = after.run("aaa1111");
  assert.equal(first.to, "aaa1111");
  assert.equal(first.from, "an older version");
  assert.deepEqual(first.problems, [], "this checkout has everything");
  assert.equal(JSON.parse(fs.readFileSync(path.join(first.copiedTo, "invoices.json"), "utf8")).kept, 1, "data\\'s files copied as they were");
  assert.equal(after.run("aaa1111"), null, "the same version again: nothing to do");
  const next = after.run("bbb2222");
  assert.equal(next.from, "aaa1111");
  assert.match(after.line(), /bbb2222 first started .* \(was aaa1111\): all checks passed/);
  assert.equal(after.banner(), "", "nothing on the board when all is well");
});

test("after an update: a problem goes on the board's banner that day", () => {
  const { localDate } = require("../lib/util");
  fs.writeFileSync(path.join(DATA, "update-check-mock.json"), JSON.stringify({ to: "ccc", from: "bbb", at: new Date().toISOString(), date: localDate(), ok: false, problems: ["The signs module didn't load, so it's off (the black window says why)."] }));
  const fresh = require("../lib/after-update"); // the banner is kept 30 s: read it as a new start would
  delete require.cache[require.resolve("../lib/after-update")];
  assert.match(require("../lib/after-update").banner(), /^After today's update: The signs module didn't load.*Tell Mitch\.$/);
  assert.ok(fresh);
});
