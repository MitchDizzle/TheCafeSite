// The printed cheat sheet (front/ticket-names.html) against the real rules:
// every example on it, rung To Go as the counter rings everything, has to
// come out the way the sheet says.
// Run: node --test kitchen/tests/
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { toTicket } = require("./board.js");

const html = fs.readFileSync(path.join(__dirname, "..", "front", "ticket-names.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const examples = [...html.matchAll(/<(?:tr|li)((?:\s+data-[\w-]+="[^"]*")+)>/g)]
  .map((m) => Object.fromEntries([...m[1].matchAll(/data-([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])));

test("the cheat sheet has its examples", () => assert.ok(examples.length >= 15, `${examples.length} found`));

for (const ex of examples) {
  test(`cheat sheet: ${ex.name}${ex.note ? ` (note: ${ex.note})` : ""}`, () => {
    const rung = new Date();
    rung.setHours(10, 40, 0, 0);
    const { ticket: t, reason } = toTicket({
      id: "SHEETORDER000001", state: "COMPLETED", created_at: rung.toISOString(), ticket_name: ex.name,
      source: { name: "Square Point of Sale" }, tenders: [{ id: "r7kq2mXpLw", type: "CARD" }],
      fulfillments: [{ uid: "f1", type: "PICKUP", state: "COMPLETED", pickup_details: { schedule_type: "ASAP" } }],
      line_items: [{ uid: "a", quantity: "1", name: "Cheeseburger", ...(ex.note ? { note: ex.note } : {}) }],
    });
    if (ex.dining === "none") return assert.match(reason, /not for the kitchen/);
    assert.equal(t.label, ex.label);
    assert.equal(t.toGo, ex.dining === "togo");
    assert.equal(t.group, ex.group || null);
    assert.equal(t.test, ex.test === "yes");
    assert.equal(t.dueAt && new Date(t.dueAt).toTimeString().slice(0, 5), ex.due || null);
    assert.equal(!!t.items[0].toGo, ex["item-togo"] === "yes");
    assert.equal(t.items[0].note, ex["item-note"] || null);
  });
}
