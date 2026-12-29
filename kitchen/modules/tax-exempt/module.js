// Manage -> Tax exempt as a board module (lib/modules.js): the tax-free
// counter sales and their exemption numbers (tax-exempt.js), its Manage
// tile and the front page's "add the exemption number" line (front.js,
// loaded after the core's front/*.js: it shares reports.js's date ranges).
const taxExempt = require("./tax-exempt");
const { recordHistoryNow, historyDays } = require("../../lib/stats");

const DAY = /^\d{4}-\d{2}-\d{2}$/;

module.exports = {
  name: "tax-exempt",
  // Behind the PIN and open to the front page on the wifi: the tax-free
  // counter sales for a range with their numbers, a number saved against
  // one, one marked not an exemption, a sale added or taken out by hand.
  // Today is saved first, so a sale just rung is there.
  routes: [
    { path: "/api/front-tax-exempt", handle(body) {
      if (!DAY.test(body.from || "") || !DAY.test(body.to || "") || body.from > body.to) {
        return { ok: false, message: "Pick a start date on or before the end date." };
      }
      recordHistoryNow();
      return { ok: true, ...taxExempt.taxExemptReport(body.from, body.to, historyDays()) };
    } },
    { path: "/api/front-tax-exempt-save", handle: (body) => taxExempt.setNumber(String(body.id || ""), { number: body.number, name: body.name }) },
    { path: "/api/front-tax-exempt-not", handle: (body) => taxExempt.setNotExempt(String(body.id || ""), !!body.on) },
    { path: "/api/front-tax-exempt-add", handle: (body) => taxExempt.addSale(body) },
    { path: "/api/front-tax-exempt-remove", handle: (body) => taxExempt.removeAdded(String(body.id || "")) },
  ],
  // Today's tax-free sales still without a number: times and amounts only,
  // for the front page's reminder line and the tile's count.
  snapshot: () => taxExempt.toDoToday(historyDays()),
  // The numbers are customers' own: the nightly backup copies them (this PC,
  // backupDir), the GitHub backup never does.
  backupFiles: ["tax-exempt.json"],
  offsiteFiles: [],
};
