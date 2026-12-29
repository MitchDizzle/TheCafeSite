// Manage -> Cash tips: the tip jar's count for a day (Mitch 2026-11-30),
// so the reports have the cash tips beside Square's card tips. Saved by
// the time the day's report goes (Close the day, or 3pm), it's in it; later, in any report made
// after. Empty and saved takes the day off again (lib/cash-tips.js).
(() => {
  const { esc, postJson, screen } = Front;

  const money = (n) => `$${(n || 0).toFixed(2)}`;
  const dayName = (date) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

  async function open(date, message, good) {
    const r = await postJson("/api/front-cash-tips", { pin: Front.pin, date });
    if (!r.ok) return Front.result("Cash tips", r);
    screen({ title: "Cash tips", back: true,
      body: `<p class="m-note">The tip jar's count for the day. Saved before that day's report is emailed, it's in it; later, in the next reports.</p>
        <form id="ct-form" class="tx-add">
          <label class="m-field">Day<input type="date" id="ct-date" value="${r.date}" max="${r.today}" required></label>
          <label class="m-field">Cash tips<input type="text" id="ct-amount" inputmode="decimal" placeholder="23.50" autocomplete="off" value="${r.amount != null ? r.amount.toFixed(2) : ""}"></label>
        </form>
        <p class="${good ? "m-result good" : "m-error"}" ${message ? "" : "hidden"} role="status">${esc(message || "")}</p>
        ${r.recent.length ? `<p class="r-h">Saved</p>
        <div class="r-table-wrap"><table class="r-table"><thead><tr><th>Day</th><th>Cash tips</th></tr></thead>
        <tbody>${r.recent.map((d) => `<tr><td><button type="button" class="m-mini" data-ct-day="${d.date}">${esc(dayName(d.date))}</button></td><td>${money(d.amount)}</td></tr>`).join("")}</tbody></table></div>` : ""}`,
      buttons: [{ label: "Save", submit: "ct-form", kind: "primary" }] });
    const amount = document.getElementById("ct-amount");
    if (r.amount == null) amount.focus();
    document.getElementById("ct-date").addEventListener("change", (e) => { if (e.target.value) open(e.target.value); });
    for (const b of document.querySelectorAll("[data-ct-day]")) b.addEventListener("click", () => open(b.dataset.ctDay));
    document.getElementById("ct-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const day = document.getElementById("ct-date").value;
      const s = await postJson("/api/front-cash-tips-save", { pin: Front.pin, date: day, amount: amount.value });
      if (!s.ok) return open(day, s.message);
      open(day, s.amount == null ? `${dayName(day)}: taken off (not entered).` : `Saved: ${money(s.amount)} for ${dayName(day)}.`, true);
    });
  }

  Front.tools["cash-tips"] = () => open();
})();
