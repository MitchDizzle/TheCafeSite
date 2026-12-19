// Manage -> Numbers -> Paid invoice (Mitch 2026-12-09): a paid invoice for a
// catering sale, from Square's order (invoice.js beside it). Pick the sale, type
// who it's for and what it was, then Print it or Download PDF to email.
// The money is always Square's: nothing typed here changes what it says
// was paid. Loaded by front.html after its own script (window.Front).
(() => {
  const { esc, postJson, screen, busy, dialog } = Front;
  Front.row({ section: "numbers", order: 40, act: "invoice", title: "Paid invoice", sub: "For a catering sale paid in Square, to print or email" });

  const money = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const when = (iso) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  let current = null; // { sale, details } of the invoice open now

  // ---- 1. Which sale
  async function pick(date, message) {
    busy("Paid invoice", "Reading the sales…");
    const r = await postJson("/api/front-invoice-list", { pin: Front.pin, date });
    if (!r.ok) return Front.result("Paid invoice", r);
    const item = (s) => `<button type="button" class="m-row" data-inv="${esc(s.id)}">
      <span><b>${esc(when(s.at))} · ${money(s.net)}${s.invoiced ? " · invoiced ✓" : ""}</b>
      <small>${s.receipt ? `Receipt #${esc(s.receipt)} · ` : ""}${esc(s.items.length ? s.items.join(", ") : "Custom amount")}</small></span><span class="m-chev" aria-hidden="true">›</span></button>`;
    screen({ title: "Paid invoice", back: true,
      body: `<p class="m-note">An invoice marked paid, for a catering sale already paid in Square (a card over the phone, say). Pick the sale; the amounts, tax and card come from Square.</p>
        ${message ? `<p class="m-error">${esc(message)}</p>` : ""}
        <p class="r-h">Custom amounts and orders over $50, last 60 days</p>
        ${r.big.length ? `<div class="inv-list">${r.big.map(item).join("")}</div>` : `<p class="m-note">None.</p>`}
        <p class="r-h">Another sale</p>
        <label class="m-field">Any day's sales<input type="date" id="inv-day" value="${esc(r.date || "")}" max="${ymd(new Date())}"></label>
        ${r.day ? (r.day.length ? `<div class="inv-list">${r.day.slice().reverse().map(item).join("")}</div>` : `<p class="m-note">No sales saved that day.</p>`) : ""}`,
    });
    for (const b of dialog.querySelectorAll("[data-inv]")) b.addEventListener("click", () => open(b.dataset.inv));
    document.getElementById("inv-day").addEventListener("change", (e) => { if (e.target.value) pick(e.target.value); });
  }

  // ---- 2. Who it's for and what it was
  async function open(id) {
    busy("Paid invoice", "Reading the sale from Square…");
    const r = await postJson("/api/front-invoice", { pin: Front.pin, id });
    if (!r.ok) return pick(undefined, r.message);
    current = { sale: r.sale, details: r.details };
    if (r.saved) return show(r);
    form();
  }

  function form(message) {
    const s = current.sale, d = current.details, b = d.billTo || {};
    const lineRow = (l = {}) => `<div class="inv-line">
      <label class="m-field">What<textarea rows="2" data-l="text" placeholder="Boxed lunches for 25: turkey club, ham & swiss, chips, cookie">${esc(l.text || "")}</textarea></label>
      <label class="m-field">Qty<input type="text" data-l="qty" value="${esc(l.qty || "")}" autocomplete="off"></label>
      <label class="m-field">Amount<input type="text" data-l="amount" inputmode="decimal" value="${l.amount != null ? Number(l.amount).toFixed(2) : ""}" autocomplete="off"></label>
    </div>`;
    screen({ title: "Paid invoice", back: true,
      body: `<div class="inv-sale"><b>${money(s.total)} ${s.paid ? "paid" : "not paid yet"}</b>
          <span>${esc(when(s.at))}${s.card ? ` · ${esc(s.card.brand)} ending ${esc(s.card.last4)}` : s.method ? ` · ${esc(s.method)}` : ""}${s.receipt ? ` · receipt #${esc(s.receipt)}` : ""}</span>
          <span>Subtotal ${money(s.subtotal)}${s.discount ? ` · discount ${money(s.discount)}` : ""} · tax ${money(s.tax)}${s.tip ? ` · tip ${money(s.tip)}` : ""}${s.refunded ? ` · <b>refunded ${money(s.refunded)}</b>` : ""}</span></div>
        ${message ? `<p class="m-error">${esc(message)}</p>` : ""}
        <form id="inv-form" class="inv-form">
          <p class="r-h">Bill to</p>
          <div class="inv-two">
            <label class="m-field">Name<input type="text" id="inv-name" value="${esc(b.name || "")}" autocomplete="off"></label>
            <label class="m-field">Company<input type="text" id="inv-company" placeholder="If any" value="${esc(b.company || "")}" autocomplete="off"></label>
            <label class="m-field">Email<input type="email" id="inv-email" value="${esc(b.email || "")}" autocomplete="off"></label>
            <label class="m-field">Phone<input type="tel" id="inv-phone" value="${esc(b.phone || "")}" autocomplete="off"></label>
          </div>
          <label class="m-field">Address<textarea id="inv-address" rows="2" placeholder="If they want it on">${esc(b.address || "")}</textarea></label>
          <div class="inv-two">
            <label class="m-field">Event date<input type="date" id="inv-event" value="${esc(d.eventDate || "")}"></label>
            <label class="m-field">Their reference or PO<input type="text" id="inv-ref" placeholder="If any" value="${esc(d.reference || "")}" autocomplete="off"></label>
          </div>
          <p class="r-h">What it was for</p>
          <p class="m-note">Square has ${money(s.subtotal)} before tax. Amounts on the lines are optional; if you give them, they should add up to that.</p>
          <div id="inv-lines">${(d.lines.length ? d.lines : [{}]).map(lineRow).join("")}</div>
          <button type="button" class="m-mini inv-add" id="inv-add">+ Add a line</button>
          <label class="m-field">Note on the invoice<textarea id="inv-notes" rows="2" placeholder="Optional: Delivered and set up at 11:30am.">${esc(d.notes || "")}</textarea></label>
        </form>`,
      buttons: [{ label: "Make the invoice", submit: "inv-form", kind: "primary" }] });
    document.getElementById("inv-add").addEventListener("click", () => {
      document.getElementById("inv-lines").insertAdjacentHTML("beforeend", lineRow());
    });
    document.getElementById("inv-form").addEventListener("submit", save);
  }

  function read() {
    const v = (id) => document.getElementById(id).value;
    return {
      billTo: { name: v("inv-name"), company: v("inv-company"), email: v("inv-email"), phone: v("inv-phone"), address: v("inv-address") },
      eventDate: v("inv-event"), reference: v("inv-ref"), notes: v("inv-notes"),
      lines: [...document.querySelectorAll(".inv-line")].map((row) => ({
        text: row.querySelector('[data-l="text"]').value, qty: row.querySelector('[data-l="qty"]').value, amount: row.querySelector('[data-l="amount"]').value })),
    };
  }

  async function save(e) {
    e.preventDefault();
    current.details = read();
    const r = await postJson("/api/front-invoice-save", { pin: Front.pin, id: current.sale.id, details: current.details });
    if (!r.ok) return form(r.message);
    current = { sale: r.sale, details: r.details };
    show(r);
  }

  // ---- 3. The invoice: print it, or a PDF to email
  function show(r) {
    current = { sale: r.sale, details: r.details, number: r.number };
    screen({ title: `Invoice ${r.number}`, back: true,
      body: `${r.check ? `<p class="m-result warn">⚠ The lines add up to ${money(r.check.sum)}, but Square has ${money(r.check.subtotal)} before tax. The invoice's totals are Square's: fix the lines with Edit.</p>` : ""}
        <p class="m-result" id="inv-msg" hidden></p>
        <iframe class="pr-frame inv-frame" id="inv-frame" title="Invoice ${esc(r.number)}"></iframe>
        <p class="m-note">Download PDF and attach it to an email to the customer, or Print it. It's kept on the kitchen PC: Paid invoice lists it as invoiced, to print again.</p>`,
      buttons: [{ label: "Edit", act: "inv-edit" }, { label: "Download PDF", act: "inv-pdf" }, { label: "Print", act: "inv-print", kind: "primary" }] });
    document.getElementById("inv-frame").srcdoc = r.html;
  }

  Front.acts["inv-edit"] = () => form();
  Front.acts["inv-print"] = () => {
    const frame = document.getElementById("inv-frame");
    if (frame && frame.contentWindow) { frame.contentWindow.focus(); frame.contentWindow.print(); }
  };
  Front.acts["inv-pdf"] = async () => {
    const msg = document.getElementById("inv-msg");
    if (!msg || !current) return;
    msg.hidden = false;
    msg.className = "m-result";
    msg.textContent = "Making the PDF…";
    const r = await postJson("/api/front-invoice-pdf", { pin: Front.pin, id: current.sale.id });
    if (!r.ok) { msg.className = "m-result bad"; msg.textContent = r.message; return; }
    const bytes = Uint8Array.from(atob(r.pdfBase64), (c) => c.charCodeAt(0));
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })), download: r.name });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    msg.className = "m-result good";
    msg.textContent = `✓ Downloaded: ${r.name}`;
  };

  Front.tools.invoice = () => pick();
  Front.openInvoice = (id) => open(id); // Reports' catering list
})();
