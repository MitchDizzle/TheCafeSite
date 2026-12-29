// Manage -> Counts: one count for every size of a dish (counts.js, Mitch
// 2026-12-02). Biscuits & Gravy is counted in biscuits (a Full is 2, a Half 1), the soup
// in cups (a Bowl is 2, a Cup of Soup side 1); the board takes off what sells
// and sets each size's count in Square from what's left.
// Loaded by front.html after its own script, which shares its helpers as
// window.Front (see "Manage" there).
(() => {
  const { esc, postJson, screen, busy, result } = Front;

  // ---- What's left, one line each that's counted today, at the top of the
  // page (module.js snapshot); a tap opens Manage -> Counts.
  const countsEl = document.createElement("section");
  countsEl.className = "counts-line";
  countsEl.id = "counts-line";
  countsEl.setAttribute("aria-label", "Counts");
  countsEl.hidden = true;
  let countsHtml = "";
  Front.band({ name: "counts", order: 40, el: countsEl, render(lines) {
    const html = (lines || []).map((l) => `<button type="button" data-counts class="${/more sold than counted/.test(l) ? "over" : ""}">${esc(l)}</button>`).join("");
    countsEl.hidden = !html;
    if (html !== countsHtml) countsEl.innerHTML = countsHtml = html;
  } });
  countsEl.addEventListener("click", (e) => { if (e.target.closest("[data-counts]")) Front.openManage("counts"); });

  Front.tile({ act: "counts", title: "Counts", order: 40, sub: () => "Biscuits & gravy and soup, every size from one count",
    icon: '<path d="M4 7h16M4 12h16M4 17h10"/><path d="M18 15v6M15 18h6"/>' });

  async function openCounts() {
    busy("Counts", "Reading…");
    const r = await postJson("/api/front-counts", { pin: Front.pin });
    if (!r.ok) return result("Counts", r);
    const sizeLine = (p) => p.sizes.map((z) => `<label class="m-share">${esc(z.name)} is <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${z.share}" data-share="${esc(z.name)}" data-was="${z.share}" aria-label="${esc(p.name)}: how many ${esc(p.units)} a ${esc(z.name)} takes"> ${esc(z.share === 1 ? p.unit : p.units)}</label>`).join(" ");
    const now = (p) => {
      if (p.left == null) return `<p class="m-note">Not counted today. Square sells every size until someone counts.</p>`;
      if (p.guess) return `<p class="m-note"><b>About ${Math.max(0, p.left)} left</b>, from this morning's usual start. Nobody has counted yet, so Square sells every size until you save a number.</p>`;
      if (p.left < 0) return `<p class="m-warn">${-p.left} ${esc(-p.left === 1 ? p.unit : p.units)} more sold than counted. Count again.</p>`;
      return `<p class="m-note"><b>${p.left} ${esc(p.left === 1 ? p.unit : p.units)} left</b>: ${p.sizes.map((z) => `${z.left} ${esc(z.name)}`).join(", ")} in Square.</p>`;
    };
    const card = (p) => `<section class="m-card" data-pool="${esc(p.key)}" data-was="${p.left == null || p.guess ? "" : p.left}">
        <h3>${esc(p.name)}</h3>
        ${now(p)}
        <label class="m-count-left">Left now, in ${esc(p.units)} <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" data-left value="${p.left == null || p.left < 0 ? "" : p.left}" placeholder="–" aria-label="${esc(p.name)}: how many ${esc(p.units)} are left"></label>
        <div class="m-shares">${sizeLine(p)}</div>
        ${p.sides.length ? `<p class="m-note">Sides that use it: ${p.sides.map(esc).join(", ")} (1 ${esc(p.unit)} each). They're counted, but Square can't stop a side by itself.</p>` : ""}
        ${p.lastOnes ? `<p class="m-note">At ${p.lastOnes} or fewer, only the smallest size is for sale in Square. A bigger one rung at the till still comes off the count.</p>` : ""}
        ${p.left == null ? "" : `<button type="button" data-stop>Stop counting</button>`}
      </section>`;
    screen({ title: "Counts", back: true,
      body: `<form id="counts-form">
        <p class="m-note">Type what's left in the smallest size and Save: the board takes off what sells (counter and online) and sets every size in Square from it, so a size shows sold out once there isn't enough for it. One order for more than is left can still go through; the front page says so. Counts are for today: tomorrow they're off until counted again.</p>
        ${r.pools.map(card).join("")}
      </form>`,
      buttons: [{ label: "Back to Manage", act: "menu" }, { label: "Save", act: "counts-save", kind: "primary" }] });
    const form = document.getElementById("counts-form");
    form.addEventListener("click", async (e) => {
      if (!e.target.closest("[data-stop]")) return;
      const key = e.target.closest("[data-pool]").dataset.pool;
      busy("Counts", "Saving…");
      result("Counts", await postJson("/api/front-counts-save", { pin: Front.pin, changes: [{ key, left: null }] }));
    });
  }

  // Only what was changed is sent: a count retyped, or a size's share.
  Front.acts["counts-save"] = async () => {
    const form = document.getElementById("counts-form");
    if (!form) return;
    const changes = [];
    for (const card of form.querySelectorAll("[data-pool]")) {
      const box = card.querySelector("[data-left]");
      const typed = box.value.trim();
      const sizes = {};
      let shares = false;
      for (const s of card.querySelectorAll("[data-share]")) {
        sizes[s.dataset.share] = s.value.trim();
        if (s.value.trim() !== s.dataset.was) shares = true;
      }
      if (typed === "" && !shares) continue;
      if (typed === card.dataset.was && !shares) continue;
      if (typed === "") return result("Counts", { ok: false, message: "Type how many are left too, to change a size." });
      changes.push({ key: card.dataset.pool, left: Number(typed), sizes });
    }
    if (!changes.length) return result("Counts", { ok: true, message: "Nothing changed." });
    busy("Counts", "Saving…");
    result("Counts", await postJson("/api/front-counts-save", { pin: Front.pin, changes }));
  };

  Front.tools.counts = openCounts;
})();
