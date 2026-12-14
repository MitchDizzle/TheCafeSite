// Manage -> Specials: today's specials and the days ahead.
// Loaded by front.html after its own script, which shares its helpers as
// window.Front (see "Manage" there).
(() => {
  const { esc, fmtTime, postJson, screen, busy, result, listWords } = Front;

  // ---- Specials: today and the days ahead, on one screen (it was two,
  // Today's specials and Plan the week, until 2026-10-09). Each morning the
  // kitchen PC puts that day's into Square by itself; saving today puts it in
  // straight away. Days the website lists fill in by themselves, and a day
  // changed here is kept as typed: the website no longer changes it. Today's
  // names are read from Square as it is now, so a change made in the
  // Dashboard isn't saved over by an old plan. The words for the photo are
  // kept apart from the day, so writing them doesn't stop the website
  // updating it.
  // Each item also has its Photo: the picture online ordering and DoorDash
  // show that day. The usual is the dish's own photo (taking turns when there
  // are several); any photo kept can be picked instead, or none (Mitch
  // 2026-10-26). Saved apart from the day too, like the words.
  const dishKey = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  async function openPlan() {
    busy("Specials", "Reading the specials and Square…");
    const r = await postJson("/api/front-plan", { pin: Front.pin });
    if (!r.ok) return result("Specials", r);
    const words = (date, opts) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", opts);
    // The plate's item (Lunch Special): the one its sides go with.
    const isPlate = (key) => /special/i.test(key) && !/soup|salad/i.test(key);
    // The deli salad (Deli Salad of the Day) is what's in the case now, so
    // it's only on today (and on any later day that already has one). It
    // stays from day to day until changed; empty, it's sold out (Mitch
    // 2026-12-14).
    const isSalad = (key) => /salad/i.test(key);
    // What Photo post says under the photo when nothing's been written.
    const photoWords = (plan) => plan && plan.anySide ? "With choice of side"
      : plan && plan.sides && plan.sides.length ? `Served with ${listWords(plan.sides.map((x) => x.toLowerCase()))}` : "";
    // One line for the folded row: "Meatloaf with mashed potatoes · Baked Potato Soup".
    const closedWords = (plan) => (plan.closed === true ? "Closed" : `Closed for ${plan.closed}`);
    const summary = (plan) => plan && plan.closed ? [closedWords(plan), plan.message].filter(Boolean).join(" · ") : plan ? r.items.map((it) => {
      const text = plan.items[it.key] && plan.items[it.key].today;
      if (!text || !isPlate(it.key)) return text;
      if (plan.anySide) return `${text} with choice of side${plan.defaultSide ? ` (${plan.defaultSide})` : ""}`;
      return plan.sides && plan.sides.length ? `${text} with ${plan.sides.join(", ")}` : text;
    }).concat(plan.message || []).filter(Boolean).join(" · ") : "";
    // Closed that day, why, and a message for the day (Mitch 2026-11-18:
    // Thanksgiving and Black Friday). A closed day has no plate or soup, and
    // nothing goes into Square; the message shows on the website, the weekly
    // post and the signs, closed or not.
    // Just the tick until it's ticked (Mitch 2026-11-18: less on the
    // screen); then the reason and the message open under it. On an open
    // day the message sits under More instead: the same box, moved.
    const messageHtml = (plan) => `<label class="m-field d-message">Message for the day <small>optional</small>
          <input type="text" data-field="message" value="${esc((plan && plan.message) || "")}" maxlength="120" autocomplete="off" placeholder="e.g. Happy Thanksgiving!"></label>`;
    const closedHtml = (plan) => {
      const closed = !!(plan && plan.closed);
      return `<div class="d-closed">
        <label class="check"><input type="checkbox" data-field="closed"${closed ? " checked" : ""}><span>Closed this day</span></label>
        <div class="d-closed-more"${closed ? "" : " hidden"}>
          <label class="m-field">Closed for <small>optional</small>
            <input type="text" data-field="closedFor" value="${esc(closed && plan.closed !== true ? plan.closed : "")}" maxlength="60" autocomplete="off"
              placeholder="e.g. Thanksgiving"></label>
          ${closed ? messageHtml(plan) : ""}
        </div>
      </div>`;
    };
    const status = (d) => {
      if (d.date !== r.today) return "";
      if (d.applied && d.applied.at && d.applied.sig !== "clear") return `<p class="d-status good">✓ In Square since ${fmtTime(d.applied.at)}</p>`;
      if (d.applied && d.applied.error) return `<p class="d-status bad">Not in Square yet: ${esc(d.applied.error)}. The board tries again every few minutes.</p>`;
      return d.plan ? `<p class="d-status">Going into Square now.</p>` : "";
    };
    // Choice of side has a default (Mitch 2026-11-17): picked in Square
    // unless the customer picks, and boxed on the sides sign. Empty, nothing
    // is picked (no Chef's Choice any more; type it here to have it back).
    const sidesHtml = (plan, date) => {
      const any = !!(plan && plan.anySide);
      return `<fieldset class="d-sides">
        <legend>Comes with</legend>
        <label class="check"><input type="radio" name="sides-${date}" value="any"${any ? " checked" : ""}><span>Choice of side</span></label>
        <label class="d-default">Picked unless they choose
          <input type="text" data-field="default" list="swap-sides" value="${esc((plan && plan.defaultSide) || "")}" maxlength="60" autocomplete="off"
            placeholder="e.g. Tossed Salad (empty: they pick)"${any ? "" : " disabled"}></label>
        <label class="check"><input type="radio" name="sides-${date}" value="set"${any ? "" : " checked"}><span>These sides (commas between)</span></label>
        <input type="text" data-field="sides" aria-label="The sides" value="${esc(((plan && plan.sides) || []).join(", "))}" maxlength="160" autocomplete="off"
          placeholder="e.g. Mashed potatoes & gravy, green beans"${any ? " disabled" : ""}>
      </fieldset>`;
    };
    // Extra sides for the day (client 2026-10-29: the casserole sold off
    // beside the day's side): swapped in on Side 1 and offered on the Special
    // Side, and Counter only keeps them off online ordering. The website's
    // own (its extraSides) are listed above them, as they always apply.
    const extrasHtml = (d) => {
      const x = d.extras || {};
      const front = x.front || { sides: [], counterOnly: false };
      const site = x.site || [];
      return `<fieldset class="d-sides d-extras">
        <legend>Extra sides today <small>swap in for Side 1, and on the Special Side</small></legend>
        ${site.length ? `<p class="m-note">From the website: ${esc(site.join(", "))}${(x.siteCounter || []).length ? ` (counter only: ${esc(x.siteCounter.join(", "))})` : ""}</p>` : ""}
        <input type="text" data-field="extras" aria-label="Extra sides today" value="${esc(front.sides.join(", "))}" maxlength="160" autocomplete="off"
          placeholder="e.g. Twice baked potato casserole">
        <label class="check"><input type="checkbox" data-field="counter"${front.counterOnly ? " checked" : ""}><span>Counter only: not on online ordering</span></label>
      </fieldset>`;
    };
    // Preset Modifiers: Square's own lists (Add, Toppings) switched on on the
    // plate that day, added from a dropdown (client 2026-10-29: a checkbox for
    // every list was too long). Picked for a dish once, they come back the
    // next time it's on.
    const chip = (n) => `<span class="d-chip" data-list="${esc(n)}">${esc(n)}<button type="button" data-unlist aria-label="Take off ${esc(n)}">✕</button></span>`;
    const presetsHtml = (d) => {
      const names = r.squareLists || [];
      const on = (d.lists && d.lists.lists) || [];
      if (!names.length && !on.length) return "";
      return `<fieldset class="d-sides d-presets">
        <legend>Preset Modifiers${d.lists && d.lists.from === "dish" ? " <small>as last time for this dish</small>" : ""}</legend>
        <div class="d-chips">${on.map(chip).join("")}</div>
        <select data-preset aria-label="Add a preset modifier list">
          <option value="">Add a list from Square…</option>
          ${names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}
        </select>
      </fieldset>`;
    };
    // Specials Modifiers: the day's own options, typed (client 2026-10-29).
    // The board makes them one list on Lunch Special, pick any; "+$1" prices
    // one. Typed for a dish once, they come back the next time it's on.
    const modsHtml = (d) => {
      const m = d.mods || { words: [], from: null };
      const from = m.from === "dish" ? "as last time for this dish" : m.from === "site" ? "from the website" : "";
      return `<fieldset class="d-sides d-mods">
        <legend>Specials Modifiers${from ? ` <small>${from}</small>` : ""}</legend>
        <input type="text" data-field="mods" aria-label="Specials Modifiers" value="${esc(m.words.join(", "))}" maxlength="300" autocomplete="off"
          placeholder="e.g. No onion, Add mayo, Extra cheese +$1">
        <p class="m-note">Commas between. Free unless it ends in a price, like +$1.</p>
      </fieldset>`;
    };
    const photos = r.photos || [];
    const byId = new Map(photos.map((p) => [p.id, p]));
    const shortDate = (d) => (d ? words(d, { month: "short", day: "numeric" }) : "");
    const dishPhotos = (name) => photos.filter((p) => p.special && name && dishKey(p.title) === dishKey(name));
    // What the folded Photo row says: the pick, or what the usual will be.
    const photoNow = (pick, name) => {
      if (pick === "none") return "No photo";
      if (pick && byId.has(pick)) return `${byId.get(pick).title}, ${shortDate(byId.get(pick).date)}`;
      const n = dishPhotos(name).length;
      return n ? `The usual: ${n} photo${n === 1 ? "" : "s"} of ${name}${n > 1 ? ", taking turns" : ""}` : name ? `The usual: no photo of ${name} yet` : "The usual";
    };
    const photoHtml = (d, it, what) => {
      const pick = (d.photoPick || {})[it.key] || "";
      return `<details class="d-photo" data-key="${esc(it.key)}" data-pick="${esc(pick)}">
        <summary>Photo, ${esc(String(what).toLowerCase())} <span class="d-photo-now">${esc(photoNow(pick, (d.plan && d.plan.items[it.key] || {}).today))}</span></summary>
        <div class="d-photo-body"></div>
      </details>`;
    };
    // The picker, drawn the first time a Photo row is opened: the dish's own
    // photos first, then the other specials', then the rest, with a search.
    const fillPicker = (box) => {
      const day = box.closest(".m-day");
      const name = day.querySelector(`.d-item[data-key="${CSS.escape(box.dataset.key)}"] [data-field="today"]`).value.trim();
      const own = new Set(dishPhotos(name).map((p) => p.id));
      const order = (p) => (own.has(p.id) ? 0 : p.special ? 1 : 2);
      const list = [...photos].sort((a, b) => order(a) - order(b));
      const group = `ph|${day.dataset.date}|${box.dataset.key}`;
      const radio = (value) => `<input type="radio" name="${esc(group)}" value="${esc(value)}"${box.dataset.pick === value ? " checked" : ""}>`;
      box.querySelector(".d-photo-body").innerHTML = `
        <p class="m-note">The picture online ordering and DoorDash show that day.</p>
        <input type="search" class="d-photo-find" placeholder="Find a photo, e.g. ribs" aria-label="Find a photo" autocomplete="off">
        <div class="sp-grid">
          <label class="sp-card" data-find="">${radio("")}<div class="m-nophoto">Usual</div><b>The usual</b><small>${esc(photoNow("", name).replace(/^The usual: /, ""))}</small></label>
          <label class="sp-card" data-find="">${radio("none")}<div class="m-nophoto">None</div><b>No photo</b><small>none of ours that day</small></label>
          ${list.map((p) => `<label class="sp-card" data-find="${esc(`${p.title} ${p.item || ""}`.toLowerCase())}">${radio(p.id)}
            <img alt="" data-photo="${esc(p.id)}"><b>${esc(p.title)}</b>
            <small>${esc(shortDate(p.date))}${own.has(p.id) ? " · this dish" : p.special ? " · special" : ""}</small></label>`).join("")}
        </div>`;
      Front.photoThumbs(box);
    };
    // What's set under More on a day, for its summary, so nothing there is
    // out of sight without a word (Mitch 2026-11-13: the screen shows only
    // the main dish, its sides and the soup; the rest folds away).
    const moreInUse = (d) => {
      const plan = d.plan;
      const used = [];
      const x = d.extras || {};
      if (((x.front && x.front.sides) || []).length || (x.site || []).length) used.push("extra sides");
      if (((d.lists && d.lists.lists) || []).length) used.push("preset modifiers");
      if (((d.mods && d.mods.words) || []).length) used.push("specials modifiers");
      if (Object.values(d.photoPick || {}).some(Boolean)) used.push("photo");
      if (d.note && d.note.description) used.push("photo words");
      if (plan && plan.message && !plan.closed) used.push("message");
      // A website day always carries the website's price; only one typed here counts.
      if (plan && plan.from === "front" && Object.values(plan.items || {}).some((it) => Object.values(it.prices || {}).some(Boolean))) used.push("price");
      return used;
    };
    const dayHtml = (d) => {
      const plan = d.plan;
      const isToday = d.date === r.today;
      const tag = plan ? (plan.from === "site" ? `<span class="d-tag site">From the website</span>` : `<span class="d-tag front">Set here</span>`) : "";
      const what = summary(plan);
      const shown = r.items.filter((it) => !isSalad(it.key) || isToday || (plan && plan.items[it.key]));
      const planned = (it) => (plan && plan.items[it.key]) || { today: "", prices: {} };
      // The plate first, its sides under it, then the soup (and a salad).
      const ordered = [...shown.filter((it) => isPlate(it.key)), ...shown.filter((it) => !isPlate(it.key))];
      const label = (it) => (isPlate(it.key) ? "Main dish" : /soup/i.test(it.key) ? "Soup of the day" : it.name);
      const plate = shown.find((it) => isPlate(it.key));
      const used = moreInUse(d);
      return `<details class="m-day${isToday ? " today" : ""}${plan && plan.closed ? " closed" : ""}" data-date="${d.date}"${isToday ? " open" : ""}>
        <summary>
          <span class="d-date">${isToday ? '<span class="d-tag now">Today</span> ' : ""}${esc(words(d.date, { weekday: "short", month: "short", day: "numeric" }))}${tag}</span>
          <span class="d-what${what ? "" : " none"}">${esc(what || "Nothing planned")}</span>
        </summary>
        <div class="d-body">
          ${status(d)}
          ${closedHtml(plan)}
          ${ordered.map((it) => {
            // Today: what Square has now, when it has a name in it.
            const name = isToday && r.live && r.live[it.key] ? r.live[it.key] : planned(it).today || "";
            return `<div class="d-item" data-key="${esc(it.key)}">
              <label class="m-field">${esc(label(it))}
                <input type="text" data-field="today" value="${esc(name)}" maxlength="60" autocomplete="off" autocapitalize="words"
                  placeholder="${/soup/i.test(it.key) ? "e.g. Chicken Dumpling" : isSalad(it.key) ? "e.g. Twice Baked Potato Salad (empty: sold out)" : "e.g. Meatloaf"}"></label>
              ${isPlate(it.key) ? sidesHtml(plan, d.date) : ""}
            </div>`;
          }).join("")}
          <details class="d-more"${used.length ? " data-used" : ""}>
            <summary>More <small>${used.length ? esc(`in use: ${used.join(", ")}`) : "message, extra sides, modifiers, photo, prices"}</small></summary>
            <div class="d-more-body">
              <div class="d-message-home">${plan && plan.closed ? "" : messageHtml(plan)}</div>
              ${plate ? extrasHtml(d) + presetsHtml(d) + modsHtml(d) : ""}
              ${photos.length ? ordered.map((it) => photoHtml(d, it, label(it))).join("") : ""}
              <label class="m-field">Words under the photo, for Photo post
                <textarea data-field="desc" rows="2" maxlength="200" placeholder="${esc(photoWords(plan) || "e.g. Served with mashed potatoes & gravy")}">${esc((d.note && d.note.description) || "")}</textarea></label>
              <details class="d-prices">
                <summary>Prices <small>blank keeps the price Square has</small></summary>
                ${ordered.map((it) => `<div class="d-price-item" data-key="${esc(it.key)}">
                  <p class="d-price-name">${esc(it.name)}</p>
                  <div class="m-prices">${it.sizes.map((sz) => `<label class="m-price" data-size="${esc(sz.size)}">
                    <span>${esc(sz.size || "Price")}</span>
                    <span class="m-money">$<input type="text" inputmode="decimal" data-field="price" value="${esc((planned(it).prices || {})[sz.size] || "")}"
                      placeholder="${esc(sz.price || "at the till")}" aria-label="${esc(`${it.name} ${sz.size || ""} price`)}"></span>
                  </label>`).join("")}</div>
                </div>`).join("")}
              </details>
              <button type="button" class="d-clear" data-clear>Clear this day</button>
            </div>
          </details>
        </div>
      </details>`;
    };
    const site = r.site.url ? (r.site.error
      ? `<p class="m-site m-error">Couldn't read the website's specials (${esc(r.site.error)}). Days already here are kept.</p>`
      : `<p class="m-site m-note">The website's specials were read at ${fmtTime(r.site.checkedAt)}.</p>`) : "";
    screen({ title: "Specials", back: true,
      body: `<details class="m-how"><summary>How this works</summary>
        <p class="m-note">Type the main dish, its sides and the soup for each day, then Save. Each morning the kitchen PC puts that day's specials into Square by itself; saving today puts it in now.</p>
        <p class="m-note">Days saved here go to the website by themselves (the /menu box and the weekly post) after 2pm and at the end of the day. Days the website lists fill in here on their own, so specials put on the website another way show up here too.</p>
        <p class="m-note">Closed this day (a holiday) takes the day's dishes off and leaves Square alone that day; the reason, if typed, reads "Closed for Thanksgiving" on the website, the weekly post and the signs. A message for the day ("Happy Thanksgiving!") shows there too, closed or not.</p>
        <p class="m-note">More, under each day, has the rest: extra sides, modifiers, the photo, its words and prices. It says what's in use there.</p>
        <p class="m-note">Comes with sets Side 1 and Side 2 on Lunch Special too: each side is picked for the counter already and can be swapped for a deli salad. Choice of side picks the side typed under it ("Tossed Salad"), and the sides sign boxes it; left empty, nothing is picked and the customer picks. Two sides with "or" between ("tossed salad or cooked broccoli") pick nothing, so the counter or the customer picks one.</p>
        </details>
        ${site}
        ${r.missing.length ? `<p class="m-error">Not found in Square under these names: ${esc(r.missing.join(", "))}.</p>` : ""}
        <form id="m-plan">${r.days.map(dayHtml).join("")}</form>
        <datalist id="swap-sides">${(r.swapSides || []).map((s) => `<option value="${esc(s)}">`).join("")}</datalist>`,
      buttons: [{ label: "Save", submit: "m-plan", kind: "primary" }] });
    const form = document.getElementById("m-plan");
    // What each day held when opened, so only the days changed are sent: a
    // day from the website that nobody touched stays the website's. The
    // photo's words are compared on their own, and saved on their own.
    const read = (day) => {
      const items = {};
      for (const el of day.querySelectorAll(".d-item")) {
        items[el.dataset.key] = { today: el.querySelector('[data-field="today"]').value.trim(), prices: {} };
      }
      for (const el of day.querySelectorAll(".d-price-item")) {
        const it = items[el.dataset.key] || (items[el.dataset.key] = { today: "", prices: {} });
        for (const row of el.querySelectorAll("[data-size]")) it.prices[row.dataset.size] = row.querySelector("input").value.trim();
      }
      const any = !!(day.querySelector('input[type="radio"][value="any"]:checked'));
      const sidesBox = day.querySelector('[data-field="sides"]');
      const sides = any || !sidesBox ? [] : sidesBox.value.split(",").map((x) => x.trim()).filter(Boolean);
      const defBox = day.querySelector('[data-field="default"]');
      const closed = !!day.querySelector('[data-field="closed"]:checked');
      const why = closed ? day.querySelector('[data-field="closedFor"]').value.trim() : "";
      const message = day.querySelector('[data-field="message"]').value.trim();
      return { items, sides, anySide: any, ...(any && defBox && defBox.value.trim() ? { defaultSide: defBox.value.trim() } : {}),
        ...(closed ? { closed: true, ...(why ? { closedFor: why } : {}) } : {}), ...(message ? { message } : {}) };
    };
    const readWords = (day) => (day.querySelector('[data-field="desc"]').value || "").trim();
    const readLists = (day) => [...day.querySelectorAll(".d-chip[data-list]")].map((el) => el.dataset.list);
    const beforeLists = new Map([...form.querySelectorAll(".m-day")].map((day) => [day.dataset.date, JSON.stringify(readLists(day))]));
    const commas = (el) => (el ? el.value.split(",").map((x) => x.trim()).filter(Boolean) : []);
    const readMods = (day) => commas(day.querySelector('[data-field="mods"]'));
    const beforeMods = new Map([...form.querySelectorAll(".m-day")].map((day) => [day.dataset.date, JSON.stringify(readMods(day))]));
    const readExtras = (day) => {
      const box = day.querySelector('[data-field="counter"]');
      return { sides: commas(day.querySelector('[data-field="extras"]')), counterOnly: !!(box && box.checked) };
    };
    const beforeExtras = new Map([...form.querySelectorAll(".m-day")].map((day) => [day.dataset.date, JSON.stringify(readExtras(day))]));
    const readPicks = (day) => Object.fromEntries([...day.querySelectorAll(".d-photo")].map((box) => [box.dataset.key, box.dataset.pick]));
    const beforePicks = new Map([...form.querySelectorAll(".m-day")].map((day) => [day.dataset.date, JSON.stringify(readPicks(day))]));
    const before = new Map([...form.querySelectorAll(".m-day")].map((day) => [day.dataset.date, JSON.stringify(read(day))]));
    const beforeWords = new Map([...form.querySelectorAll(".m-day")].map((day) => [day.dataset.date, readWords(day)]));
    const mark = (day) => day.classList.toggle("edited",
      JSON.stringify(read(day)) !== before.get(day.dataset.date) || readWords(day) !== beforeWords.get(day.dataset.date)
      || JSON.stringify(readPicks(day)) !== beforePicks.get(day.dataset.date)
      || JSON.stringify(readLists(day)) !== beforeLists.get(day.dataset.date)
      || JSON.stringify(readMods(day)) !== beforeMods.get(day.dataset.date)
      || JSON.stringify(readExtras(day)) !== beforeExtras.get(day.dataset.date));
    form.addEventListener("toggle", (e) => {
      if (e.target.matches(".d-photo") && e.target.open && !e.target.querySelector(".d-photo-body").childElementCount) fillPicker(e.target);
    }, true);
    form.addEventListener("input", (e) => {
      // Find a photo: every card whose name has the words typed.
      if (e.target.matches(".d-photo-find")) {
        const want = e.target.value.toLowerCase().split(/\s+/).filter(Boolean);
        for (const card of e.target.closest(".d-photo").querySelectorAll(".sp-card[data-find]")) {
          card.hidden = want.length > 0 && (!card.dataset.find || !want.every((w) => card.dataset.find.includes(w)));
        }
        return;
      }
      // A dish renamed: its usual photos change, so the picker is drawn again.
      const box = e.target.matches('[data-field="today"]')
        && e.target.closest(".m-day").querySelector(`.d-photo[data-key="${CSS.escape(e.target.closest(".d-item").dataset.key)}"]`);
      if (box) {
        box.querySelector(".d-photo-now").textContent = photoNow(box.dataset.pick, e.target.value.trim());
        box.querySelector(".d-photo-body").innerHTML = "";
        box.open = false;
      }
      mark(e.target.closest(".m-day"));
    });
    form.addEventListener("change", (e) => {
      if (e.target.type === "radio" && e.target.name.startsWith("ph|")) {
        const box = e.target.closest(".d-photo");
        const day = box.closest(".m-day");
        box.dataset.pick = e.target.value;
        const name = day.querySelector(`.d-item[data-key="${CSS.escape(box.dataset.key)}"] [data-field="today"]`).value.trim();
        box.querySelector(".d-photo-now").textContent = photoNow(e.target.value, name);
        return mark(day);
      }
      // A preset picked from the dropdown: a chip, once.
      if (e.target.matches("[data-preset]")) {
        const day = e.target.closest(".m-day");
        const name = e.target.value;
        e.target.value = "";
        if (name && !readLists(day).some((n) => n.toLowerCase() === name.toLowerCase())) {
          day.querySelector(".d-chips").insertAdjacentHTML("beforeend", chip(name));
        }
        return mark(day);
      }
      if (e.target.matches('[data-field="counter"]')) return mark(e.target.closest(".m-day"));
      // Closed: the reason box on, and the day's dishes greyed out (they
      // aren't saved on a closed day).
      if (e.target.matches('[data-field="closed"]')) {
        const day = e.target.closest(".m-day");
        const more = day.querySelector(".d-closed-more");
        more.hidden = !e.target.checked;
        // The message goes with it: under the tick on a closed day, under More on an open one.
        const msg = day.querySelector(".d-message");
        (e.target.checked ? more : day.querySelector(".d-message-home")).append(msg);
        day.classList.toggle("closed", e.target.checked);
        return mark(day);
      }
      if (e.target.type !== "radio") return;
      const day = e.target.closest(".m-day");
      day.querySelector('[data-field="sides"]').disabled = e.target.value === "any";
      day.querySelector('[data-field="default"]').disabled = e.target.value !== "any";
      mark(day);
    });
    form.addEventListener("click", (e) => {
      const off = e.target.closest("[data-unlist]");
      if (off) {
        const day = off.closest(".m-day");
        off.closest(".d-chip").remove();
        return mark(day);
      }
      if (!e.target.closest("[data-clear]")) return;
      const day = e.target.closest(".m-day");
      for (const input of day.querySelectorAll('input[type="text"], textarea')) input.value = "";
      const shut = day.querySelector('[data-field="closed"]');
      if (shut) {
        shut.checked = false;
        day.querySelector(".d-closed-more").hidden = true;
        day.querySelector(".d-message-home").append(day.querySelector(".d-message"));
        day.classList.remove("closed");
      }
      const set = day.querySelector('input[type="radio"][value="set"]');
      if (set) { set.checked = true; day.querySelector('[data-field="sides"]').disabled = false; day.querySelector('[data-field="default"]').disabled = true; }
      for (const box of day.querySelectorAll(".d-photo")) {
        box.dataset.pick = "";
        box.querySelector(".d-photo-now").textContent = photoNow("", "");
        box.querySelector(".d-photo-body").innerHTML = "";
        box.open = false;
      }
      mark(day);
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const days = {};
      const notes = {};
      const picks = {};
      const lists = {};
      const mods = {};
      const extras = {};
      for (const day of form.querySelectorAll(".m-day")) {
        const modsNow = readMods(day);
        if (JSON.stringify(modsNow) !== beforeMods.get(day.dataset.date)) mods[day.dataset.date] = modsNow;
        const extrasNow = readExtras(day);
        if (JSON.stringify(extrasNow) !== beforeExtras.get(day.dataset.date)) extras[day.dataset.date] = extrasNow;
        const listNow = readLists(day);
        if (JSON.stringify(listNow) !== beforeLists.get(day.dataset.date)) lists[day.dataset.date] = listNow;
        const pickNow = readPicks(day);
        if (JSON.stringify(pickNow) !== beforePicks.get(day.dataset.date)) picks[day.dataset.date] = pickNow;
        const now = read(day);
        if (JSON.stringify(now) !== before.get(day.dataset.date)) days[day.dataset.date] = now;
        const text = readWords(day);
        if (text !== beforeWords.get(day.dataset.date)) notes[day.dataset.date] = { description: text };
      }
      busy("Specials", "Saving…");
      result("Specials", await postJson("/api/front-plan-save", { pin: Front.pin, days, notes, photos: picks, lists, mods, extras }));
    });
  }

  Front.tools.plan = openPlan;
})();
