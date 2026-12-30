// Square's orders into tickets: what each is called, to go or for here,
// what the kitchen makes and what the front adds, and when it's on each
// screen. The rules the tests check (tests/tickets.test.js).
const { cfg } = require("./config");
const { startOfToday } = require("./util");
const { catalog, isSideList } = require("./catalog");
const { leadMinutes } = require("./lead");
const { bumped, canceled, handedOff, markedReady, markedDone, sentNow, newTime, skipSets } = require("./state");

// An online order the front has picked up, canceled or failed is finished
// everywhere. PREPARED (marked ready in Order Manager, which texts the
// customer) is finished for the kitchen but not for the front: the bag is
// still on the counter waiting for the customer.
const GONE_FULFILLMENT = new Set(["COMPLETED", "CANCELED", "FAILED"]);
// Not items in the day's numbers (lib/stats.js): gift cards and keypad
// (custom amount) sales, whose money is counted apart.
const NOT_FOOD = new Set(["GIFT_CARD", "CUSTOM_AMOUNT"]);

// What goes on a ticket. A custom amount does, under the note typed with it
// (Mitch 2026-12-30: it showed nowhere from 2026-10-26), unless it's
// catering: "catering" in its note, the ticket name or the order's note.
const CATERING = /\bcater/i;
function onTicket(li, order) {
  if (li.item_type !== "CUSTOM_AMOUNT") return !NOT_FOOD.has(li.item_type);
  const notes = (order.fulfillments || []).map((f) => (f.pickup_details || f.delivery_details || {}).note);
  return ![li.name, li.note, order.ticket_name, order.note, ...notes].some((s) => CATERING.test(s || ""));
}

const itemName = (li) => li.name || li.note || "Custom amount";

// The one side the front hands over (Mitch 2026-12-02/03): a bag of chips
// picked as a side ("Classic Lays", "BBQ Chips"). The deli salads, the soup
// and the special's sides come from the kitchen, on the plate.
const CHIPS = /\b(chips|lays|lay's|cheetos|doritos|fritos|pringles|sun ?chips)\b/i;

// A modifier that is the plate's side, not a topping or a change: by the
// list it's on in Square (lib/catalog.js isSideList: the Lunch Special's
// Side 1-3, the Hot Sandwich Side); for one Square sends without its id, or
// whose id the catalog doesn't know yet, by its name: an option on a side
// list, a bag of chips or "No side".
function isSideMod(m) {
  const name = String(m.name || "").trim();
  if (!name) return false;
  const list = m.catalog_object_id && catalog.modList.get(m.catalog_object_id);
  if (list != null) return isSideList(list);
  return catalog.sideNames.has(name.toLowerCase()) || CHIPS.test(name) || /^no side$/i.test(name);
}

// A Lunch Special side that isn't the one Square had picked already (the
// day's side on Side 1, 2 or 3): that one's name, so the board can flag the
// swap (Mitch 2026-12-18), or null. Only by its id: without one, or on a
// list with nothing picked ("Tossed Salad or Cooked Broccoli"), nothing is
// flagged.
function sideSwap(m) {
  const id = m.catalog_object_id;
  const list = id && catalog.modList.get(id);
  const usual = list != null && catalog.sideDefault && catalog.sideDefault.get(String(list).trim().toLowerCase());
  if (!usual || usual.id === id) return null;
  return String(m.name || "").trim().toLowerCase() === usual.name.trim().toLowerCase() ? null : usual.name;
}

// A plate that is one of two ("Cranberry Chicken or Ham Salad Croissant")
// with the one picked as a Specials Modifier ("Cranberry Ham Salad"): the
// ticket shows the one picked in place of the plate's long name (client
// 2026-11-05). The rule is the website's (copied in specials/words.js), so
// the signs pick out the same ones.
const { isVersion } = require("./specials/words");
const isDaily = (li) => cfg.dailyItems.some((n) => n.trim().toLowerCase() === itemName(li).trim().toLowerCase());
function pickedVersion(li, variation, mods) {
  if (!variation || !isDaily(li)) return null;
  return mods.find((m) => isVersion(m, variation)) || null;
}
const TO_GO_TYPES = /^(PICKUP|DELIVERY|SHIPMENT)$/;

// Online vs. front counter. The Restaurants POS attaches a fulfillment to a
// counter sale and marks it COMPLETED the instant it's paid, so a completed
// fulfillment only means "the front finished it" on an online order. An
// order is online if Square names it so or it carries a scheduled pickup
// time; anything else is treated as a counter sale and waits for Done. When
// in doubt it stays on the board — an extra ticket beats a missed one.
// Square Online orders arrive as "Ordering Profile - Web" (seen 2026-10-12)
// and DoorDash ones as "DoorDash" with a DELIVERY fulfillment that DoorDash
// manages (a courier, a courier pickup time); both count as online. So do
// "DoorDash - Storefront" orders, from DoorDash's own ordering site: mostly
// pickups (seen 2026-11-03), where the customer comes in and no Dasher
// does. A delivery rung on the POS (no courier) stays a counter sale.
const OFFSITE_SOURCE = /online|ordering profile|doordash|uber ?eats|grubhub/i;
function isOnline(order, f) {
  const source = (order.source && order.source.name) || "";
  const d = f && f.delivery_details;
  return OFFSITE_SOURCE.test(source) || !!(f && f.pickup_details && f.pickup_details.pickup_at)
    || !!(f && f.type === "DELIVERY" && d && (d.managed_delivery || d.courier_provider_name));
}

// The categories a line item's item is in: by its catalog id, or by name
// for anything the catalog id doesn't match.
function categoriesOf(li) {
  const hit = li.catalog_object_id && catalog.byVariation.get(li.catalog_object_id);
  if (hit) return hit.cats;
  return catalog.byName.get(itemName(li).trim().toLowerCase()) || [];
}

// Beef or chicken on a burger: the item's first variation in Square is what
// it usually comes with (Beef, or Chicken on the Cordon Bleu), and the other
// one is flagged on the ticket so the cook doesn't grab the usual patty.
// Returns the usual meat when this line isn't it, else null. With no catalog
// to ask, Chicken is the one flagged: beef is the usual on all but one.
const MEAT = /^(beef|chicken)$/i;
function meatSwap(li) {
  const v = (li.variation_name || "").trim();
  if (!MEAT.test(v)) return null;
  const hit = li.catalog_object_id && catalog.byVariation.get(li.catalog_object_id);
  const usual = (hit && hit.firstVariation) || catalog.firstVariation.get(itemName(li).trim().toLowerCase())
    || (/^chicken$/i.test(v) ? "Beef" : null);
  return usual && MEAT.test(usual) && usual.toLowerCase() !== v.toLowerCase() ? usual : null;
}

// On the skip list by name, or in a skipped category.
function isSkipped(li) {
  if (skipSets.items.has(itemName(li).trim().toLowerCase())) return true;
  return categoriesOf(li).some((c) => skipSets.categories.has(c.trim().toLowerCase()));
}

// A time typed in a counter ticket's name ("Mike 1:00", "Sue 11:30am",
// "Bob 1pm"): when a phone order is wanted (client 2026-10-13). It needs a
// colon or am/pm, so "Table 5" or "Mike 2" is never read as one. Without
// am/pm it's the first of the two that isn't more than half an hour before
// the order was rung ("1:00" rung at 12:33 is 1pm). Returns { at, rest }
// (rest: the name without the time) or null.
//
// Square cuts a ticket name at 30 characters, so a time at the end of a long
// name can lose its last digits ("Krystal (frontier heritage) 11:30" came
// through as "... 11", client 2026-10-27, and went on the board at once). A
// name cut there that ends in the start of a time is read as the earliest
// time it could be: "11" or "11:" is 11:00, "11:3" is 11:30. Early is the
// safe side: the ticket shows a little sooner, never too late. Putting the
// time first ("11:30 Krystal") keeps it whole.
const NAME_TIME = /(?:^|\s)(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m?\.?(?=\s|$)|(?:^|\s)(\d{1,2}):([0-5]\d)(?=\s|$)/i;
const SQUARE_NAME_MAX = 30;
const CUT_TIME = /(?:^|\s)(\d{1,2})(?::([0-5]?))?$/;
function timeInName(name, createdAt) {
  let m = NAME_TIME.exec(name);
  if (!m && name.length >= SQUARE_NAME_MAX && (m = CUT_TIME.exec(name))) {
    m = Object.assign([m[0], undefined, undefined, undefined, m[1], m[2] ? `${m[2]}0` : "0"], { index: m.index });
  }
  if (!m) return null;
  const h = Number(m[1] ?? m[4]), min = Number(m[2] ?? m[5] ?? 0), ap = m[3] && m[3].toLowerCase();
  if (h > 23 || (ap && (h < 1 || h > 12))) return null;
  const hours = ap ? [h % 12 + (ap === "p" ? 12 : 0)] : h >= 13 || h === 0 ? [h] : h === 12 ? [12] : [h, h + 12];
  const rung = Date.parse(createdAt);
  for (const hh of hours) {
    const at = new Date(rung);
    at.setHours(hh, min, 0, 0);
    if (at.getTime() >= rung - 30 * 6e4) {
      return { at: at.toISOString(), rest: `${name.slice(0, m.index)} ${name.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim() };
    }
  }
  return null;
}

// Returns { ticket } or { reason } — the reason is what /check shows for an
// order that came back from Square but isn't on the board.
function toTicket(order) {
  const f = (order.fulfillments || [])[0];
  const online = isOnline(order, f);
  if (f && f.state === "CANCELED") return { reason: "canceled" };
  // Picked up in Square because the board told it so (Handed off here) is
  // kept as a ticket, hidden while it's handed off, so Undo on either
  // screen can still bring it back after Square has heard (client
  // 2026-11-10: a wrong Handed off vanished from the kitchen board for good).
  const doneHere = online && f && f.state === "COMPLETED" && !!markedDone[order.id];
  if (online && f && GONE_FULFILLMENT.has(f.state) && !doneHere) {
    return { reason: `front already marked it ${f.state.toLowerCase()}` };
  }

  // A counter sale marked in its ticket name as not for the kitchen
  // (noKitchenMark, "*" unless config.json says otherwise; Mitch 2026-12-10):
  // rung on the POS for something already made or handed over, so it goes
  // on neither screen. Its sale still counts in the day's numbers.
  const mark = String(cfg.noKitchenMark || "").trim();
  if (!online && mark && (order.ticket_name || "").includes(mark)) {
    return { reason: `"${mark}" in the ticket name: not for the kitchen` };
  }

  const lines = order.line_items || [];
  // Condiment packets ("Ketchup packet") are chosen as modifiers in Square
  // but go in the bag, not on the food: on a counter sale they come off the
  // kitchen ticket and onto the front's list (an online order's stay, see
  // below). See the Packets list in square/README.md.
  const isPacket = (m) => /\bpackets?\b/i.test(m.name || "");
  // Items to go on a For Here ticket: "we're eating here, and a plate to
  // take home". The POS sets the dining option per item; the Restaurants
  // POS records dining options as fulfillments, so such an order is
  // expected to carry one per option, each listing its own items
  // (line_item_application ENTRY_LIST, entries[].line_item_uid). A "To Go"
  // modifier on an item is read the same way, in case it arrives as one.
  // Check a real split order on /check (its "raw" link) if they don't show.
  const lineToGo = new Map(); // line item uid -> true (to go) | false (here)
  for (const ff of order.fulfillments || []) {
    if (ff.line_item_application !== "ENTRY_LIST") continue;
    for (const e of ff.entries || []) lineToGo.set(e.line_item_uid, TO_GO_TYPES.test(ff.type));
  }
  const isToGoMod = (m) => /^\s*to[\s-]?go\s*$/i.test(m.name || "");
  // The POS's per-item dining option never reaches the Orders API (checked
  // 2026-11-09: 48 orders, no split fulfillment, nothing per item), so an
  // item to go on a For Here ticket is said in its note: "to go" (or 2go,
  // togo...), alone or with the rest of the note ("No onion, to go"). The words come off the
  // note; the item goes under the TO GO line.
  // "to go", "to-go", "togo", "2go", "2 go", "2-go", "t/go", "to/go".
  const TO_GO_NOTE = /(^|[\s,;.\-–(])(?:to|2|t)[\s\-/]?go(?=$|[\s,;.!)])/i;
  const noteToGo = (li) => TO_GO_NOTE.test(li.note || "");
  const noteWithoutToGo = (note) => note.replace(TO_GO_NOTE, "$1").replace(/^[\s,;.\-–]+|[\s,;.\-–]+$/g, "").replace(/\s*,\s*,\s*/g, ", ").replace(/\(\s*\)/g, "").trim() || null;
  const modText = (m) => (Number(m.quantity) > 1 ? `${m.name} ×${Number(m.quantity)}` : m.name);
  const toItem = (li) => {
    const variation = li.variation_name && li.variation_name !== "Regular" ? li.variation_name : null;
    const all = (li.modifiers || []).filter((m) => !(isPacket(m) && !online) && !isToGoMod(m));
    const picked = pickedVersion(li, variation, all.map((m) => m.name));
    // The plate's sides apart from its toppings and other modifiers (Mitch
    // 2026-12-09), shown last on the item as "Side: ...".
    const sides = all.filter((m) => m.name !== picked && isSideMod(m));
    const mods = all.filter((m) => m.name !== picked && !isSideMod(m));
    return {
      qty: Number(li.quantity) || 1,
      // A custom amount goes by its note, less any "to go" in it.
      name: li.item_type === "CUSTOM_AMOUNT" && li.note ? noteWithoutToGo(li.note) || "Custom amount" : itemName(li),
      variation: picked || variation,
      // Not the usual meat: the usual one's name (the board highlights it).
      insteadOf: meatSwap(li),
      // An online order's packets stay on its items: the kitchen bags it all.
      mods: mods.map(modText),
      sides: sides.map(modText),
      // Per side: the day's side it replaced, or null (the board highlights it).
      sideSwaps: sides.map(sideSwap),
      note: li.name && li.note && li.item_type !== "CUSTOM_AMOUNT" ? noteWithoutToGo(li.note) : null,
      toGo: (li.modifiers || []).some(isToGoMod) || noteToGo(li) || lineToGo.get(li.uid) === true,
    };
  };
  const food = lines.filter((li) => onTicket(li, order));
  const isSkip = isSkipped;
  // items: what the kitchen makes. front: what the counter adds to the bag.
  // An online or DoorDash order is the kitchen's whole (client 2026-10-13:
  // the kitchen needs the full order): every item, drinks and chips too,
  // with its packets, and nothing on the front's list. Its Done is also
  // what tells Square it's ready.
  const items = food.filter((li) => online || !isSkip(li)).map(toItem);
  const front = online ? [] : food.filter(isSkip).map(toItem);
  // A counter sale's packets, totalled across the order: 2 burgers each
  // wanting ketchup is "2 Ketchup packet", one line.
  const packets = new Map();
  for (const li of online ? [] : food) {
    for (const m of li.modifiers || []) {
      if (!isPacket(m)) continue;
      const n = (Number(li.quantity) || 1) * (Number(m.quantity) || 1);
      packets.set(m.name, (packets.get(m.name) || 0) + n);
    }
  }
  for (const [name, qty] of packets) front.push({ qty, name, variation: null, mods: [], note: null });
  // Chips picked as a side, totalled the same way, first on its list (and
  // first in a DoorDash bag check). They stay on the kitchen ticket as well:
  // the kitchen still sees the whole plate.
  const isFrontSide = (li, m) => {
    const name = String(m.name || "").trim();
    return !!name && !/^no side$/i.test(name) && !isPacket(m) && CHIPS.test(name);
  };
  const sidesOf = (lines) => {
    const totals = new Map();
    for (const li of lines) {
      for (const m of li.modifiers || []) {
        if (!isFrontSide(li, m)) continue;
        totals.set(m.name, (totals.get(m.name) || 0) + (Number(li.quantity) || 1) * (Number(m.quantity) || 1));
      }
    }
    return [...totals].map(([name, qty]) => ({ qty, name, variation: null, mods: [], note: null, side: true }));
  };
  if (!online) front.unshift(...sidesOf(food));
  // A DoorDash order's bag check (client 2026-11-10): the drinks, chips,
  // desserts and packets, the things a Dasher leaves without, listed again
  // at the top of its card on /front to tick off before it goes. The kitchen
  // still gets the whole order; this is only the front's reminder.
  const bagCheck = [];
  if (online && /doordash/i.test((order.source && order.source.name) || "")) {
    const desserts = new Set((cfg.dessertItems || []).map((n) => n.trim().toLowerCase()));
    const dessertCat = String(cfg.dessertCategory || "").trim().toLowerCase();
    const isDessert = (li) => desserts.has(itemName(li).trim().toLowerCase())
      || (!!dessertCat && categoriesOf(li).some((c) => c.trim().toLowerCase() === dessertCat));
    for (const li of food) if (isSkip(li) || isDessert(li)) bagCheck.push(toItem(li));
    const ddPackets = new Map();
    for (const li of food) {
      for (const m of li.modifiers || []) {
        if (!isPacket(m)) continue;
        ddPackets.set(m.name, (ddPackets.get(m.name) || 0) + (Number(li.quantity) || 1) * (Number(m.quantity) || 1));
      }
    }
    for (const [name, qty] of ddPackets) bagCheck.push({ qty, name, variation: null, mods: [], note: null });
    bagCheck.unshift(...sidesOf(food));
    for (const it of bagCheck) delete it.toGo;
  }
  if (!lines.length) return { reason: "no items on the order" };
  // A counter sale of only drinks or chips is handed over as it's rung up;
  // it belongs on neither screen.
  if (!items.length) {
    return { reason: "every item is on the skip list (or a gift card or a catering custom amount)" };
  }

  const details = f && (f.pickup_details || f.delivery_details || f.shipment_details);
  const recipient = details && details.recipient;
  // When it's wanted: a pickup's time, or when the delivery courier comes for it.
  let dueAt = (f && f.pickup_details && f.pickup_details.pickup_at)
    || (f && f.delivery_details && (f.delivery_details.courier_pickup_at || f.delivery_details.pickup_at)) || null;
  // A counter sale still OPEN with nothing paid: usually a pay-later phone
  // order (cooked now, kept warm), sometimes a sale that fell through (card
  // declined, payment canceled on the terminal). Shown and cooked either
  // way, tagged NOT PAID; the front removes a dead one with "Canceled".
  const unpaid = !online && order.state === "OPEN" && !(order.tenders || []).length;
  const due = order.net_amount_due_money && order.net_amount_due_money.amount;
  // The ticket name the counter typed. A bare number is a table number (the
  // cafe hands them out to people eating in); TEST marks a practice order.
  // A number and G ("21G", "21 G") is one of a big group, each with their
  // own number (Mitch 2026-11-08): the number is theirs, the G says group,
  // so the kitchen sends the group's food out together and the runner still
  // knows whose plate is whose. A second group at the same time is G2. Not
  // a letter of the group's choosing: "11a" and "1p" are already times.
  const ticketName = (order.ticket_name || "").trim();
  const grouped = !online ? /^(\d{1,3})\s*g(\d{1,2})?$/i.exec(ticketName) : null;
  const table = !online && /^\d{1,3}$/.test(ticketName) ? ticketName : grouped ? grouped[1] : null;
  const group = grouped ? String(Number(grouped[2] || 1)) : null;
  // A counter order with a time in its name is due then, like a pickup.
  const wanted = !online && !table ? timeInName(ticketName, order.created_at) : null;
  const test = /^test\b/i.test(ticketName);
  if (wanted) dueAt = wanted.at;
  // A time changed on the front page (Mitch 2026-12-17) wins, while the
  // order's own time is still the one it was changed from: a time changed
  // in Square since is newer, and goes. Never a delivery (DoorDash sets it).
  const ownDueAt = dueAt;
  const moved = newTime[order.id];
  // (Compared as times: Square may write a time back its own way.)
  const sameTime = (a, b) => (!a && !b) || (!!a && !!b && Math.abs(Date.parse(a) - Date.parse(b)) < 6e4);
  const timeMoved = !!moved && !(online && f && f.type === "DELIVERY") && sameTime(moved.from, ownDueAt);
  if (timeMoved) dueAt = moved.to;
  // DoorDash writes "Courier Name: ..." into the order's note once a Dasher
  // has taken it (seen 2026-10-21). Until then, and for no more than
  // dasherWaitMinutes, the kitchen doesn't see it: food made the minute it
  // comes in can sit for most of an hour waiting for a Dasher.
  // Deliveries only: a DoorDash Storefront pickup is the customer coming in,
  // so no Dasher is ever named, and it goes on like any online pickup (client
  // 2026-11-03: one was held its full 15 minutes while the customer waited).
  const doordash = online && !!f && f.type === "DELIVERY" && /doordash/i.test(`${(order.source && order.source.name) || ""} ${(f && f.delivery_details && f.delivery_details.courier_provider_name) || ""}`);
  const courier = doordash ? ((/Courier Name:\s*([^\r\n]+)/i.exec((details && details.note) || "") || [])[1] || "").trim() || null : null;
  // How far ahead of its due time it goes on: more for a bigger order.
  const leadMins = dueAt ? leadMinutes(items.reduce((n, it) => n + it.qty, 0)) : null;
  // Too slow to wait for a Dasher: something in it, or how much there is.
  const toMake = food.filter((li) => !isSkip(li) && !hasWords(cfg.easyItems, itemName(li))).reduce((n, li) => n + (Number(li.quantity) || 1), 0);
  const slow = items.some(isSlow) || (cfg.bigOrderItems > 0 && toMake >= cfg.bigOrderItems);
  const { boardAt, forDasher } = onBoardAt(order, { dueAt, doordash, courier, leadMins, slow });
  // A DoorDash delivery put on when its Dasher was named (or after
  // dasherWaitMinutes, or sent from the front) is timed from then, like a
  // counter sale, not against the Dasher's time (client 2026-11-09: one came
  // up already "11 min late"). One scheduled for later still goes by its time.
  // A pickup the front sent early (the customer is here before their time,
  // Mitch 2026-11-19) counts up from when it was sent too: they're waiting
  // now, so its pickup time no longer says how late it is.
  const hereEarly = !doordash && !!dueAt && !!sentNow[order.id];
  const countFrom = (doordash && (forDasher || !!sentNow[order.id])) || hereEarly ? boardAt : null;
  // To go or for here. The Restaurants POS records the dining option as the
  // fulfillment: "To Go" is PICKUP, "For Here" is IN_STORE. To Go is the
  // POS default, so a table number wins: someone sitting down with a number
  // is eating here even if nobody changed the dining option.
  // An order split between for here and to go carries an IN_STORE
  // fulfillment as well: it's a For Here ticket with some items to go.
  const anyHere = (order.fulfillments || []).some((x) => x.type === "IN_STORE");
  const toGo = online || (!table && !anyHere && !!(f && TO_GO_TYPES.test(f.type)));
  // On a For Here ticket, the to-go items go last, under their own TO GO
  // line on both screens, so they're made (and bagged) after the plates.
  // On a To Go ticket everything goes, so nothing is singled out.
  for (const list of [items, front]) {
    for (const it of list) if (toGo || !it.toGo) delete it.toGo;
    list.sort((a, b) => !!a.toGo - !!b.toGo);
  }
  // What to call it. Square's own order id means nothing at the counter;
  // the receipt number (the start of the payment's id, as printed on the
  // receipt) does, so an order with no name goes by that once it's paid.
  const tender = (order.tenders || [])[0];
  const receipt = tender && tender.id ? tender.id.slice(0, 4).toUpperCase() : null;

  return { ticket: {
    id: order.id,
    kind: online ? (f && f.type) || "PICKUP" : "COUNTER", // PICKUP, DELIVERY, SHIPMENT, or COUNTER
    name: (recipient && recipient.display_name) || order.ticket_name || null,
    shortId: order.id.slice(-4).toUpperCase(),
    label: table ? `Table ${table}` : (recipient && recipient.display_name) || (wanted ? wanted.rest : ticketName) || `#${receipt || order.id.slice(-4).toUpperCase()}`,
    table,
    group,
    test,
    source: (order.source && order.source.name) || null,
    createdAt: order.created_at,
    dueAt,
    // Changed on the front page: dueAt is the front's, ownDueAt the order's
    // time before the front changed it (also when Square took the change).
    timeMoved,
    ownDueAt: timeMoved && "was" in moved ? moved.was : ownDueAt,
    // When it goes on the kitchen board, which the kitchen time counts
    // from; holdUntil is that time while a DoorDash order waits for a Dasher.
    boardAt,
    leadMinutes: leadMins,
    countFrom,
    hereEarly,
    holdUntil: forDasher && !courier && !sentNow[order.id] && Date.parse(boardAt) > Date.now() ? boardAt : null,
    courier,
    items,
    front,
    bagCheck,
    // Marked ready in Order Manager: the customer has been texted.
    squareReady: !!(online && f && f.state === "PREPARED"),
    // Already picked up in Square (by the board's Handed off).
    squareDone: doneHere,
    unpaid,
    toGo,
    due: unpaid && due ? due / 100 : null,
    note: (details && details.note) || null,
    detail: orderDetail(order),
  } };
}

// When an order goes on the kitchen board: a DoorDash order when its
// Dasher is first seen or dasherWaitMinutes after it came in, whichever is
// first; one due later (a pickup, a time in the name) its leadMinutes
// before it's due (showAheadMinutes, or more for a big order: lib/lead.js);
// anything else as it's rung up. A DoorDash order scheduled for later is
// one due later: it goes on by its time, whatever its Dasher does (client
// 2026-10-28: one placed at 10:20 for a 12:45 Dasher said "wait until
// 10:35"). forDasher: the Dasher rule is what sets the time. One the front
// sent to the kitchen (Send to kitchen now: a Dasher, or a pickup customer,
// here early) goes on when it was sent. slow: it has something that takes
// a while (cfg.slowItems) or it's big (cfg.bigOrderItems), so it doesn't
// wait for its Dasher.
const hasWords = (list, name) => (list || []).some((s) => s.trim() && String(name).toLowerCase().includes(s.trim().toLowerCase()));
const isSlow = (it) => hasWords(cfg.slowItems, it.name);
const courierSeen = new Map(); // order id -> when the board first saw its Dasher
function onBoardAt(order, { dueAt, doordash, courier, leadMins, slow }) {
  const created = Date.parse(order.created_at);
  if (sentNow[order.id]) return { boardAt: new Date(Math.max(created, Date.parse(sentNow[order.id]))).toISOString(), forDasher: false };
  let at = created;
  if (doordash) {
    at = created + (slow ? 0 : cfg.dasherWaitMinutes) * 6e4;
    if (courier && !courierSeen.has(order.id)) courierSeen.set(order.id, Date.now());
    // Once on, it stays on: a Dasher who drops the order can leave it with
    // no courier named until DoorDash finds another (client 2026-11-09), and
    // the food is already being made.
    if (courierSeen.has(order.id)) at = Math.min(at, courierSeen.get(order.id));
  }
  const byDue = dueAt ? Date.parse(dueAt) - (leadMins || cfg.showAheadMinutes) * 6e4 : -Infinity;
  const forDasher = doordash && at >= byDue;
  return { boardAt: new Date(Math.max(created, at, byDue)).toISOString(), forDasher };
}

// Today's work only, on both screens: a stale order from yesterday that
// nobody closed in Square should not greet anyone every morning.
function outOfWindow(t, now, ahead = t.leadMinutes || cfg.showAheadMinutes) {
  const due = Date.parse(t.dueAt || t.createdAt);
  if (due < startOfToday().getTime()) return "due before today";
  if (due > now + ahead * 6e4) return "pickup is more than " + ahead + " min away";
  return null;
}

// Off the kitchen board for good (done, canceled, ready), not just for now.
function goneReason(t) {
  if (bumped[t.id]) return "cleared with Done";
  if (canceled[t.id]) return "not paid; canceled at the front";
  if (t.squareDone && handedOff[t.id]) return "picked up (handed off at the front)";
  // A Ready the board wrote itself follows Done/Undo, so Undo still
  // brings the ticket back after Square has been told.
  if (t.squareReady && !markedReady[t.id]) return "front already marked it prepared";
  return null;
}

// null if the ticket belongs on the kitchen board, else why not.
function hiddenReason(t, now) {
  const gone = goneReason(t);
  if (gone) return gone;
  // Sent from the front: on the board now, whatever its time or Dasher.
  if (sentNow[t.id]) return null;
  if (t.holdUntil && now < Date.parse(t.holdUntil)) return `waiting for a Dasher (on the board by ${new Date(t.holdUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} at the latest)`;
  return outOfWindow(t, now);
}

// When a ticket that's waiting goes on the kitchen board, for the WAIT
// UNTIL row: a DoorDash order waiting for its Dasher, or one due within
// waitRowMinutes but not yet showAheadMinutes. null for anything else.
function waitUntil(t, now) {
  if (goneReason(t) || !hiddenReason(t, now)) return null;
  if (t.holdUntil && now < Date.parse(t.holdUntil)) return t.holdUntil;
  if (outOfWindow(t, now, Math.max(cfg.waitRowMinutes, t.leadMinutes || 0))) return null;
  return t.boardAt;
}

// null if the ticket belongs on /front, else why not. The front sees an
// order as soon as it's in the WAIT UNTIL row.
function frontHiddenReason(t, now) {
  if (handedOff[t.id]) return "handed off at the front";
  if (canceled[t.id]) return "not paid; canceled at the front";
  // One the front moved later today stays in sight, so it can be moved again.
  if (t.timeMoved && Date.parse(t.dueAt) >= startOfToday().getTime()) return null;
  return outOfWindow(t, now, Math.max(cfg.showAheadMinutes, cfg.waitRowMinutes, t.leadMinutes || 0));
}

// Ready for the front: the kitchen pressed Done, or the front already marked
// it ready in Square.
function readyAt(t) {
  if (bumped[t.id]) return bumped[t.id];
  if (t.squareReady && !markedReady[t.id]) return t.createdAt;
  return null;
}

// What Square said about an order, in one line, for /check.
function orderDetail(o) {
  const f = (o.fulfillments || [])[0];
  const parts = [`source: ${(o.source && o.source.name) || "none"}`, `order ${o.state}`];
  if (f) {
    parts.push(`fulfillment ${f.type} ${f.state}`);
    const p = f.pickup_details || {};
    if (p.schedule_type) parts.push(`schedule ${p.schedule_type}`);
    if (p.pickup_at) parts.push(`pickup_at ${p.pickup_at}`);
  } else {
    parts.push("no fulfillment");
  }
  // Paid or not: a counter sale whose payment was canceled on the terminal
  // can come back as an OPEN order with nothing paid on it.
  const tenders = o.tenders || [];
  const due = o.net_amount_due_money && o.net_amount_due_money.amount;
  parts.push(tenders.length ? `paid (${tenders.map((t) => t.type).join(", ")})` : "no payment");
  if (due) parts.push(`still due ${(due / 100).toFixed(2)}`);
  return parts.join(" · ");
}

// Two or more orders rung under one table number: the counter rings people
// sitting together as separate orders, for speed. Each gets tableOf
// { n, of, key } ("1 of 2", in the order they were rung; key is the first
// one's id), so the kitchen sends them out together. Orders count as one
// table when each was rung within SAME_TABLE_MINUTES of the one before: a
// number handed out again later in the day starts a new group. A big
// group's orders ("21G", "22G", "23G") go by their G instead, each keeping
// its own number. An order canceled at the front doesn't count.
const SAME_TABLE_MINUTES = 15;
function markSameTable(list) {
  const byTable = new Map();
  for (const t of list) {
    delete t.tableOf;
    // Items added to an order (lib/addons.js) are that order's, not another table's.
    if (!t.table || canceled[t.id] || t.addOn) continue;
    const key = t.group ? `group ${t.group}` : t.table;
    if (!byTable.has(key)) byTable.set(key, []);
    byTable.get(key).push(t);
  }
  for (const group of byTable.values()) {
    group.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    let run = [];
    const close = () => { if (run.length > 1) run.forEach((t, i) => { t.tableOf = { n: i + 1, of: run.length, key: run[0].id }; }); };
    for (const t of group) {
      const prev = run[run.length - 1];
      if (prev && Date.parse(t.createdAt) - Date.parse(prev.createdAt) > SAME_TABLE_MINUTES * 6e4) { close(); run = []; }
      run.push(t);
    }
    close();
  }
}

// The kitchen board's order, oldest first, with a table's or a group's
// orders together: each one after the first of its table, wherever it was
// rung, so they're made side by side and go out together.
function keepTablesTogether(list) {
  const out = [];
  const placed = new Set();
  for (const t of list) {
    if (placed.has(t.id)) continue;
    out.push(t);
    placed.add(t.id);
    if (!t.tableOf) continue;
    for (const u of list) if (!placed.has(u.id) && u.tableOf && u.tableOf.key === t.tableOf.key) { out.push(u); placed.add(u.id); }
  }
  return out;
}

module.exports = { NOT_FOOD, onTicket, itemName, isOnline, isSkipped, toTicket, markSameTable, keepTablesTogether, hiddenReason, waitUntil, frontHiddenReason, readyAt, orderDetail };
