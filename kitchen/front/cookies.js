// Manage -> Cookies: the day's cookie tally (lib/cookies.js, Mitch
// 2026-12-16). Type how many of each kind were baked off; sold comes from
// Square; left over is what's left, and what happened to it is picked here.
// Under it, the last four weeks by kind and by weekday.
// Loaded by front.html after its own script, which shares its helpers as
// window.Front (see "Manage" there).
(() => {
  const { esc, postJson, screen, busy, result } = Front;
  let shown = null; // the day on screen

  const pct = (n) => (n == null ? "–" : `${n}%`);
  const money = (n) => `$${n.toFixed(2)}`;

  async function openCookies(date, said) {
    busy("Cookies", "Reading…");
    const r = await postJson("/api/front-cookies", { pin: Front.pin, date });
    if (!r.ok) return result("Cookies", r);
    shown = r.day.date;
    const day = r.day;
    const wentOptions = (now) => `<option value="">–</option>${Object.entries(r.went).map(([v, label]) =>
      `<option value="${v}"${now === v ? " selected" : ""}>${esc(label)}</option>`).join("")}`;
    const leftText = (k) => {
      if (k.left == null) return "–";
      if (k.left < 0) return `<span class="ck-over">${-k.left} more sold than baked</span>`;
      return String(k.left);
    };
    const rows = day.kinds.map((k) => `<tr data-kind="${esc(k.kind)}">
        <td>${esc(k.kind)}${k.carried ? `<small>+${k.carried} kept from the day before</small>` : ""}</td>
        <td><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" data-baked value="${k.baked == null ? "" : k.baked}" placeholder="–" aria-label="${esc(k.kind)}: how many baked"></td>
        <td>${k.sold}</td>
        <td>${leftText(k)}</td>
        <td><select data-went aria-label="${esc(k.kind)}: what happened to what was left">${wentOptions(k.went)}</select></td>
      </tr>`).join("");
    const pick = `<label class="ck-day">Day <select id="ck-date">${r.choices.map((c) =>
      `<option value="${c.date}"${c.date === day.date ? " selected" : ""}>${esc(c.words)}${c.counted ? " ✓" : ""}</option>`).join("")}</select></label>`;
    screen({ title: "Cookies", back: true,
      body: `${said ? `<p class="m-result good">✓ ${esc(said)}</p>` : ""}
        ${r.found ? "" : `<p class="m-warn">There's no ${esc(r.item)} in Square, so there are no kinds to count. Sales of it still show once it's there.</p>`}
        ${pick}
        <p class="m-note">Type how many of each were baked off and Save. Sold is from Square (a bag of 2 is 2), so it keeps going up through the day. At the end of the day, pick what happened to what was left. Kept for tomorrow is added to the next day's count.</p>
        <div class="r-table-wrap"><table class="r-table ck-table" id="ck-form">
          <thead><tr><th>Kind</th><th>Baked</th><th>Sold</th><th>Left</th><th>Left over went</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="5">No kinds yet.</td></tr>`}</tbody>
        </table></div>
        ${historyHtml(r.history)}`,
      buttons: [{ label: "Back to Manage", act: "menu" }, { label: "Save", act: "cookies-save", kind: "primary" }] });
    document.getElementById("ck-date").addEventListener("change", (e) => openCookies(e.target.value));
  }

  function historyHtml(h) {
    if (!h.days.length) return `<h3 class="ck-h">The last four weeks</h3><p class="m-note">Nothing counted before today yet.</p>`;
    const totals = (title, list) => `<table class="r-table">
        <thead><tr><th>${title}</th><th>Days</th><th>Baked</th><th>Sold</th><th>Kept</th><th>Tossed</th><th>Given</th><th>Not marked</th><th>Wasted</th></tr></thead>
        <tbody>${list.map((t) => `<tr><td>${esc(t.name)}</td><td>${t.days}</td><td>${t.baked}</td><td>${t.sold}</td><td>${t.kept}</td><td>${t.tossed}</td><td>${t.given}</td><td>${t.unmarked}</td><td>${pct(t.wasted)}</td></tr>`).join("")}</tbody>
      </table>`;
    const went = { kept: "kept", tossed: "tossed", given: "given away" };
    const dayRows = h.days.map((d) => `<tr><td>${esc(d.words)}</td><td class="ck-left">${d.kinds.filter((k) => k.baked != null).map((k) =>
      `${esc(k.kind)}: ${k.carried ? `${k.carried} kept + ` : ""}${k.baked} baked, ${k.sold} sold, ${Math.max(0, k.left)} left${k.left > 0 ? (k.went ? ` (${went[k.went]})` : " (not marked)") : ""}`).join("<br>")}</td></tr>`).join("");
    return `<h3 class="ck-h">The last four weeks</h3>
      <p class="m-note">Wasted is tossed out of baked.${h.tossedCost != null ? ` Tossed cost about <b>${money(h.tossedCost)}</b> to make.` : ""}</p>
      <div class="r-table-wrap">${totals("Kind", h.kinds)}</div>
      <div class="r-table-wrap">${totals("Weekday", h.weekdays)}</div>
      <details class="ck-days"><summary>Each day</summary><div class="r-table-wrap"><table class="r-table"><tbody>${dayRows}</tbody></table></div></details>`;
  }

  Front.acts["cookies-save"] = async () => {
    const form = document.getElementById("ck-form");
    if (!form || !shown) return;
    const baked = {};
    const went = {};
    for (const row of form.querySelectorAll("[data-kind]")) {
      baked[row.dataset.kind] = row.querySelector("[data-baked]").value.trim();
      went[row.dataset.kind] = row.querySelector("[data-went]").value;
    }
    const date = shown;
    busy("Cookies", "Saving…");
    const r = await postJson("/api/front-cookies-save", { pin: Front.pin, date, baked, went });
    if (!r.ok) return result("Cookies", r);
    openCookies(date, r.message);
  };

  Front.tools.cookies = () => openCookies();
})();
