// Today's report (/today): the Reservations card, today's tables and the
// next two weeks', from the same answer as the orders (module.js snapshot).
// Taken and answered on the front page (Manage -> Reservations).
(() => {
  const { esc, dayName } = Today;
  const h2 = document.createElement("h2");
  h2.textContent = "Reservations";
  const card = document.createElement("div");
  card.className = "card resv";
  card.id = "resv";
  card.innerHTML = '<p class="muted">Reading…</p>';

  const clockWords = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`; };
  function render(rv) {
    if (!rv) return;
    const line = (r) => `<div class="r${r.phase === "seated" ? " seated" : ""}"><span class="t">${clockWords(r.time)}</span>
      <span><b>${esc(r.name)}</b> · ${r.party} ${r.party === 1 ? "person" : "people"}${r.phase === "seated" ? " · seated" : ""}${r.notes ? `<small>${esc(r.notes)}</small>` : ""}</span></div>`;
    const days = new Map();
    for (const r of rv.upcoming) days.set(r.date, [...(days.get(r.date) || []), r]);
    const html = [
      rv.today.length ? `<p class="day">Today</p>${rv.today.map(line).join("")}` : "",
      ...[...days].map(([d, rs]) => `<p class="day">${esc(dayName(d))}</p>${rs.map(line).join("")}`),
      rv.requests ? `<p class="day" style="color:var(--red-dark)">${rv.requests} request${rv.requests === 1 ? "" : "s"} from the website to answer (front page, Manage &rarr; Reservations)</p>` : "",
    ].join("");
    card.innerHTML = html || `<p class="muted">No tables booked for the next two weeks.</p>`;
  }
  Today.card({ name: "reservations", el: [h2, card], render });
})();
