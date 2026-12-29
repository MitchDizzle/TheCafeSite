// Counts on the kitchen board (Mitch 2026-12-28): the kitchen knows how many
// biscuits are left before the front does. A button in the bar for each count
// marked for the kitchen (counts.js), "Biscuits: 6"; click it, type what's
// left on the number pad (or − and +) and Enter or Save. From there it's the
// same count as Manage -> Counts.
// Loaded by board.html after its own script, which shares its helpers as
// window.Board.
(() => {
  const { esc, ask, showDialog, message, closeAll } = Board;
  const wrap = document.createElement("span");
  let pools = [];
  let html = "";
  let open = null; // { key, typed, fresh }: the box that's up

  const short = (p) => p.units.charAt(0).toUpperCase() + p.units.slice(1);
  Board.button({ name: "counts", el: wrap, render(list) {
    pools = list || [];
    const now = pools.map((p) => {
      const low = p.left != null && p.left <= (p.lastOnes || 0);
      const says = p.left == null ? "not counted" : p.guess ? (p.left > (p.lastOnes || 0) ? `about ${p.left}` : "count now") : p.left < 0 ? `${-p.left} oversold` : p.left === 0 ? "sold out" : p.left;
      return `<button type="button" class="count-btn${low ? " is-low" : ""}" data-key="${esc(p.key)}">${esc(short(p))}: ${esc(String(says))}</button>`;
    }).join(" ");
    if (now !== html) wrap.innerHTML = html = now;
  } });

  wrap.addEventListener("click", (e) => {
    const p = pools.find((x) => x.key === e.target.closest("[data-key]")?.dataset.key);
    if (!p) return;
    open = { key: p.key, typed: p.left == null || p.left < 0 ? "" : String(p.left), fresh: true };
    showDialog(`<h2 id="dialog-title">How many ${esc(p.units)} are left?</h2>
      <p>Leave out the ones for tickets already on the board.${p.lastOnes ? ` At ${p.lastOnes} or fewer, only Halves are sold online.` : ""}</p>
      <div class="count-set"><button type="button" data-step="-1" aria-label="One less">−</button><output id="count-typed" aria-live="polite"></output><button type="button" data-step="1" aria-label="One more">+</button></div>
      <div class="actions">${p.left == null ? "" : `<button type="button" data-count-stop>Stop counting</button>`}<button type="button" data-close>Cancel</button><button type="button" class="primary" data-count-save data-focus>Save</button></div>`);
    show();
  });

  const box = () => document.getElementById("count-typed");
  function show() { const el = box(); if (el) el.textContent = open.typed === "" ? "–" : open.typed; }
  function step(n) {
    open.typed = String(Math.min(999, Math.max(0, (Number(open.typed) || 0) + n)));
    open.fresh = false;
    show();
  }
  async function save(left) {
    const key = open.key;
    open = null;
    showDialog(`<h2 id="dialog-title">Saving…</h2><p>One moment.</p>`);
    const r = await ask("/api/kitchen-count", { key, left });
    if (r.ok) closeAll(); else message("Not saved", r.message || "Try again.");
  }
  const saveTyped = () => { if (open.typed !== "") save(Number(open.typed)); };

  document.getElementById("dialog").addEventListener("click", (e) => {
    if (!open || !box()) return;
    const by = e.target.closest("[data-step]");
    if (by) step(Number(by.dataset.step));
    else if (e.target.closest("[data-count-save]")) saveTyped();
    else if (e.target.closest("[data-count-stop]")) save(null);
  });
  // The number pad, before the board's own keys (which only close a box).
  window.addEventListener("keydown", (e) => {
    if (!open || !box()) return;
    const m = /^(?:Numpad|Digit)([0-9])$/.exec(e.code);
    if (m) {
      // The first number typed replaces the old count.
      const typed = open.fresh ? m[1] : open.typed + m[1];
      open.typed = String(Number(typed.slice(0, 3)));
      open.fresh = false;
      show();
    } else if (e.key === "Backspace") {
      open.typed = open.fresh ? "" : open.typed.slice(0, -1);
      open.fresh = false;
      show();
    } else if (e.code === "NumpadAdd" || e.key === "+") step(1);
    else if (e.code === "NumpadSubtract" || e.key === "-") step(-1);
    else if (e.key === "Enter") {
      if (e.repeat) return;
      // Enter on a button reached with Tab presses that one.
      const at = document.activeElement?.closest?.("#dialog button:not([data-count-save])");
      if (at) at.click(); else saveTyped();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
})();
