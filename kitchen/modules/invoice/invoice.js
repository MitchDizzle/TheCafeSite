// Manage -> Numbers -> Paid invoice (Mitch 2026-12-09): a catering order paid
// over the phone with a card, often rung in Square as a custom amount, needs
// a proper paid invoice for the customer: who it's for, what it was, and
// what was paid, by which card, when. Square's own receipt has the money
// but only "Custom amount" for what it was, and no customer.
//
// The money always comes from Square's order (subtotal, discounts, tax,
// tip, total, the card), never typed: the invoice can't say anything Square
// doesn't. What's typed is the customer and the description lines, kept
// in data\invoices.json on the kitchen PC (with the order's id) so an
// invoice can be printed again. Customer details stay on the PC and its
// local backup, never GitHub or the website.
const fs = require("fs");
const path = require("path");
const { DIR, DATA, MOCK } = require("../../lib/config");
const { localDate } = require("../../lib/util");
const stats = require("../../lib/stats");

const FILE = path.join(DATA, MOCK ? "invoices-mock.json" : "invoices.json");

// orders: Square order id -> { billTo, lines, notes, eventDate, reference, savedAt }
let store = { orders: {} };
try {
  store = { orders: {}, ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
} catch {}
function save() {
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(store, null, 1));
  fs.renameSync(FILE + ".tmp", FILE);
}

const round2 = (n) => Math.round(n * 100) / 100;
const cents = (m) => (m && m.amount != null ? m.amount / 100 : 0);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------- which sale

// The sales to choose from, from the daily history: the custom amounts
// (catering keyed in) and orders over BIG dollars of the last 60 days,
// newest first, and with a date every sale that day. A day the board never
// ran isn't there.
const BIG = 50;
const isCatering = (r) => stats.isCustom(r) || (r.net != null ? r.net : r.sales || 0) > BIG;
function choices(date) {
  const days = stats.historyDays();
  const brief = (d, r) => ({ id: r.id, date: d, at: r.at, receipt: r.receipt || null, net: r.net != null ? r.net : r.sales, paid: r.sales,
    items: (r.items || []).map((i) => `${i.qty > 1 ? `${i.qty} ` : ""}${i.name}`), custom: stats.isCustom(r), invoiced: !!store.orders[r.id] });
  const since = (() => { const d = new Date(); d.setDate(d.getDate() - 60); return localDate(d); })();
  const big = Object.keys(days).filter((d) => d >= since).sort().reverse()
    .flatMap((d) => days[d].orders.filter((r) => r.id && isCatering(r)).map((r) => brief(d, r)).reverse());
  const day = DAY.test(date || "") && days[date] ? days[date].orders.filter((r) => r.id).map((r) => brief(date, r)) : null;
  return { big, day, date: DAY.test(date || "") ? date : null };
}

// ---------------------------------------------------------------- the sale from Square

// The order as the invoice needs it: its lines, the money and the payment.
async function sale(id) {
  if (MOCK) return mockSale(id);
  const { square, resolveLocations } = require("../../lib/square");
  const [location_id] = await resolveLocations();
  const { orders = [] } = await square("POST", "/orders/batch-retrieve", { location_id, order_ids: [id] });
  const o = orders[0];
  if (!o) throw plain("Square couldn't find that sale.");
  const tender = (o.tenders || [])[0] || null;
  // The payment itself, for Square's receipt number and the card. The
  // order's tender has the card too, if the payment can't be read.
  let payment = null;
  if (tender && tender.id) {
    try { payment = (await square("GET", `/payments/${encodeURIComponent(tender.id)}`)).payment || null; } catch (err) { console.error(`Invoice: payment ${err.message}`); }
  }
  return fromSquare(o, tender, payment);
}

function fromSquare(o, tender, payment) {
  const card = (payment && payment.card_details && payment.card_details.card) || (tender && tender.card_details && tender.card_details.card) || null;
  const lines = (o.line_items || []).filter((li) => li.item_type !== "GIFT_CARD").map((li) => {
    const custom = li.item_type === "CUSTOM_AMOUNT";
    const qty = Number(li.quantity) || 1;
    const name = custom ? (li.name && !/^custom amount$/i.test(li.name) ? li.name : li.note || "") : [li.name, li.variation_name && li.variation_name !== "Regular" ? li.variation_name : ""].filter(Boolean).join(", ");
    const mods = (li.modifiers || []).map((m) => m.name).filter(Boolean);
    return { name: name + (mods.length ? ` (${mods.join(", ")})` : ""), custom, qty, price: cents(li.base_price_money), amount: cents(li.gross_sales_money) };
  });
  const refunded = (o.refunds || []).reduce((a, r) => a + cents(r.amount_money), 0);
  return {
    id: o.id,
    at: (payment && payment.created_at) || (tender && tender.created_at) || o.created_at,
    lines,
    subtotal: round2(lines.reduce((a, l) => a + l.amount, 0)),
    discount: cents(o.total_discount_money),
    tax: cents(o.total_tax_money),
    tip: cents(o.total_tip_money),
    service: cents(o.total_service_charge_money),
    total: cents(o.total_money),
    paid: !!(o.tenders || []).length && o.state !== "OPEN",
    refunded: round2(refunded),
    method: !tender ? null : tender.type === "CARD" ? "Card" : tender.type === "CASH" ? "Cash" : "Other",
    card: card ? { brand: brandName(card.card_brand), last4: card.last_4 || "" } : null,
    keyed: !!(payment && payment.card_details && payment.card_details.entry_method === "KEYED"),
    receipt: (payment && payment.receipt_number) || (tender && tender.id ? tender.id.slice(0, 4).toUpperCase() : null),
    receiptUrl: (payment && payment.receipt_url) || null,
  };
}

const BRANDS = { VISA: "Visa", MASTERCARD: "Mastercard", AMERICAN_EXPRESS: "American Express", DISCOVER: "Discover", DISCOVER_DINERS: "Diners Club", JCB: "JCB", CHINA_UNIONPAY: "UnionPay", SQUARE_GIFT_CARD: "Square gift card" };
const brandName = (b) => BRANDS[b] || (b ? b[0] + b.slice(1).toLowerCase().replace(/_/g, " ") : "Card");

// Test mode: the custom amount a catering order is often rung as.
function mockSale(id) {
  const order = {
    id, created_at: new Date().toISOString(), state: "COMPLETED",
    line_items: [{ item_type: "CUSTOM_AMOUNT", quantity: "1", base_price_money: { amount: 36225 }, gross_sales_money: { amount: 36225 } }],
    total_tax_money: { amount: 3369 }, total_tip_money: { amount: 0 }, total_money: { amount: 39594 },
    tenders: [{ id: "MOCKCATR", type: "CARD", created_at: new Date().toISOString(), card_details: { card: { card_brand: "VISA", last_4: "4242" } } }],
  };
  return fromSquare(order, order.tenders[0], { receipt_number: "MOCK", card_details: { entry_method: "KEYED", card: { card_brand: "VISA", last_4: "4242" } } });
}

// ---------------------------------------------------------------- what's typed

const text = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, n);
const money = (v) => {
  const s = String(v == null ? "" : v).replace(/[$,\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n < 100000 ? round2(n) : NaN;
};

// The form's fields, checked: { ok, details } or { ok: false, message }.
function clean(input = {}) {
  const b = input.billTo || {};
  const lines = (Array.isArray(input.lines) ? input.lines : []).slice(0, 30)
    .map((l) => ({ text: text(l.text, 300), qty: text(l.qty, 12), amount: money(l.amount) }))
    .filter((l) => l.text || l.amount != null);
  if (lines.some((l) => Number.isNaN(l.amount))) return { ok: false, message: "An amount isn't a number." };
  const details = {
    billTo: { name: text(b.name, 120), company: text(b.company, 120), address: text(b.address, 400), email: text(b.email, 160), phone: text(b.phone, 40) },
    eventDate: DAY.test(input.eventDate || "") ? input.eventDate : "",
    reference: text(input.reference, 80),
    lines,
    notes: text(input.notes, 1000),
  };
  if (!details.billTo.name && !details.billTo.company) return { ok: false, message: "Who's it for? Add a name or a company." };
  if (!lines.length) return { ok: false, message: "Add a line saying what it was for." };
  return { ok: true, details };
}

function saved(id) { return store.orders[id] || null; }

function saveDetails(id, details) {
  store.orders[id] = { ...details, savedAt: new Date().toISOString() };
  save();
  return store.orders[id];
}

// The description lines to start from: Square's own lines, a custom amount
// as "Catering" (what's typed in its note, if anything).
function startingLines(s) {
  return s.lines.map((l) => ({ text: l.custom ? (l.name ? `Catering: ${l.name}` : "Catering") : l.name, qty: l.custom ? "" : String(l.qty), amount: l.amount }));
}

// The lines' amounts against Square's subtotal: a warning for the form,
// never on the invoice. Null when they agree or none has an amount.
function linesCheck(details, s) {
  const priced = details.lines.filter((l) => l.amount != null);
  if (!priced.length) return null;
  const sum = round2(priced.reduce((a, l) => a + l.amount, 0));
  return Math.abs(sum - s.subtotal) < 0.005 ? null : { sum, subtotal: s.subtotal };
}

// ---------------------------------------------------------------- the page

function site() {
  try { return JSON.parse(fs.readFileSync(path.join(DIR, "..", "src", "_data", "site.json"), "utf8")); } catch { return {}; }
}
// The catering name, as the catering tri-fold has it (src/_data/catering.json
// brand: empty is The Café Catering alone).
function brand() {
  let extra = "";
  try { extra = JSON.parse(fs.readFileSync(path.join(DIR, "..", "src", "_data", "catering.json"), "utf8")).brand || ""; } catch {}
  return `The Café Catering${extra ? ` & ${extra}` : ""}`;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const usd = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const longDay = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const dayOf = (date) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const lines2br = (s) => esc(s).replace(/\n/g, "<br>");

// The invoice's number: the day it was paid and Square's receipt number,
// so it's the same every time it's printed and leads back to the sale.
const numberOf = (s) => `${localDate(new Date(s.at)).replace(/-/g, "")}-${(s.receipt || s.id.slice(0, 4)).toUpperCase()}`;

function renderInvoice(s, d) {
  const cafe = site();
  const a = cafe.address || {};
  const anyQty = d.lines.some((l) => l.qty);
  const anyAmount = d.lines.some((l) => l.amount != null);
  const row = (label, value, cls = "") => `<tr class="${cls}"><td>${label}</td><td>${value}</td></tr>`;
  const paidWords = !s.paid ? "Not paid yet"
    : `Paid in full${s.method === "Card" && s.card ? ` by ${esc(s.card.brand)} ending ${esc(s.card.last4)}` : s.method ? ` by ${s.method.toLowerCase()}` : ""} on ${esc(longDay(s.at))}`;
  const b = d.billTo;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(`Invoice ${numberOf(s)} · ${brand()}`)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&family=Playfair+Display:wght@700&display=swap">
<style>
@page { size: letter; margin: 0; }
* { box-sizing: border-box; }
html { background: #E8E3DA; }
body { margin: 0; font: 11pt/1.45 Lato, "Segoe UI", Arial, sans-serif; color: #22323A; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { width: 8.5in; min-height: 11in; margin: 0.3in auto; padding: 0.7in 0.75in; background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.15); display: flex; flex-direction: column; }
@media screen { .sheet { zoom: var(--z, 1); } }
@media print { html { background: none; } .sheet { margin: 0; box-shadow: none; } }
.hd { display: flex; justify-content: space-between; align-items: flex-start; gap: 1in; padding-bottom: 0.18in; border-bottom: 3px solid #1F4552; }
.hd h1 { margin: 0; font: 700 26pt/1.1 "Playfair Display", Georgia, serif; color: #1F4552; }
.hd .from { margin-top: 0.06in; font-size: 9.5pt; color: #5B6B72; }
.hd .kind { text-align: right; }
.hd .kind b { display: block; font: 700 20pt/1.1 "Playfair Display", Georgia, serif; letter-spacing: .04em; color: #22323A; }
.hd .kind span { display: block; font-size: 9.5pt; color: #5B6B72; margin-top: 0.04in; }
.hd .kind .paid { display: inline-block; margin-top: 0.08in; padding: 0.03in 0.14in; border: 2px solid #2C5E70; border-radius: 0.06in; color: #2C5E70; font-weight: 900; letter-spacing: .12em; font-size: 10pt; }
.hd .kind .paid.not { border-color: #A02F26; color: #A02F26; }
.meta { display: flex; justify-content: space-between; gap: 0.5in; margin: 0.28in 0 0.24in; }
.meta h2 { margin: 0 0 0.04in; font-size: 8.5pt; letter-spacing: .1em; text-transform: uppercase; color: #5B6B72; }
.meta table td { padding: 0 0 0.02in; }
.meta table td:first-child { color: #5B6B72; padding-right: 0.18in; }
table.lines { width: 100%; border-collapse: collapse; }
.lines th { padding: 0.05in 0.08in; border-bottom: 2px solid #1F4552; font-size: 8.5pt; letter-spacing: .08em; text-transform: uppercase; color: #5B6B72; text-align: left; }
.lines td { padding: 0.08in; border-bottom: 1px solid #E3DDD3; vertical-align: top; }
.lines .n { text-align: right; white-space: nowrap; width: 1%; }
.sum { margin: 0.16in 0 0 auto; border-collapse: collapse; min-width: 3.2in; }
.sum td { padding: 0.04in 0.08in; }
.sum td:last-child { text-align: right; white-space: nowrap; }
.sum .total td { border-top: 2px solid #1F4552; font-weight: 900; font-size: 12.5pt; padding-top: 0.08in; }
.sum .due td { color: #5B6B72; }
.how { margin-top: 0.3in; padding: 0.12in 0.16in; background: #F4F1EC; border-radius: 0.06in; }
.notes { margin-top: 0.2in; }
.foot { margin-top: auto; padding-top: 0.2in; border-top: 1px solid #E3DDD3; font-size: 9pt; color: #5B6B72; text-align: center; }
</style></head><body><div class="sheet">
<header class="hd">
  <div><h1>${esc(brand())}</h1>
    <div class="from">${esc(cafe.name || "The Café")} · ${esc([a.street, [a.locality, a.region].filter(Boolean).join(", ") + (a.postalCode ? ` ${a.postalCode}` : "")].filter(Boolean).join(", "))}<br>${esc(cafe.phone || "")}${cafe.email ? ` · ${esc(cafe.email)}` : ""}${cafe.url ? ` · ${esc(cafe.url.replace(/^https?:\/\//, ""))}` : ""}</div></div>
  <div class="kind"><b>INVOICE</b><span>No. ${esc(numberOf(s))}</span><span class="paid${s.paid ? "" : " not"}">${s.paid ? "PAID" : "NOT PAID"}</span></div>
</header>
<div class="meta">
  <div><h2>Bill to</h2>
    ${[b.company && `<b>${esc(b.company)}</b>`, b.name && (b.company ? esc(b.name) : `<b>${esc(b.name)}</b>`), b.address && lines2br(b.address), b.email && esc(b.email), b.phone && esc(b.phone)].filter(Boolean).join("<br>")}</div>
  <div><table>
    ${row("Invoice date", esc(longDay(new Date().toISOString())))}
    ${s.paid ? row("Paid", esc(longDay(s.at))) : ""}
    ${d.eventDate ? row("Event", esc(dayOf(d.eventDate))) : ""}
    ${d.reference ? row("Reference", esc(d.reference)) : ""}
    ${s.receipt ? row("Square receipt", `#${esc(s.receipt)}`) : ""}
  </table></div>
</div>
<table class="lines"><thead><tr><th>Description</th>${anyQty ? '<th class="n">Qty</th>' : ""}${anyAmount ? '<th class="n">Amount</th>' : ""}</tr></thead>
<tbody>${d.lines.map((l) => `<tr><td>${lines2br(l.text)}</td>${anyQty ? `<td class="n">${esc(l.qty)}</td>` : ""}${anyAmount ? `<td class="n">${l.amount != null ? usd(l.amount) : ""}</td>` : ""}</tr>`).join("")}</tbody></table>
<table class="sum">
  ${row("Subtotal", usd(s.subtotal))}
  ${s.discount ? row("Discount", `−${usd(s.discount)}`) : ""}
  ${s.service ? row("Service charge", usd(s.service)) : ""}
  ${row("Sales tax", usd(s.tax))}
  ${s.tip ? row("Tip", usd(s.tip)) : ""}
  ${row("Total", usd(s.total), "total")}
  ${s.paid ? row("Paid", `−${usd(s.total)}`, "due") : ""}
  ${s.refunded ? row("Refunded", usd(s.refunded), "due") : ""}
  ${row("Balance due", usd(s.paid ? 0 : s.total), "total")}
</table>
<div class="how"><b>${paidWords}.</b>${s.paid && s.keyed ? " Taken over the phone." : ""}</div>
${d.notes ? `<div class="notes">${lines2br(d.notes)}</div>` : ""}
<p class="foot">Thank you for choosing ${esc(brand())}.</p>
</div><script>
// On a narrow screen (the front page's preview, a phone) the page shrinks
// to fit; printed, it's always letter size.
function fit() { document.documentElement.style.setProperty("--z", Math.min(1, (innerWidth - 12) / 864)); }
fit(); addEventListener("resize", fit);
</script></body></html>`;
}

class Plain extends Error {}
function plain(message) { const e = new Plain(message); e.plain = true; return e; }

module.exports = { choices, sale, saved, saveDetails, clean, startingLines, linesCheck, renderInvoice, numberOf, fromSquare };
