// Manage -> Open the day and Close the day (Mitch 2026-12-29): the morning's
// and the closing jobs, one list each, in the order they're done. A step
// ticks itself when it's true (lib/day-lists.js); the list can be left and
// opened again on any device, where it was.
// Loaded by front.html after its own script, which shares its helpers as
// window.Front (see "Manage" there).
(() => {
  const { esc, postJson, screen, busy, result } = Front;
  const money = (n) => `$${Number(n || 0).toFixed(2)}`;
  const clock = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const dayOf = (date) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const post = (path, body = {}) => postJson(`/api/front-day${path}`, { pin: Front.pin, list, ...body });

  let list = "close";  // which one is open
  let v = null;        // the kitchen PC's last answer
  let cookies = null;  // { kinds } once Square has been read, or { error }
  let drawer = null;   // null while it's being asked, or { error }
  let said = null;     // { step, ok, message } shown on that step

  const button = (act, label, primary) => `<button type="button" class="m-btn${primary ? " primary" : ""}" data-act="${act}">${label}</button>`;
  // One step: its number or a check, what it is, what's true now, its buttons.
  const step = (n, id, done, title, text, buttons = "") => `<li class="dl-step${done ? " done" : ""}" data-step="${id}">
      <span class="dl-mark" aria-hidden="true">${done ? "✓" : n}</span>
      <div><h3>${title}${done ? '<span class="dl-sr"> (done)</span>' : ""}</h3>
        ${text}
        ${said && said.step === id ? `<p class="${said.ok ? "m-result good" : "m-error"}" role="status">${esc(said.message)}</p>` : ""}
        ${buttons ? `<div class="dl-btns">${buttons}</div>` : ""}</div></li>`;
  const p = (text) => `<p>${text}</p>`;

  function weekStep(n) {
    const w = v.weekSign;
    const missing = w.missing.length ? `<p class="m-warn">Nothing in Specials yet for ${esc(w.missing.map(dayOf).join(", "))}.</p>` : "";
    return step(n, "week-sign", !!w.at, "Next week's specials sign",
      (w.at ? p(`Printed ${esc(new Date(w.at).toLocaleDateString("en-US", { weekday: "long" }))} at ${clock(w.at)}.`) : p(`The colour counter sign for the week of ${esc(dayOf(w.monday))}.`)) + missing,
      button("dl-week-sign", w.at ? "Print again" : "Make the sign", !w.at) + (w.at ? "" : button("dl-week-done", "Already up")));
  }

  // ---- The two lists
  function drawOpen() {
    const steps = [
      (n) => step(n, "desserts", !!v.desserts, "Count the desserts",
        v.desserts ? p(`Checked at ${clock(v.desserts)}.`) : p("Square's number beside what's really in the case. Add today's cookies here too."),
        button("dl-desserts", v.desserts ? "Check again" : "Check the case", !v.desserts)),
      (n) => step(n, "signs", !!v.signs, "Print today's signs",
        v.signs ? p(`Printed at ${clock(v.signs)}.`) : p("After the count, so the dessert signs are right."),
        button("dl-signs", v.signs ? "Print again" : "Make the signs", !v.signs) + (v.signs ? "" : button("dl-signs-done", "Already up"))),
      v.weekSign && weekStep,
    ].filter(Boolean);
    const done = v.desserts && v.signs && (!v.weekSign || v.weekSign.at);
    screen({ title: "Open the day", back: true,
      body: `<p class="m-note">${esc(dayOf(v.date))}</p><ol class="dl-list">${steps.map((s, i) => s(i + 1)).join("")}</ol>
        ${done ? '<p class="m-result good">✓ All set for the day.</p>' : ""}`,
      buttons: [{ label: "Close", act: "close" }] });
  }

  function ordersStep(n) {
    const o = v.orders;
    return step(n, "orders", !o.length && !v.taxFree, "Orders finished",
      (o.length ? `<ul>${o.slice(0, 8).map((x) => `<li><b>${esc(x.name)}</b> · ${esc(x.state)}</li>`).join("")}${o.length > 8 ? `<li>and ${o.length - 8} more</li>` : ""}</ul>` : p("Nothing left open."))
      + (v.taxFree ? p(`${v.taxFree} tax-free sale${v.taxFree === 1 ? " needs its" : "s need their"} exemption number.`) : ""),
      (o.length ? button("dl-refresh", "Look again") : "") + (v.taxFree ? button("dl-tax", "Add the number") : ""));
  }
  function tipsStep(n) {
    const done = v.tips != null;
    return step(n, "tips", done, "Cash tips", done ? p(`${money(v.tips)} saved.`) : p("Count the tip jar. Type 0 if it's empty."),
      `<form id="dl-tips" class="dl-tips"><span class="m-money">$<input type="text" id="dl-tips-in" inputmode="decimal" autocomplete="off" maxlength="8" placeholder="23.50" aria-label="Cash tips" value="${done ? v.tips.toFixed(2) : ""}"></span><button type="submit" class="m-btn${done ? "" : " primary"}">${done ? "Change" : "Save"}</button></form>`);
  }
  function cookiesStep(n) {
    if (!cookies) return step(n, "cookies", false, "Cookies to 0", p("Reading Square…"));
    if (cookies.error) return step(n, "cookies", false, "Cookies to 0", `<p class="m-error">${esc(cookies.error)}</p>`, button("dl-cookies-read", "Try again"));
    const k = cookies.kinds;
    return step(n, "cookies", !k.length, "Cookies to 0", k.length
      ? p(`Square still has ${esc(k.map((x) => `${x.count} ${x.name}`).join(", "))}. At 0, DoorDash can't sell them overnight. What's left over still goes in the report.`)
      : p("None left for DoorDash to sell overnight."), k.length ? button("dl-cookies", "Set all to 0", true) : "");
  }
  function drawerStep(n) {
    const title = "Count the drawer";
    if (!drawer) return step(n, "drawer", false, title, p("Asking Square…"));
    if (drawer.error) return step(n, "drawer", false, title, `<p class="m-error">${esc(drawer.error)}</p>`, button("dl-drawer", "Try again"));
    const d = drawer;
    if (!d.ended) return step(n, "drawer", false, title, p("On the iPad: end the drawer, type what you counted, then start tomorrow's.")
      + (d.openSince ? p(`Still open since ${esc(dayOf(new Date(d.openSince).toLocaleDateString("en-CA")))}, ${clock(d.openSince)}.`) : ""), button("dl-drawer", "I've done it, check", true));
    const off = d.diff == null ? "" : d.diff === 0 ? ", exact" : `, <b>${money(Math.abs(d.diff))} ${d.diff > 0 ? "over" : "short"}</b>`;
    const counted = d.counted == null ? "Ended, but Square has no count for it yet." : `${d.expected == null ? "" : `${money(d.expected)} expected, `}${money(d.counted)} counted${off}.`;
    const ok = d.counted != null && d.nextOpen;
    return step(n, "drawer", ok, title, p(counted) + (d.nextOpen ? "" : p("Tomorrow's drawer isn't started yet. Start it on the iPad.")), button("dl-drawer", "Check again"));
  }
  function reportStep(n) {
    const r = v.report;
    const missing = [v.tips == null && "the tips", !(drawer && drawer.ended) && "the drawer"].filter(Boolean).join(" and ");
    const text = r.sentAt ? p(`Emailed at ${clock(r.sentAt)}.`)
      : r.mock ? p("Test mode: nothing is emailed.")
      : !r.canSend ? p("Emailing isn't set up on the kitchen PC.")
      : p(`Emails the day's report${missing ? `. It would go without ${missing}` : ", with the tips and the drawer in it"}.${r.timeWords ? ` If you don't, it goes by itself at ${esc(r.timeWords)}, or the next time the PC is on.` : ""}`);
    return step(n, "report", !!r.sentAt, "Send the report", text, r.canSend ? button("dl-report", r.sentAt ? "Send it again" : "Send the report", !r.sentAt) : "");
  }
  function drawClose() {
    // Redrawn behind someone typing the tips: what they typed stays.
    const box = document.getElementById("dl-tips-in");
    const typing = box && { value: box.value, focused: document.activeElement === box };
    const steps = [ordersStep, tipsStep, cookiesStep, drawerStep, v.weekSign && weekStep, reportStep,
      (n) => step(n, "shutdown", false, "Shut down the kitchen PC", p("The last thing: this page stops working until the PC is on again."), button("dl-shutdown", "Shut down"))].filter(Boolean);
    const body = document.querySelector(".dl-list") ? document.querySelector(".dialog .m-body, .m-body") : null;
    const top = body ? body.scrollTop : 0;
    screen({ title: "Close the day", back: true,
      body: `<p class="m-note">${esc(dayOf(v.date))}</p><ol class="dl-list">${steps.map((s, i) => s(i + 1)).join("")}</ol>`,
      buttons: [{ label: "Close", act: "close" }] });
    const now = document.querySelector(".dl-list").closest(".m-body");
    if (now) now.scrollTop = top;
    const input = document.getElementById("dl-tips-in");
    if (typing) { input.value = typing.value; if (typing.focused) input.focus(); }
    document.getElementById("dl-tips").addEventListener("submit", saveTips);
  }
  const draw = () => (list === "open" ? drawOpen() : drawClose());
  // Still on this list's own screen? An answer that comes after it was
  // closed, or after Signs was opened from it, is kept but not drawn.
  const here = () => !!document.querySelector(".dl-list");
  const redraw = () => { if (here()) draw(); };

  async function open(which) {
    list = which;
    said = null;
    const title = which === "open" ? "Open the day" : "Close the day";
    busy(title, "One moment…");
    const r = await post("");
    if (!r.ok) return result(title, r);
    v = r;
    cookies = drawer = null;
    draw();
    if (which === "close") { readCookies(); readDrawer(); }
  }

  // Runs a step: its answer's list, and what it said, on the step.
  async function run(id, path, body, working) {
    said = { step: id, ok: true, message: working };
    draw();
    const r = await post(path, body);
    said = r.ok ? (r.message ? { step: id, ok: true, message: r.message } : null) : { step: id, ok: false, message: r.message || "Didn't work." };
    if (r.ok && "date" in r) v = r;
    redraw();
    return r;
  }

  // ---- Closing
  async function readCookies() {
    const r = await post("-cookies");
    cookies = r.ok ? r.cookies : { error: r.message };
    redraw();
  }
  async function readDrawer() {
    const r = await post("-drawer");
    drawer = r.ok ? r.drawer : { error: r.message };
    if (r.ok) v = r;
    redraw();
  }
  async function saveTips(e) {
    e.preventDefault();
    const amount = document.getElementById("dl-tips-in").value.trim();
    if (!amount) return document.getElementById("dl-tips-in").focus();
    const r = await postJson("/api/front-cash-tips-save", { pin: Front.pin, date: v.date, amount });
    said = r.ok ? null : { step: "tips", ok: false, message: r.message };
    if (r.ok) { v.tips = r.amount; document.getElementById("dl-tips-in").value = r.amount.toFixed(2); }
    redraw();
  }
  Front.acts["dl-refresh"] = () => run("orders", "", {}, "Looking…");
  Front.acts["dl-cookies-read"] = () => { cookies = null; draw(); readCookies(); };
  Front.acts["dl-cookies"] = async () => {
    const r = await run("cookies", "-cookies-zero", {}, "Saving to Square…");
    if (r.ok) { cookies = r.cookies; redraw(); }
  };
  Front.acts["dl-drawer"] = () => { drawer = null; draw(); readDrawer(); };
  Front.acts["dl-report"] = async () => {
    const r = await run("report", "-report", {}, "Making the report and sending it. This takes a few seconds…");
    if (r.ok) { drawer = r.drawer || drawer; redraw(); }
  };
  Front.acts["dl-tax"] = () => goTo(() => Front.tools["tax-exempt"]());

  Front.acts["dl-shutdown"] = () => {
    const left = [v.tips == null && "cash tips", !(cookies && cookies.kinds && !cookies.kinds.length) && "cookies to 0", !(drawer && drawer.ended) && "the drawer",
      v.weekSign && !v.weekSign.at && "next week's sign"].filter(Boolean);
    screen({ title: "Shut down the kitchen PC?", back: false,
      body: `${left.length ? `<p class="m-warn">Not done yet: ${esc(left.join(", "))}.</p>` : ""}<p>The kitchen screen and this page go off until the PC is turned on again.</p>`,
      buttons: [{ label: "Go back", act: "dl-back" }, { label: "Shut down", act: "dl-shutdown-yes", kind: "danger" }] });
  };
  async function shutdown(anyway) {
    busy("Shutting down", "One moment…");
    const r = await post("-shutdown", { anyway });
    if (r.ok) return screen({ title: "Closed", back: false, body: `<p class="m-result good">✓ ${esc(r.message)}</p>`, buttons: [{ label: "Close", act: "close", kind: "primary" }] });
    const report = /report hasn't gone/.test(r.message || "");
    screen({ title: "Not yet", back: false,
      body: `<p class="m-result bad">${esc(r.message)}</p>${report ? `<p>If it won't send, shut down anyway: it goes the next time the PC is on.</p>` : ""}`,
      buttons: [{ label: "Back to the list", act: "dl-back", kind: "primary" }, ...(report ? [{ label: "Shut down anyway", act: "dl-shutdown-anyway", kind: "danger" }] : [])] });
  }
  Front.acts["dl-shutdown-yes"] = () => shutdown(false);
  Front.acts["dl-shutdown-anyway"] = () => shutdown(true);
  Front.acts["dl-back"] = () => open(list);

  // ---- Opening: the count. Square's number is in the box; type over the
  // ones that are wrong. Only those are sent, as in Desserts, so a sale made
  // while this is open isn't counted back in.
  async function openCount() {
    busy("Count the desserts", "Reading from Square…");
    const r = await post("-desserts");
    if (!r.ok) return result("Count the desserts", r);
    const row = (it, k) => `<label class="dl-kind" data-item="${esc(it.id)}" data-kind="${esc(k.id)}" data-was="${k.count == null ? "" : k.count}"${it.cookie ? " data-cookie" : ""}>
        <span>${esc(k.name)}${k.lastLeft ? `<small>${k.lastLeft} left over last time</small>` : ""}<small class="dl-off" hidden></small></span>
        <input type="text" inputmode="numeric" maxlength="3" value="${k.count == null ? "" : k.count}" placeholder="–" aria-label="${esc(k.name)}: how many are in the case"></label>`;
    screen({ title: "Count the desserts", back: false,
      body: `<p class="m-note">The number in each box is Square's. Change any that don't match the case, then Save. Blank isn't counted.</p>
        <form id="dl-count" novalidate>${r.items.map((it) => `<section class="m-card"><h3>${esc(it.name)}</h3>${it.cookie ? '<p class="m-note">What was left over plus what\'s baked today.</p>' : ""}${it.kinds.map((k) => row(it, k)).join("")}</section>`).join("")}</form>`,
      buttons: [{ label: "Back to the list", act: "dl-back" }, { label: "Save", submit: "dl-count", kind: "primary" }] });
    const form = document.getElementById("dl-count");
    form.addEventListener("input", (e) => {
      const k = e.target.closest(".dl-kind");
      const now = e.target.value.trim(), off = k.querySelector(".dl-off");
      const diff = /^\d+$/.test(now) && k.dataset.was !== "" && !("cookie" in k.dataset) ? Number(now) - Number(k.dataset.was) : 0;
      off.hidden = !diff;
      off.textContent = diff ? `${Math.abs(diff)} ${diff < 0 ? "fewer" : "more"} than Square thought` : "";
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const rows = [...form.querySelectorAll(".dl-kind")];
      const bad = rows.find((k) => !/^\d{0,3}$/.test(k.querySelector("input").value.trim()));
      if (bad) { bad.querySelector("input").focus(); return alert("It's a number, or blank."); }
      const byItem = new Map();
      const offs = [];
      for (const k of rows) {
        const count = k.querySelector("input").value.trim();
        if (count === k.dataset.was) continue;
        if (!byItem.has(k.dataset.item)) byItem.set(k.dataset.item, []);
        byItem.get(k.dataset.item).push({ id: k.dataset.kind, count });
        const words = k.querySelector(".dl-off");
        if (!words.hidden) offs.push(`${k.querySelector("span").firstChild.textContent}: ${words.textContent}`);
      }
      busy("Count the desserts", "Saving to Square…");
      const s = await post("-desserts-save", { kinds: [...byItem].map(([item, counts]) => ({ item, counts })) });
      if (!s.ok) return result("Count the desserts", s);
      v = s;
      said = { step: "desserts", ok: true, message: offs.length ? offs.join(". ") : byItem.size ? "Saved to Square." : "Everything matched." };
      draw();
    });
  }
  Front.acts["dl-desserts"] = openCount;

  // ---- The signs: Signs itself (front/signs.js), on the right pages. Its
  // Print ticks the step, and its Back comes back here.
  function goTo(job) {
    Front.backTo = () => open(list);
    job();
  }
  Front.acts["dl-signs"] = () => goTo(() => Front.openSigns({ week: false, counter: false, post: false }, () => post("-tick", { id: "signs" })));
  Front.acts["dl-week-sign"] = () => goTo(() => Front.openSigns({ today: false, sides: false, day: false, fridge: false, desserts: false, week: false, post: false, counter: true, whichWeek: "next" }, () => post("-tick", { id: "week-sign" })));
  Front.acts["dl-signs-done"] = () => run("signs", "-tick", { id: "signs" }, "Saving…");
  Front.acts["dl-week-done"] = () => run("week-sign", "-tick", { id: "week-sign" }, "Saving…");

  Front.tools["day-open"] = () => open("open");
  Front.tools["day-close"] = () => open("close");
})();
