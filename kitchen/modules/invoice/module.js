// Manage -> Numbers -> Paid invoice as a board module (lib/modules.js): a
// paid invoice for a catering sale, from Square's order (invoice.js), and
// its row and screen in Manage (front.js, front.css).
const invoice = require("./invoice");
const { recordHistoryNow } = require("../../lib/stats");

// Behind the PIN: the sales to pick from, one sale from Square with what's
// been typed for it, saving that and the page, and the page as a PDF made
// by this PC's Chrome.
async function handle(body, url) {
  try {
    if (url.pathname === "/api/front-invoice-list") {
      recordHistoryNow();
      return { ok: true, ...invoice.choices(body.date) };
    }
    const id = typeof body.id === "string" && /^[\w-]{1,64}$/.test(body.id) ? body.id : null;
    if (!id) return { ok: false, message: "Pick a sale." };
    const sale = await invoice.sale(id);
    const saved = invoice.saved(id);
    const page = (d) => ({ html: invoice.renderInvoice(sale, d), number: invoice.numberOf(sale), check: invoice.linesCheck(d, sale) });
    if (url.pathname === "/api/front-invoice") {
      const details = saved || { billTo: {}, eventDate: "", reference: "", lines: invoice.startingLines(sale), notes: "" };
      return { ok: true, sale, details, saved: !!saved, ...(saved ? page(saved) : {}) };
    }
    if (url.pathname === "/api/front-invoice-save") {
      const c = invoice.clean(body.details);
      if (!c.ok) return c;
      return { ok: true, sale, details: invoice.saveDetails(id, c.details), saved: true, ...page(c.details) };
    }
    // /api/front-invoice-pdf
    if (!saved) return { ok: false, message: "Save it first." };
    const pdf = await require("../../lib/report-mail").makePdf(invoice.renderInvoice(sale, saved));
    if (!pdf) return { ok: false, message: "No PDF: Chrome wasn't found on the kitchen PC. Use Print, then Save as PDF." };
    return { ok: true, name: `Invoice ${invoice.numberOf(sale)}.pdf`, pdfBase64: pdf.toString("base64") };
  } catch (err) {
    console.error(`Invoice: ${err.message}`);
    return { ok: false, message: err.plain ? err.message : `Couldn't read the sale from Square: ${err.message}` };
  }
}

module.exports = {
  name: "invoice",
  routes: ["/api/front-invoice-list", "/api/front-invoice", "/api/front-invoice-save", "/api/front-invoice-pdf"].map((path) => ({ path, handle })),
  // The catering customers' names and addresses: copied every night, never to GitHub.
  backupFiles: ["invoices.json"],
  offsiteFiles: [],
};
