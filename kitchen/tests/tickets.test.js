// The rules that turn Square's orders into tickets: what a ticket is called,
// to go or for here, what the kitchen makes and what the front adds, online
// or counter, and when a ticket is on each screen. Orders are shaped like
// the mock orders in server.js and the raw orders seen on /check.
// Run: node --test kitchen/tests/
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const board = require("./board.js");

const { toTicket, isOnline, hiddenReason, frontHiddenReason, readyAt, minutesFromNow } = board;
const { waitUntil, markSameTable } = require("../lib/tickets");
// How far ahead an order goes on is learned from the daily history, and
// test mode's made-up history changes with the date (lib/mock.js), so one
// day a 1-item pickup went on 16 minutes ahead. These tests go by the
// fallback (showAheadMinutes, 15), learned from no history for today;
// lead.test.js covers the learning.
require("../lib/lead").learn({}, require("../lib/util").localDate());

const li = (quantity, name, extra = {}) => ({ quantity: String(quantity), name, ...extra });

// A paid counter sale as the Restaurants POS sends it: COMPLETED, with its
// To Go fulfillment already COMPLETED too.
function counter(extra = {}) {
  return {
    id: "COUNTERORDER0001",
    state: "COMPLETED",
    created_at: minutesFromNow(-2),
    source: { name: "Square Point of Sale" },
    tenders: [{ id: "r7kq2mXpLw", type: "CARD" }],
    fulfillments: [{ uid: "f1", type: "PICKUP", state: "COMPLETED", pickup_details: { schedule_type: "ASAP" } }],
    line_items: [li(1, "Cheeseburger")],
    ...extra,
  };
}

// A Square Online pickup, named as Square names them since 2026-10-12.
function online(extra = {}, fulfillment = {}) {
  return {
    id: "WEBORDER00000002",
    state: "OPEN",
    created_at: minutesFromNow(-6),
    source: { name: "Ordering Profile - Web" },
    fulfillments: [{ uid: "f1", type: "PICKUP", state: "PROPOSED",
      pickup_details: { pickup_at: minutesFromNow(10), schedule_type: "SCHEDULED", recipient: { display_name: "Pat" } }, ...fulfillment }],
    line_items: [li(1, "Breakfast Sandwich", { modifiers: [{ name: "Biscuit" }, { name: "Bacon" }] })],
    ...extra,
  };
}

// A DoorDash delivery: DoorDash-managed, timed to the courier.
function doordash(extra = {}) {
  return {
    id: "DOORDASHORDER011",
    state: "OPEN",
    created_at: minutesFromNow(-5),
    source: { name: "DoorDash" },
    ticket_name: "DoorDash",
    tenders: [{ id: "DDTENDER", type: "OTHER" }],
    fulfillments: [{ uid: "f1", type: "DELIVERY", state: "PROPOSED",
      delivery_details: { schedule_type: "ASAP", courier_pickup_at: minutesFromNow(8), courier_provider_name: "DoorDash", managed_delivery: true } }],
    line_items: [li(1, "Fried Potatoes")],
    ...extra,
  };
}

const ticketOf = (order) => {
  const { ticket, reason } = toTicket(order);
  assert.ok(ticket, `expected a ticket, got "${reason}"`);
  return ticket;
};

beforeEach(() => board.reset());

// ---------------------------------------------------------------- names

test("what a ticket is called: its name, a table, the customer, the receipt, or the order id", () => {
  // [order, label, table, to go]. A bare number on a counter sale is a table
  // and For Here (rung To Go, the POS default, but a table means eating
  // here); on an online order it's just a name.
  const cases = [
    [counter({ ticket_name: "Bob" }), "Bob", null, true],
    [online(), "Pat", null, true],
    [counter({ ticket_name: "5" }), "Table 5", "5", false],
    [online({ ticket_name: "12" }, { pickup_details: { pickup_at: minutesFromNow(10) } }), "12", null, true],
    [counter(), "#R7KQ", null, true], // no name, paid: the receipt number
    [counter({ tenders: [], state: "OPEN" }), "#0001", null, true], // no name, no payment
  ];
  for (const [o, label, table, toGo] of cases) {
    const t = ticketOf(o);
    assert.deepEqual([t.label, t.table, t.toGo], [label, table, toGo], label);
  }
  assert.equal(ticketOf(counter({ ticket_name: "Bob" })).name, "Bob");
  // A ticket named TEST is a practice order.
  for (const [name, test] of [["Test order", true], ["TEST", true], ["Testa", false]]) assert.equal(ticketOf(counter({ ticket_name: name })).test, test, name);
});

test("a time in a counter ticket's name makes it due then", () => {
  // Local times on the PC, as the POS rings them.
  const rung = (h, m) => new Date(2026, 9, 13, h, m).toISOString();
  const due = (name, at) => ticketOf(counter({ ticket_name: name, created_at: at }));
  let t = due("Mike 1:00", rung(12, 33));
  assert.equal(t.label, "Mike");
  assert.equal(t.dueAt, new Date(2026, 9, 13, 13, 0).toISOString(), "1:00 rung at 12:33 is 1pm");
  assert.equal(due("11:30 Sue", rung(8, 5)).dueAt, new Date(2026, 9, 13, 11, 30).toISOString());
  assert.equal(due("Bob 1pm", rung(9, 0)).dueAt, new Date(2026, 9, 13, 13, 0).toISOString());
  assert.equal(due("Ann 7:45am", rung(6, 30)).dueAt, new Date(2026, 9, 13, 7, 45).toISOString());
  assert.equal(due("Kay 12:15", rung(12, 33)).dueAt, new Date(2026, 9, 13, 12, 15).toISOString(), "a little before it was rung: due, and late");
  t = due("1:30", rung(12, 0));
  assert.equal(t.label, "#R7KQ", "only a time: the receipt number");
  assert.equal(t.dueAt, new Date(2026, 9, 13, 13, 30).toISOString());
  for (const name of ["Mike 2", "Table 5", "Mike", "Jo 99:00"]) assert.equal(due(name, rung(12, 0)).dueAt, null, name);
  assert.equal(due("5", rung(12, 0)).label, "Table 5");
});

test("a time cut off by Square's 30-character name limit is read as early as it could be", () => {
  const rung = (h, m) => new Date(2026, 9, 27, h, m).toISOString();
  const due = (name, at) => ticketOf(counter({ ticket_name: name, created_at: at }));
  // "Krystal (frontier heritage) 11:30", as Square sent it on 2026-10-27.
  let t = due("Krystal (frontier heritage) 11", rung(10, 11));
  assert.equal(t.dueAt, new Date(2026, 9, 27, 11, 0).toISOString());
  assert.equal(t.label, "Krystal (frontier heritage)");
  assert.equal(due("Krystal (frontier heritage) 11:", rung(10, 11)).dueAt, new Date(2026, 9, 27, 11, 0).toISOString());
  assert.equal(due("Krystal (frontier heritage 11:3", rung(10, 11)).dueAt, new Date(2026, 9, 27, 11, 30).toISOString());
  // Shorter than the limit, nothing was cut: a bare number is still just a name.
  assert.equal(due("Krystal 11", rung(10, 11)).dueAt, null);
});

test("a * in a counter ticket's name keeps the sale off both screens", () => {
  for (const name of ["*", "* Bob", "Bob*", "*5"]) {
    const { ticket, reason } = toTicket(counter({ ticket_name: name }));
    assert.equal(ticket, undefined, name);
    assert.match(reason, /not for the kitchen/);
  }
  assert.ok(toTicket(counter({ ticket_name: "Bob" })).ticket);
  // An online order's name is the customer's, never a mark.
  assert.ok(toTicket(online({}, { pickup_details: { pickup_at: minutesFromNow(10), recipient: { display_name: "Pat*" } } })).ticket);
});

// ---------------------------------------------------------------- to go or for here

test("an item whose note says to go goes under the TO GO line on a For Here ticket", () => {
  // 2026-11-09: the POS's per-item To Go never reaches Square's Orders API.
  const here = [{ uid: "f1", type: "IN_STORE", state: "COMPLETED" }];
  const t = ticketOf(counter({ ticket_name: "24", fulfillments: here, line_items: [
    li(1, "Healthy Plate"),
    li(1, "Lunch Special", { note: "to go" }),
    li(1, "Patty Melt", { note: "No onion, to go" }),
    li(1, "Philly Steak Sandwich", { note: "TO-GO" }),
    li(1, "Reuben Sandwich", { note: "Togo please" }),
    li(1, "Cheeseburger", { note: "Toasted bun" }),
  ] }));
  assert.equal(t.toGo, false);
  const by = Object.fromEntries(t.items.map((it) => [it.name, it]));
  for (const name of ["Lunch Special", "Patty Melt", "Philly Steak Sandwich", "Reuben Sandwich"]) assert.equal(by[name].toGo, true, name);
  assert.equal(by["Lunch Special"].note, null);
  assert.equal(by["Patty Melt"].note, "No onion");
  assert.equal(by["Philly Steak Sandwich"].note, null);
  assert.equal(by["Reuben Sandwich"].note, "please");
  assert.equal(by["Healthy Plate"].toGo, undefined);
  assert.equal(by.Cheeseburger.toGo, undefined);
  assert.equal(by.Cheeseburger.note, "Toasted bun");
  assert.deepEqual(t.items.slice(-4).map((it) => it.name).sort(), ["Lunch Special", "Patty Melt", "Philly Steak Sandwich", "Reuben Sandwich"], "the to-go items last");
});

test("to go in a note, however it's typed", () => {
  const here = [{ uid: "f1", type: "IN_STORE", state: "COMPLETED" }];
  const item = (note) => ticketOf(counter({ fulfillments: here, line_items: [li(1, "Healthy Plate"), li(1, "Patty Melt", { note })] }))
    .items.find((it) => it.name === "Patty Melt");
  for (const note of ["to go", "To Go", "TO-GO", "togo", "2go", "2 go", "2-Go", "t/go", "to/go", "no onion 2go", "2go, no onion", "(to go)"]) {
    assert.equal(item(note).toGo, true, note);
  }
  assert.equal(item("no onion 2go").note, "no onion");
  assert.equal(item("2go, no onion").note, "no onion");
  for (const note of ["no tomato", "potato gone", "2 good", "toast", "going light on mayo", "12go"]) assert.equal(item(note).toGo, undefined, note);
});

test("To Go on the POS is a PICKUP fulfillment; For Here is IN_STORE; none is for here", () => {
  assert.equal(ticketOf(counter()).toGo, true);
  assert.equal(ticketOf(counter({ fulfillments: [{ type: "IN_STORE", state: "COMPLETED" }] })).toGo, false);
  assert.equal(ticketOf(counter({ fulfillments: undefined })).toGo, false);
});

test("online and DoorDash orders are always to go", () => {
  assert.equal(ticketOf(online()).toGo, true);
  assert.equal(ticketOf(doordash()).toGo, true);
});

test("a split order is a For Here ticket with the to-go items last", () => {
  const t = ticketOf(counter({
    ticket_name: "7",
    line_items: [
      li(2, "Lunch Special", { uid: "L3", variation_name: "Meatloaf" }),
      li(1, "Cheeseburger", { uid: "L1", variation_name: "Regular", modifiers: [{ name: "No onion" }] }),
      li(1, "Soup of the Day", { uid: "L2", variation_name: "Bowl" }),
    ],
    fulfillments: [
      { uid: "F1", type: "IN_STORE", state: "COMPLETED", line_item_application: "ENTRY_LIST", entries: [{ line_item_uid: "L1" }, { line_item_uid: "L2" }] },
      { uid: "F2", type: "PICKUP", state: "COMPLETED", line_item_application: "ENTRY_LIST", entries: [{ line_item_uid: "L3" }] },
    ],
  }));
  assert.equal(t.toGo, false);
  assert.deepEqual(t.items.map((it) => [it.name, !!it.toGo]), [
    ["Cheeseburger", false],
    ["Soup of the Day", false],
    ["Lunch Special", true],
  ]);
  assert.equal(t.items[0].variation, null, "Regular isn't printed");
  assert.equal(t.items[2].variation, "Meatloaf");
});

test("the meat that isn't the item's first variation is flagged", () => {
  const { catalog } = require("../lib/catalog");
  const saved = catalog.firstVariation;
  catalog.firstVariation = new Map([["cheeseburger", "Beef"], ["cordon bleu sandwich", "Chicken"]]);
  try {
    const t = ticketOf(counter({ line_items: [
      li(1, "Cheeseburger", { variation_name: "Beef" }),
      li(2, "Cheeseburger", { variation_name: "Chicken" }),
      li(1, "Cordon Bleu Sandwich", { variation_name: "Chicken" }),
      li(1, "Cordon Bleu Sandwich", { variation_name: "Beef" }),
      li(1, "Soup of the Day", { variation_name: "Bowl" }),
    ] }));
    assert.deepEqual(t.items.map((it) => it.insteadOf), [null, "Beef", null, "Chicken", null]);
    catalog.firstVariation = new Map();
    const unknown = ticketOf(counter({ line_items: [li(1, "Navajo Burger", { variation_name: "Chicken" }), li(1, "Hamburger", { variation_name: "Beef" })] }));
    assert.deepEqual(unknown.items.map((it) => it.insteadOf), ["Beef", null], "no catalog: chicken is the one flagged");
  } finally {
    catalog.firstVariation = saved;
  }
});

test("a To Go modifier marks that item to go on a For Here ticket, and isn't printed", () => {
  const t = ticketOf(counter({
    fulfillments: [{ type: "IN_STORE", state: "COMPLETED" }],
    line_items: [li(1, "Reuben", { modifiers: [{ name: "To Go" }, { name: "No kraut" }] }), li(1, "BLT")],
  }));
  assert.deepEqual(t.items.map((it) => it.name), ["BLT", "Reuben"]);
  assert.equal(t.items[1].toGo, true);
  assert.deepEqual(t.items[1].mods, ["No kraut"]);
});

test("on a To Go ticket nothing is singled out as to go", () => {
  const t = ticketOf(counter({ line_items: [li(1, "Reuben", { modifiers: [{ name: "to-go" }] })] }));
  assert.equal(t.toGo, true);
  assert.equal("toGo" in t.items[0], false);
});

// ---------------------------------------------------------------- what the kitchen makes, what the front adds

test("condiment packets come off the kitchen ticket and onto the front's list, totalled", () => {
  const t = ticketOf(counter({
    line_items: [
      li(2, "Cheeseburger", { modifiers: [{ name: "Add bacon" }, { name: "Ketchup packet" }] }),
      li(1, "Patty Melt", { modifiers: [{ name: "Ketchup packet", quantity: "2" }, { name: "Extra pickles", quantity: "2" }] }),
    ],
  }));
  assert.deepEqual(t.items[0].mods, ["Add bacon"]);
  assert.deepEqual(t.items[1].mods, ["Extra pickles ×2"]);
  assert.deepEqual(t.front.map((it) => [it.qty, it.name]), [[4, "Ketchup packet"]]);
});

test("skip-list items go on the front's list, matched by name in any case", () => {
  board.setSkip({ items: ["iced tea / fountain drink"], categories: [] });
  const t = ticketOf(counter({ line_items: [li(1, "Turkey Club"), li(2, "Iced Tea / Fountain Drink")] }));
  assert.deepEqual(t.items.map((it) => it.name), ["Turkey Club"]);
  assert.deepEqual(t.front.map((it) => [it.qty, it.name]), [[2, "Iced Tea / Fountain Drink"]]);
});

test("a whole skipped category covers its items, from Square's catalog", async () => {
  await board.loadCatalog(); // test mode's stand-in catalog
  board.setSkip({ items: [], categories: ["drinks"] });
  const t = ticketOf(counter({ line_items: [li(1, "Big Breakfast"), li(1, "Coffee")] }));
  assert.deepEqual(t.items.map((it) => it.name), ["Big Breakfast"]);
  assert.deepEqual(t.front.map((it) => it.name), ["Coffee"]);
});

test("a hot sandwich's chips go first on the front's list, totalled; the kitchen still sees them (Mitch 2026-12-02)", () => {
  board.setSkip({ items: ["Iced Tea / Fountain Drink"], categories: [] });
  const t = ticketOf(counter({ line_items: [
    li(2, "Patty Melt", { modifiers: [{ name: "Classic Lays" }, { name: "Ketchup packet" }] }),
    li(1, "Reuben", { modifiers: [{ name: "BBQ Chips" }] }),
    li(1, "Hot Ham & Cheese", { modifiers: [{ name: "No Side" }] }),
    li(1, "Iced Tea / Fountain Drink"),
  ] }));
  assert.deepEqual(t.front.map((it) => [it.qty, it.name]), [[2, "Classic Lays"], [1, "BBQ Chips"], [1, "Iced Tea / Fountain Drink"], [2, "Ketchup packet"]]);
  assert.deepEqual(t.items[0].sides, ["Classic Lays"], "still on the kitchen ticket, as its side");
  assert.deepEqual(t.items[0].mods, []);
});

test("the plate's sides apart from its toppings, by the Square list they're on (Mitch 2026-12-09)", () => {
  const { catalog } = require("../lib/catalog");
  const saved = { modList: catalog.modList, sideNames: catalog.sideNames };
  catalog.modList = new Map([["M-MASH", "Side 1"], ["M-CORN", "Side 2"], ["M-ONION", "Toppings"], ["M-CUKE", "Hot Sandwich Side"], ["M-RANCH", "Dressing on the side"]]);
  catalog.sideNames = new Set(["green beans"]);
  try {
    const t = ticketOf(counter({ line_items: [
      li(1, "Lunch Special", { variation_name: "Meatloaf", modifiers: [{ name: "Mashed Potatoes", catalog_object_id: "M-MASH" }, { name: "No Onion", catalog_object_id: "M-ONION" },
        { name: "Corn", catalog_object_id: "M-CORN", quantity: "2" }] }),
      li(1, "Patty Melt", { modifiers: [{ name: "Cucumber Salad", catalog_object_id: "M-CUKE" }, { name: "Extra Cheese" }, { name: "Ranch", catalog_object_id: "M-RANCH" }] }),
      // No id: known by its name, an option on a side list.
      li(1, "Reuben", { modifiers: [{ name: "Green Beans" }, { name: "Add Bacon" }] }),
    ] }));
    assert.deepEqual(t.items[0].mods, ["No Onion"]);
    assert.deepEqual(t.items[0].sides, ["Mashed Potatoes", "Corn ×2"]);
    assert.deepEqual(t.items[1].mods, ["Extra Cheese", "Ranch"]);
    assert.deepEqual(t.items[1].sides, ["Cucumber Salad"]);
    assert.deepEqual(t.items[2].mods, ["Add Bacon"]);
    assert.deepEqual(t.items[2].sides, ["Green Beans"]);
  } finally {
    Object.assign(catalog, saved);
  }
});

test("a Lunch Special side that isn't the day's is flagged with the one it replaced (Mitch 2026-12-18)", () => {
  const { catalog } = require("../lib/catalog");
  const saved = { modList: catalog.modList, sideNames: catalog.sideNames, sideDefault: catalog.sideDefault };
  catalog.sideNames = new Set(["corn"]);
  catalog.modList = new Map([["M-MASH", "Side 1"], ["M-SALAD", "Side 1"], ["M-CORN", "Side 2"], ["M-BEANS", "Side 2"], ["M-BROC", "Side 3"], ["M-CUKE", "Hot Sandwich Side"]]);
  // Side 3 is an "or" side: nothing picked, so nothing to flag.
  catalog.sideDefault = new Map([["side 1", { id: "M-MASH", name: "Mashed Potatoes" }], ["side 2", { id: "M-CORN", name: "Corn" }]]);
  try {
    const t = ticketOf(counter({ line_items: [
      li(1, "Lunch Special", { modifiers: [{ name: "Mashed Potatoes", catalog_object_id: "M-MASH" }, { name: "Green Beans", catalog_object_id: "M-BEANS" }, { name: "Broccoli", catalog_object_id: "M-BROC" }] }),
      li(1, "Lunch Special", { modifiers: [{ name: "Tossed Salad", catalog_object_id: "M-SALAD" }, { name: "Corn", catalog_object_id: "M-CORN" }] }),
      li(1, "Patty Melt", { modifiers: [{ name: "Cucumber Salad", catalog_object_id: "M-CUKE" }] }),
      li(1, "Lunch Special", { modifiers: [{ name: "Corn" }] }),
    ] }));
    assert.deepEqual(t.items[0].sideSwaps, [null, "Corn", null]);
    assert.deepEqual(t.items[1].sideSwaps, ["Mashed Potatoes", null]);
    assert.deepEqual(t.items[2].sideSwaps, [null], "not a Lunch Special list");
    assert.deepEqual(t.items[3].sideSwaps, [null], "no id: not flagged");
  } finally {
    Object.assign(catalog, saved);
  }
});

test("the day's side is read from Square's lists, the item's own pick first, none on a list switched off", () => {
  const { catalog } = require("../lib/catalog");
  const { buildCatalog } = require("../lib/catalog");
  const opt = (id, name, on = false) => ({ id, type: "MODIFIER", modifier_data: { name, on_by_default: on } });
  const built = buildCatalog([
    { type: "MODIFIER_LIST", id: "L1", modifier_list_data: { name: "Side 1", modifiers: [opt("A", "Mashed Potatoes", true), opt("B", "Tossed Salad")] } },
    { type: "MODIFIER_LIST", id: "L2", modifier_list_data: { name: "Side 2", modifiers: [opt("C", "Corn"), opt("D", "Peas")] } },
    { type: "MODIFIER_LIST", id: "L3", modifier_list_data: { name: "Side 3", modifiers: [opt("E", "Beans", true)] } },
    { type: "ITEM", id: "I", item_data: { name: "Lunch Special", modifier_list_info: [
      { modifier_list_id: "L1", enabled: true },
      { modifier_list_id: "L2", enabled: true, modifier_overrides: [{ modifier_id: "D", on_by_default_override: "YES" }] },
      { modifier_list_id: "L3", enabled: false },
    ] } },
  ]);
  assert.deepEqual([...built.sideDefault], [["side 1", { id: "A", name: "Mashed Potatoes" }], ["side 2", { id: "D", name: "Peas" }]]);
  assert.ok(catalog.sideDefault instanceof Map);
});

test("only chips are the front's: the special's sides, deli salads and soup stay with the kitchen (Mitch 2026-12-03)", () => {
  const t = ticketOf(counter({ line_items: [
    li(1, "Lunch Special", { modifiers: [{ name: "Mac & Cheese" }, { name: "Corn" }] }),
    li(1, "Patty Melt", { modifiers: [{ name: "Cucumber Salad" }] }),
    li(1, "Reuben", { modifiers: [{ name: "Cup of Soup" }] }),
    li(1, "Philly Steak Sandwich", { modifiers: [{ name: "Doritos" }] }),
  ] }));
  assert.deepEqual(t.front.map((it) => [it.qty, it.name]), [[1, "Doritos"]]);
});

test("a DoorDash order's chips sides lead its bag check", () => {
  const t = ticketOf(doordash({ line_items: [li(1, "Patty Melt", { modifiers: [{ name: "Doritos" }] })] }));
  assert.deepEqual(t.bagCheck.map((it) => [it.qty, it.name]), [[1, "Doritos"]]);
  assert.deepEqual(t.front, []);
});

test("a counter sale of only skipped items shows nowhere", () => {
  board.setSkip({ items: ["Chips"], categories: [] });
  assert.equal(toTicket(counter({ line_items: [li(1, "Chips")] })).reason, "every item is on the skip list (or a gift card or a catering custom amount)");
});

test("an online order goes to the kitchen whole: skipped items and packets too", () => {
  board.setSkip({ items: ["Chips", "Iced Tea / Fountain Drink"], categories: [] });
  const t = ticketOf(online({ line_items: [li(1, "Burger", { modifiers: [{ name: "Ketchup packet", quantity: "2" }] }), li(2, "Iced Tea / Fountain Drink")] }));
  assert.deepEqual(t.items.map((it) => [it.qty, it.name, it.mods]), [[1, "Burger", ["Ketchup packet ×2"]], [2, "Iced Tea / Fountain Drink", []]]);
  assert.deepEqual(t.front, [], "nothing for the front to add");
});

test("a DoorDash order's drinks, chips, desserts and packets are its bag check; the kitchen still gets it all", () => {
  board.setSkip({ items: ["Chips", "Iced Tea / Fountain Drink"], categories: [] });
  const t = ticketOf(doordash({ line_items: [
    li(1, "Fried Potatoes", { modifiers: [{ name: "Ketchup packet", quantity: "2" }] }),
    li(2, "Iced Tea / Fountain Drink"), li(1, "Chips", { variation_name: "BBQ" }), li(1, "Cheesecake"),
  ] }));
  assert.deepEqual(t.items.map((it) => it.name), ["Fried Potatoes", "Iced Tea / Fountain Drink", "Chips", "Cheesecake"]);
  assert.deepEqual(t.bagCheck.map((it) => [it.qty, it.name]), [[2, "Iced Tea / Fountain Drink"], [1, "Chips"], [1, "Cheesecake"], [2, "Ketchup packet"]]);
  assert.deepEqual(t.front, []);
});

test("only DoorDash gets a bag check, and only with something to check", () => {
  board.setSkip({ items: ["Iced Tea / Fountain Drink"], categories: [] });
  assert.deepEqual(ticketOf(online({ line_items: [li(1, "Burger"), li(1, "Iced Tea / Fountain Drink")] })).bagCheck, []);
  assert.deepEqual(ticketOf(counter({ line_items: [li(1, "Burger"), li(1, "Iced Tea / Fountain Drink")] })).bagCheck, []);
  assert.deepEqual(ticketOf(doordash()).bagCheck, []);
  const pickup = ticketOf(doordash({ source: { name: "DoorDash - Storefront" }, line_items: [li(1, "Omelet"), li(1, "Iced Tea / Fountain Drink")] }));
  assert.deepEqual(pickup.bagCheck.map((it) => it.name), ["Iced Tea / Fountain Drink"]);
});

test("an online order of only skipped items goes to the kitchen like any other", () => {
  board.setSkip({ items: ["Chips", "V8"], categories: [] });
  const t = ticketOf(online({ line_items: [li(2, "V8"), li(1, "Chips", { variation_name: "BBQ", modifiers: [{ name: "Ketchup packet" }] })] }));
  assert.deepEqual(t.items.map((it) => [it.qty, it.name]), [[2, "V8"], [1, "Chips"]]);
  assert.deepEqual(t.front, []);
  assert.equal(hiddenReason(t, Date.now()), null);
  assert.equal(frontHiddenReason(t, Date.now()), null);
  assert.equal(readyAt(t), null, "ready once the kitchen presses Done");
});

test("gift cards and catering custom amounts never go on a ticket; other custom amounts do (Mitch 2026-12-30)", () => {
  const nowhere = "every item is on the skip list (or a gift card or a catering custom amount)";
  const custom = (extra = {}) => ({ quantity: "1", item_type: "CUSTOM_AMOUNT", ...extra });
  assert.equal(toTicket(counter({ line_items: [li(1, "eGift Card", { item_type: "GIFT_CARD" })] })).reason, nowhere);
  assert.equal(toTicket(counter({ line_items: [custom({ note: "Catering for Friday" })] })).reason, nowhere);
  assert.equal(toTicket(counter({ ticket_name: "Smith CATERING", line_items: [custom()] })).reason, nowhere);
  assert.equal(toTicket(counter({ note: "catering deposit", line_items: [custom()] })).reason, nowhere);
  // Catering with a Reuben: only the Reuben is the kitchen's.
  const t = ticketOf(counter({ line_items: [li(1, "Reuben"), custom({ note: "catering" })] }));
  assert.deepEqual(t.items.map((it) => it.name), ["Reuben"]);
  assert.deepEqual(t.front, []);
  // Any other one shows, under its note.
  const shown = (o) => ticketOf(counter(o)).items.map((it) => [it.name, it.note]);
  assert.deepEqual(shown({ line_items: [custom({ note: "Brisket plate" })] }), [["Brisket plate", null]]);
  assert.deepEqual(shown({ line_items: [custom({ name: "Custom Amount", note: "Brisket plate, to go" })] }), [["Brisket plate", null]]);
  assert.deepEqual(shown({ line_items: [li(1, "Reuben"), custom()] }), [["Reuben", null], ["Custom amount", null]]);
});

test("an item's own note and the order's note are kept", () => {
  const t = ticketOf(online({ line_items: [li(1, "Build Your Own", { note: "Mayo on the side" })] },
    { pickup_details: { pickup_at: minutesFromNow(10), note: "Will call when outside" } }));
  assert.equal(t.items[0].note, "Mayo on the side");
  assert.equal(t.note, "Will call when outside");
});

test("an order with no items is no ticket", () => {
  assert.equal(toTicket(counter({ line_items: [] })).reason, "no items on the order");
});

// ---------------------------------------------------------------- online, DoorDash, counter

test("what counts as online", () => {
  const f = (extra) => ({ type: "PICKUP", state: "PROPOSED", ...extra });
  assert.equal(isOnline({ source: { name: "Ordering Profile - Web" } }, f()), true);
  assert.equal(isOnline({ source: { name: "Square Online" } }, f()), true);
  assert.equal(isOnline({ source: { name: "DoorDash" } }, f()), true);
  assert.equal(isOnline({ source: { name: "Uber Eats" } }, f()), true);
  // A scheduled pickup time, whatever the source says.
  assert.equal(isOnline({ source: { name: "Square Point of Sale" } }, f({ pickup_details: { pickup_at: minutesFromNow(30) } })), true);
  // A delivery DoorDash runs (a courier), even with no source name.
  assert.equal(isOnline({}, { type: "DELIVERY", delivery_details: { managed_delivery: true } }), true);
  assert.equal(isOnline({}, { type: "DELIVERY", delivery_details: { courier_provider_name: "DoorDash" } }), true);
  // The counter: an ASAP pickup step, a delivery rung on the POS, nothing at all.
  assert.equal(isOnline({ source: { name: "Square Point of Sale" } }, f({ pickup_details: { schedule_type: "ASAP" } })), false);
  assert.equal(isOnline({ source: { name: "Point of Sale" } }, { type: "DELIVERY", delivery_details: {} }), false);
  assert.equal(isOnline({}, undefined), false);
});

test("the kind of ticket, and when it's due", () => {
  const c = ticketOf(counter());
  assert.equal(c.kind, "COUNTER");
  assert.equal(c.dueAt, null);
  const o = online();
  assert.equal(ticketOf(o).kind, "PICKUP");
  assert.equal(ticketOf(o).dueAt, o.fulfillments[0].pickup_details.pickup_at);
  const d = doordash();
  assert.equal(ticketOf(d).kind, "DELIVERY");
  assert.equal(ticketOf(d).dueAt, d.fulfillments[0].delivery_details.courier_pickup_at);
  assert.equal(ticketOf(d).label, "DoorDash");
});

test("a counter sale's completed fulfillment means nothing; it waits for Done", () => {
  const t = ticketOf(counter());
  assert.equal(t.squareReady, false);
  assert.equal(hiddenReason(t, Date.now()), null);
  assert.equal(waitUntil(t, Date.now()), null);
});

test("an online order the front finished or canceled in Square is no ticket", () => {
  assert.equal(toTicket(online({}, { state: "COMPLETED" })).reason, "front already marked it completed");
  assert.equal(toTicket(online({}, { state: "FAILED" })).reason, "front already marked it failed");
  assert.equal(toTicket(online({}, { state: "CANCELED" })).reason, "canceled");
  assert.equal(toTicket(counter({ fulfillments: [{ type: "PICKUP", state: "CANCELED" }] })).reason, "canceled");
});

test("marked ready in Square: off the kitchen board, ready on the front", () => {
  const t = ticketOf(online({}, { state: "PREPARED" }));
  assert.equal(t.squareReady, true);
  assert.equal(hiddenReason(t, Date.now()), "front already marked it prepared");
  assert.equal(frontHiddenReason(t, Date.now()), null);
  assert.equal(readyAt(t), t.createdAt);
});

test("a Ready the board wrote itself follows Undo: the ticket comes back", () => {
  const t = ticketOf(online({}, { state: "PREPARED" }));
  board.markedReady[t.id] = new Date().toISOString();
  assert.equal(hiddenReason(t, Date.now()), null);
  assert.equal(readyAt(t), null);
});

// ---------------------------------------------------------------- paid or not

test("NOT PAID: a counter sale with nothing paid, with what's due; never paid or online", () => {
  const t = ticketOf(counter({ state: "OPEN", tenders: [], ticket_name: "Tammy", net_amount_due_money: { amount: 1200, currency: "USD" } }));
  assert.equal(t.unpaid, true);
  assert.equal(t.due, 12);
  assert.equal(hiddenReason(t, Date.now()), null, "cooked anyway");
  assert.equal(ticketOf(counter({ state: "OPEN" })).unpaid, false);
  assert.equal(ticketOf(online()).unpaid, false);
  assert.equal(ticketOf(online()).due, null);
});

// ---------------------------------------------------------------- on which screen

test("Done takes a ticket off the kitchen board and makes it ready on the front", () => {
  const t = ticketOf(counter());
  board.bumped[t.id] = new Date().toISOString();
  assert.equal(hiddenReason(t, Date.now()), "cleared with Done");
  assert.equal(frontHiddenReason(t, Date.now()), null);
  assert.equal(readyAt(t), board.bumped[t.id]);
});

test("Handed off clears the front only; Canceled clears both", () => {
  const t = ticketOf(counter());
  board.handedOff[t.id] = new Date().toISOString();
  assert.equal(hiddenReason(t, Date.now()), null);
  assert.equal(frontHiddenReason(t, Date.now()), "handed off at the front");
  delete board.handedOff[t.id];
  board.canceled[t.id] = new Date().toISOString();
  assert.equal(hiddenReason(t, Date.now()), "not paid; canceled at the front");
  assert.equal(frontHiddenReason(t, Date.now()), "not paid; canceled at the front");
});

test("a pickup goes on the board 15 minutes before it's due, waits from an hour, and is timed from then", () => {
  const soon = ticketOf(online({}, { pickup_details: { pickup_at: minutesFromNow(10) } }));
  const later = ticketOf(online({}, { pickup_details: { pickup_at: minutesFromNow(45) } }));
  const much = ticketOf(online({}, { pickup_details: { pickup_at: minutesFromNow(90) } }));
  assert.equal(board.cfg.showAheadMinutes, 15);
  assert.equal(hiddenReason(soon, Date.now()), null);
  assert.equal(waitUntil(soon, Date.now()), null);
  assert.equal(hiddenReason(later, Date.now()), "pickup is more than 15 min away");
  assert.equal(waitUntil(later, Date.now()), later.boardAt, "in the WAIT UNTIL row");
  assert.equal(later.boardAt, new Date(Date.parse(later.dueAt) - 15 * 6e4).toISOString());
  assert.equal(frontHiddenReason(later, Date.now()), null, "the front has it");
  assert.equal(waitUntil(much, Date.now()), null);
  assert.equal(frontHiddenReason(much, Date.now()), "pickup is more than 60 min away");
});

test("a phone order for later goes on the board 15 minutes before its time", () => {
  const rung = new Date(); rung.setHours(12, 0, 0, 0);
  const t = ticketOf(counter({ ticket_name: "Mike 1:30", created_at: rung.toISOString() }));
  const due = new Date(rung); due.setHours(13, 30);
  assert.equal(t.dueAt, due.toISOString());
  assert.equal(t.boardAt, new Date(due.getTime() - 15 * 6e4).toISOString());
});

test("DoorDash: off the kitchen board until a Dasher is assigned or 15 minutes", () => {
  const waiting = ticketOf(doordash({ created_at: minutesFromNow(-5) }));
  assert.equal(waiting.courier, null);
  assert.ok(waiting.holdUntil);
  assert.match(hiddenReason(waiting, Date.now()), /^waiting for a Dasher/);
  assert.equal(waitUntil(waiting, Date.now()), waiting.holdUntil, "in the WAIT UNTIL row");
  assert.equal(frontHiddenReason(waiting, Date.now()), null, "the front still sees it");
  const old = ticketOf(doordash({ id: "DOORDASHOLD", created_at: minutesFromNow(-16) }));
  assert.equal(old.holdUntil, null);
  assert.equal(hiddenReason(old, Date.now()), null);
  const dashed = doordash({ id: "DOORDASHED", created_at: minutesFromNow(-3) });
  dashed.fulfillments[0].delivery_details.note = "Courier Name: Sam\r\nCourier Phone Number: +15555550100";
  const t = ticketOf(dashed);
  assert.equal(t.courier, "Sam");
  assert.equal(t.holdUntil, null);
  assert.equal(hiddenReason(t, Date.now()), null);
});

test("DoorDash with pancakes or French toast goes on as it comes in, no wait for a Dasher", () => {
  for (const name of ["Pancakes (3)", "French Toast (6)"]) {
    const o = doordash({ id: `DOORDASHSLOW ${name}`, created_at: minutesFromNow(-1), line_items: [li(1, "Fried Potatoes"), li(1, name)] });
    const t = ticketOf(o);
    assert.equal(t.courier, null);
    assert.equal(t.holdUntil, null);
    assert.equal(hiddenReason(t, Date.now()), null, "on the kitchen board");
    assert.equal(Date.parse(t.boardAt), Date.parse(o.created_at));
    assert.equal(t.countFrom, t.boardAt, "timed from when it came in");
  }
  const later = doordash({ id: "DOORDASHSLOWLATER", line_items: [li(1, "Pancakes (3)")] });
  later.fulfillments[0].delivery_details.courier_pickup_at = minutesFromNow(120);
  assert.ok(hiddenReason(ticketOf(later), Date.now()), "one for later still goes by its time");
});

test("a big DoorDash order goes on as it comes in; drinks and chips don't make one big", () => {
  const big = ticketOf(doordash({ id: "DOORDASHBIG", created_at: minutesFromNow(-1), line_items: [li(4, "Cheeseburger"), li(2, "Fried Potatoes")] }));
  assert.equal(big.holdUntil, null);
  assert.equal(hiddenReason(big, Date.now()), null, "6 to make: on the kitchen board");
  const five = ticketOf(doordash({ id: "DOORDASHFIVE", created_at: minutesFromNow(-1), line_items: [li(5, "Cheeseburger")] }));
  assert.ok(five.holdUntil, "5 waits for a Dasher");
  const easy = ticketOf(doordash({ id: "DOORDASHEASY", created_at: minutesFromNow(-1), line_items: [li(6, "Biscuit & Gravy"), li(1, "Omelet")] }));
  assert.ok(easy.holdUntil, "biscuits & gravy is already made: 6 of them don't make it big");
  const { skipSets } = require("../lib/state");
  const had = skipSets.items.has("bottle juice");
  skipSets.items.add("bottle juice");
  const drinks = ticketOf(doordash({ id: "DOORDASHDRINKS", created_at: minutesFromNow(-1), line_items: [li(3, "Cheeseburger"), li(3, "Bottle Juice")] }));
  if (!had) skipSets.items.delete("bottle juice");
  assert.ok(drinks.holdUntil, "3 to make and 3 juices waits");
});

test("DoorDash is timed from when it goes on the kitchen board, not from the Dasher's time", () => {
  // 2026-11-09: one held for its Dasher came up already "11 min late".
  const dashed = doordash({ id: "DOORDASHCOUNT", created_at: minutesFromNow(-12) });
  dashed.fulfillments[0].delivery_details.note = "Courier Name: Sam";
  const t = ticketOf(dashed);
  assert.equal(t.countFrom, t.boardAt);
  const old = ticketOf(doordash({ id: "DOORDASHCOUNT2", created_at: minutesFromNow(-20) }));
  assert.equal(old.countFrom, new Date(Date.parse(old.boardAt)).toISOString(), "on after 15 minutes, counted from then");
  assert.equal(Date.parse(old.countFrom) - Date.parse(old.createdAt), 15 * 6e4);
  const storefront = ticketOf(online({ id: "DDSTOREFRONT02", source: { name: "DoorDash - Storefront" } },
    { pickup_details: { pickup_at: minutesFromNow(5), schedule_type: "ASAP" } }));
  assert.equal(storefront.countFrom, null, "a pickup still goes by its time");
});

test("a Dasher who drops a DoorDash order doesn't take it off the kitchen board", () => {
  const o = doordash({ id: "DOORDASHDROP", created_at: minutesFromNow(-4) });
  o.fulfillments[0].delivery_details.note = "Courier Name: Sam";
  const first = ticketOf(o);
  assert.equal(hiddenReason(first, Date.now()), null);
  delete o.fulfillments[0].delivery_details.note; // dropped, no one named yet
  const dropped = ticketOf(o);
  assert.equal(dropped.holdUntil, null);
  assert.equal(hiddenReason(dropped, Date.now()), null, "still on the board");
  assert.equal(dropped.countFrom, first.countFrom, "its timer keeps going");
  o.fulfillments[0].delivery_details.note = "Courier Name: Alex";
  const next = ticketOf(o);
  assert.equal(next.courier, "Alex");
  assert.equal(next.countFrom, first.countFrom);
});

test("a DoorDash Storefront pickup waits for no Dasher: it goes on like an online pickup", () => {
  // As Square sent Heather's on 2026-11-03: placed 8:27 for 8:37, held till 8:42 for a Dasher.
  const o = online({ id: "DDSTOREFRONT01", created_at: minutesFromNow(-10), source: { name: "DoorDash - Storefront" },
    ticket_name: "Heather C", tenders: [{ id: "DDTENDER", type: "OTHER" }] },
    { pickup_details: { pickup_at: minutesFromNow(1), schedule_type: "ASAP", recipient: { display_name: "Heather C" } } });
  const t = ticketOf(o);
  assert.equal(t.kind, "PICKUP");
  assert.equal(t.holdUntil, null);
  assert.equal(t.courier, null);
  assert.equal(hiddenReason(t, Date.now()), null, "on the kitchen board");
  assert.equal(t.boardAt, new Date(Date.parse(o.created_at)).toISOString(), "from when it came in, due in under 15 min");
});

test("DoorDash sent to the kitchen from the front: on the board at once, Dasher or not", () => {
  // 2026-11-03: the Dasher was at the counter before DoorDash named them in Square.
  const { sentNow } = require("../lib/state");
  const o = doordash({ id: "DOORDASHSENT", created_at: minutesFromNow(-2) });
  assert.ok(ticketOf(o).holdUntil, "waiting for a Dasher first");
  sentNow[o.id] = new Date().toISOString();
  const t = ticketOf(o);
  assert.equal(t.holdUntil, null);
  assert.equal(hiddenReason(t, Date.now()), null);
  assert.equal(waitUntil(t, Date.now()), null, "not in the WAIT UNTIL row");
  assert.equal(t.boardAt, sentNow[o.id]);
  delete sentNow[o.id];
});

test("DoorDash scheduled for later: goes on by its time, not 15 minutes after it came in", () => {
  // As Square sent one on 2026-10-28: placed at 10:20 for a 12:45 Dasher.
  const later = (id, dueIn, note) => {
    const o = doordash({ id, created_at: minutesFromNow(-20) });
    Object.assign(o.fulfillments[0].delivery_details, { schedule_type: "SCHEDULED", courier_pickup_at: minutesFromNow(dueIn),
      deliver_at: minutesFromNow(dueIn), prep_time_duration: "PT300S" }, note ? { note } : {});
    return ticketOf(o);
  };
  const t = later("DOORDASHLATER1", 145);
  assert.equal(t.boardAt, new Date(Date.parse(t.dueAt) - 15 * 6e4).toISOString());
  assert.equal(t.holdUntil, null, "not waiting for a Dasher");
  assert.match(hiddenReason(t, Date.now()), /more than/);
  assert.equal(waitUntil(t, Date.now()), null, "not in the WAIT UNTIL row yet");
  // An hour out it's in the row, by its own time; a Dasher named early changes nothing.
  const soon = later("DOORDASHLATER2", 45, "Courier Name: Sam\r\nCourier Phone Number: +15555550100");
  assert.match(hiddenReason(soon, Date.now()), /more than/);
  assert.equal(waitUntil(soon, Date.now()), soon.boardAt);
  assert.equal(soon.boardAt, new Date(Date.parse(soon.dueAt) - 15 * 6e4).toISOString());
  assert.equal(hiddenReason(later("DOORDASHLATER3", 10), Date.now()), null, "on the board 15 min before");
});

test("yesterday's open order greets nobody", () => {
  const t = ticketOf(counter({ created_at: minutesFromNow(-25 * 60) }));
  assert.equal(hiddenReason(t, Date.now()), "due before today");
  assert.equal(frontHiddenReason(t, Date.now()), "due before today");
});

// ---------------------------------------------------------------- /check

test("/check's one line about what Square sent", () => {
  assert.equal(board.orderDetail(counter({ state: "OPEN", tenders: [], net_amount_due_money: { amount: 1200 } })),
    "source: Square Point of Sale · order OPEN · fulfillment PICKUP COMPLETED · schedule ASAP · no payment · still due 12.00");
});

test("orders rung under one table number are tagged 1 of 2, 2 of 2; the number later in the day is a new table", () => {
  const at = (id, min, name = "5") => toTicket(counter({ id, ticket_name: name, created_at: minutesFromNow(min) })).ticket;
  const list = [at("B0000000002", -50), at("A0000000001", -52), at("C0000000003", -5), at("D0000000004", -51, "6"), at("E0000000005", -51, "Pat")];
  markSameTable(list);
  const tag = Object.fromEntries(list.map((t) => [t.id, t.tableOf ? `${t.tableOf.n}/${t.tableOf.of}` : null]));
  assert.deepEqual(tag, { A0000000001: "1/2", B0000000002: "2/2", C0000000003: null, D0000000004: null, E0000000005: null });
});

test("a big group, each with their own number: 21G, 22G, 23G are tagged as one group and sit together on the board; G2 is another group; 11a is still a time", () => {
  const { keepTablesTogether } = require("../lib/tickets");
  const at = (id, min, name) => toTicket(counter({ id, ticket_name: name, created_at: minutesFromNow(min) })).ticket;
  const kim = at("A0000000001", -10, "21G");
  assert.equal(kim.label, "Table 21");
  assert.equal(kim.group, "1");
  assert.equal(kim.toGo, false);
  assert.equal(at("Z0000000009", -10, "21 g2").group, "2");
  assert.equal(at("Y0000000008", -10, "11a").group, null); // a phone order due at 11am, as before
  const list = [kim, at("B0000000002", -9, "Pat"), at("C0000000003", -8, "22G"), at("D0000000004", -7, "30G2"), at("E0000000005", -6, "23 G"), at("F0000000006", -5, "31g2")];
  markSameTable(list);
  const tag = Object.fromEntries(list.map((t) => [t.id, t.tableOf ? `${t.tableOf.n}/${t.tableOf.of}` : null]));
  assert.deepEqual(tag, { A0000000001: "1/3", B0000000002: null, C0000000003: "2/3", D0000000004: "1/2", E0000000005: "3/3", F0000000006: "2/2" });
  // The board: each group's orders right after its first, in the order rung.
  assert.deepEqual(keepTablesTogether(list).map((t) => t.id), ["A0000000001", "C0000000003", "E0000000005", "B0000000002", "D0000000004", "F0000000006"]);
});

test("a For Here ticket with items to go takes two Dones: plates first, then the to-go part; Undo steps back one", () => {
  const { bump, unbump } = require("../lib/state");
  const t = toTicket(counter({
    id: "SPLITPLATES0001", ticket_name: "7",
    line_items: [li(1, "Cheeseburger", { uid: "L1" }), li(1, "Lunch Special", { uid: "L2" })],
    fulfillments: [
      { uid: "F1", type: "IN_STORE", state: "COMPLETED", line_item_application: "ENTRY_LIST", entries: [{ line_item_uid: "L1" }] },
      { uid: "F2", type: "PICKUP", state: "COMPLETED", line_item_application: "ENTRY_LIST", entries: [{ line_item_uid: "L2" }] },
    ],
  })).ticket;
  const hasToGo = t.items.some((it) => it.toGo);
  assert.ok(hasToGo);
  bump(t.id, hasToGo);
  assert.ok(board.platesDone[t.id]);
  assert.equal(hiddenReason(t, Date.now()), null); // still on the board
  bump(t.id, hasToGo);
  assert.ok(board.bumped[t.id]);
  unbump(t.id);
  assert.ok(!board.bumped[t.id] && board.platesDone[t.id]);
  unbump(t.id);
  assert.ok(!board.platesDone[t.id]);
});

test("a plate that is one of two shows the one picked, not its long name", () => {
  const plate = "Cranberry Chicken or Ham Salad Croissant";
  const t = toTicket(counter({ line_items: [
    li(1, "Lunch Special", { variation_name: plate, modifiers: [{ name: "Cranberry Ham Salad" }, { name: "On Wheat" }, { name: "Potato Salad" }] }),
    li(1, "Lunch Special", { variation_name: plate, modifiers: [{ name: "Potato Salad" }] }),
    li(1, "Lunch Special", { variation_name: "BBQ Ribs", modifiers: [{ name: "No Onion" }] }),
  ] })).ticket;
  assert.equal(t.items[0].variation, "Cranberry Ham Salad");
  assert.deepEqual(t.items[0].mods, ["On Wheat", "Potato Salad"]);
  assert.equal(t.items[1].variation, plate, "none picked: the long name stays, so the cook asks");
  assert.equal(t.items[2].variation, "BBQ Ribs");
  assert.deepEqual(t.items[2].mods, ["No Onion"]);
  const other = toTicket(counter({ line_items: [li(1, "Breakfast Sandwich", { variation_name: "Ham or Bacon", modifiers: [{ name: "Ham" }] })] })).ticket;
  assert.equal(other.items[0].variation, "Ham or Bacon", "only the daily items");
});

// ---------------------------------------------------------------- a wrong Handed off comes back (client 2026-11-10)

test("an online order the board marked picked up in Square stays a ticket, hidden while handed off, so Undo brings it back", () => {
  const st = require("../lib/state");
  const order = online({}, { state: "COMPLETED" });
  assert.ok(toTicket(order).reason, "picked up elsewhere (the POS): gone as before");
  st.markedDone[order.id] = new Date().toISOString();
  board.handedOff[order.id] = new Date().toISOString();
  const t = ticketOf(order);
  assert.equal(t.squareDone, true);
  assert.ok(hiddenReason(t, Date.now()), "off the kitchen board while handed off");
  assert.ok(frontHiddenReason(t, Date.now()), "off the front while handed off");
  delete board.handedOff[order.id]; // the front's Undo
  assert.equal(frontHiddenReason(t, Date.now()), null);
});

test("Undo on the kitchen board brings a handed-off order back on the front page too", () => {
  const { bump, unbump, keepOnFront, byHand } = require("../lib/state");
  const t = ticketOf(counter());
  bump(t.id, false);
  board.handedOff[t.id] = byHand[t.id] = new Date().toISOString();
  unbump(t.id);
  assert.ok(!board.bumped[t.id]);
  assert.ok(!board.handedOff[t.id] && !byHand[t.id]);
  assert.ok(keepOnFront[t.id], "and it stays until handed off by hand");
  assert.equal(frontHiddenReason(t, Date.now()), null);
});

test("a pickup sent to the kitchen early from the front: on the board now, timed from now", () => {
  // Mitch 2026-11-19: the customer is here before their pickup time.
  const { sentNow } = require("../lib/state");
  const o = online({ id: "PICKUPEARLY" }, { pickup_details: { pickup_at: minutesFromNow(45), schedule_type: "SCHEDULED", recipient: { display_name: "Pat" } } });
  const before = ticketOf(o);
  assert.ok(hiddenReason(before, Date.now()), "not on the board yet");
  assert.ok(waitUntil(before, Date.now()), "in the WAIT UNTIL row");
  assert.equal(before.countFrom, null);
  sentNow[o.id] = new Date().toISOString();
  const t = ticketOf(o);
  assert.equal(hiddenReason(t, Date.now()), null, "on the kitchen board");
  assert.equal(waitUntil(t, Date.now()), null);
  assert.equal(t.hereEarly, true);
  assert.equal(t.countFrom, sentNow[o.id], "counts up from when it was sent");
  delete sentNow[o.id];
});
