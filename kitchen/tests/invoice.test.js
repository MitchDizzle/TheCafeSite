// Manage -> Numbers -> Paid invoice (lib/invoice.js): the money is Square's,
// a custom amount starts as "Catering", and the typed fields are checked.
// Run: node --test kitchen/tests/
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./board.js");
const invoice = require("../lib/invoice");

// A catering order rung as a custom amount and paid by a card over the phone.
const order = {
  id: "ORDER1", created_at: "2026-12-09T15:00:00Z", state: "COMPLETED",
  line_items: [{ item_type: "CUSTOM_AMOUNT", quantity: "1", base_price_money: { amount: 36225 }, gross_sales_money: { amount: 36225 } }],
  total_tax_money: { amount: 3369 }, total_tip_money: { amount: 0 }, total_money: { amount: 39594 },
  tenders: [{ id: "ABCD1234", type: "CARD", created_at: "2026-12-09T15:01:00Z", card_details: { card: { card_brand: "VISA", last_4: "1111" } } }],
};

test("the sale is Square's: subtotal, tax, total, the card, a custom amount as Catering", () => {
  const s = invoice.fromSquare(order, order.tenders[0], { receipt_number: "AbCd", card_details: { entry_method: "KEYED", card: { card_brand: "MASTERCARD", last_4: "5555" } } });
  assert.equal(s.subtotal, 362.25);
  assert.equal(s.tax, 33.69);
  assert.equal(s.total, 395.94);
  assert.equal(s.paid, true);
  assert.deepEqual(s.card, { brand: "Mastercard", last4: "5555" });
  assert.equal(s.keyed, true);
  assert.equal(s.receipt, "AbCd");
  assert.deepEqual(invoice.startingLines(s), [{ text: "Catering", qty: "", amount: 362.25 }]);
  // Without the payment, the order's own tender has the card.
  const t = invoice.fromSquare(order, order.tenders[0], null);
  assert.deepEqual(t.card, { brand: "Visa", last4: "1111" });
  assert.equal(t.receipt, "ABCD");
});

test("the typed fields: someone to bill, a line, amounts as numbers; lines checked against Square", () => {
  assert.equal(invoice.clean({ billTo: {}, lines: [{ text: "Catering" }] }).ok, false);
  assert.equal(invoice.clean({ billTo: { name: "Pat" }, lines: [] }).ok, false);
  assert.equal(invoice.clean({ billTo: { name: "Pat" }, lines: [{ text: "x", amount: "abc" }] }).ok, false);
  const c = invoice.clean({ billTo: { company: "Fort Leavenworth Unit" }, eventDate: "2026-12-12", lines: [{ text: "Boxed lunches", qty: "25", amount: "$300.00" }, { text: "Cookies", amount: "62.25" }, { text: "" }] });
  assert.equal(c.ok, true);
  assert.equal(c.details.lines.length, 2);
  assert.equal(c.details.lines[0].amount, 300);
  const s = invoice.fromSquare(order, order.tenders[0], null);
  assert.equal(invoice.linesCheck(c.details, s), null);
  assert.deepEqual(invoice.linesCheck({ lines: [{ text: "x", amount: 350 }] }, s), { sum: 350, subtotal: 362.25 });
  const html = invoice.renderInvoice(s, c.details);
  assert.match(html, /PAID/);
  assert.match(html, /Visa ending 1111/);
  assert.match(html, /\$395\.94/);
  assert.match(html, /Balance due/);
  assert.match(html, /Fort Leavenworth Unit/);
});
