// Manage -> Desserts: what kinds are in, how many are left, the options
// (sauces) on or off, and the photo online ordering shows.
// Loaded by front.html after its own script, which shares its helpers as
// window.Front (see "Manage" there).
(() => {
  const { esc, postJson, screen, busy, result } = Front;

  // ---- Desserts: each dessert item's photo, its kinds with how many are
  // left, and its options (the cheesecake's sauce). A count goes into
  // Square, which counts it down as it sells and shows the kind sold out
  // online at 0; blank stops counting it. Unticking an option hides it from
  // online ordering (Square's own "hidden online"); it comes back with one
  // tick. Only what was changed is sent, so a sale made while this screen
  // was open is never counted back in. On the POS takes a dessert off the
  // POS screens' Desserts tabs, or puts it back at the end (Mitch
  // 2026-11-17): it stays in Square, counted, online and one tick away; the
  // ones off are listed last, folded, so the screen stays short too.
  async function openDesserts() {
    busy("Desserts", "Reading from Square…");
    const r = await postJson("/api/front-desserts", { pin: Front.pin });
    if (!r.ok) return result("Desserts", r);
    const left = (c) => (c === null ? "" : String(c));
    // The day the cookies' left over is from (lib/cookies.js leftBefore):
    // "yesterday", or its weekday ("Friday" on a Monday).
    const lastDay = (date) => {
      const y = new Date(); y.setDate(y.getDate() - 1);
      const iso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
      return !date || date === iso ? "yesterday" : `on ${new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })}`;
    };
    const countBox = (name, value) => `<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="${esc(value)}" placeholder="–" aria-label="${esc(name)}: how many left">`;
    // A dessert of one kind has Square's "Regular": shown as the dessert.
    // Under each kind, its name on the dessert signs (Mitch 2026-12-15),
    // the board's own: empty, the sign makes one (signAuto, the placeholder).
    const signBox = (k, it, value = "", auto = "") => `<label class="m-kind-sign">On the sign <input type="text" data-sign data-kind-name="${esc(k)}" data-was="${esc(value)}" value="${esc(value)}" maxlength="60" placeholder="${esc(auto)}" aria-label="${esc(k === "Regular" ? it.name : k)}: name on the dessert sign"></label>`;
    const kindHtml = (k, it) => `<div class="m-kind${k.count === 0 ? " out" : ""}" data-kind="${esc(k.id)}" data-was="${left(k.count)}">
        <span class="m-kind-name">${esc(k.name === "Regular" ? it.name : k.name)}${k.lastLeft ? `<small class="m-kind-last">${k.lastLeft} left over ${lastDay(it.lastLeftDate)}</small>` : ""}</span>${countBox(k.name, left(k.count))}<button type="button" data-remove>Remove</button>
        ${signBox(k.name, it, k.sign || "", k.signAuto || "")}
      </div>`;
    // What online ordering shows under the dessert's name (Mitch 2026-12-15).
    const descBox = (it) => `<label class="m-desc"><span>Description <small>what online ordering shows</small></span>
        <textarea data-desc rows="2" maxlength="500" data-was="${esc(it.description || "")}" placeholder="e.g. Two cookies, baked here" aria-label="${esc(it.name)}: description for online ordering">${esc(it.description || "")}</textarea></label>`;
    // The price of every kind (Mitch 2026-11-17: Pies had none, so the iPad
    // asked for an amount). With a kind unpriced, the price shown counts as
    // changed, so Save puts it on that kind too.
    const priceBox = (it) => {
      const now = it.price == null ? "" : it.price.toFixed(2);
      return `<label class="m-price">Price <span class="m-money">$<input type="text" inputmode="decimal" maxlength="5" data-price value="${now}" data-was="${it.noPrice ? "" : now}" placeholder="3.00" aria-label="${esc(it.name)}: price"></span> <small>each kind</small></label>`;
    };
    const optHtml = (o) => `<label class="check${o.off ? " off" : ""}"><input type="checkbox" data-opt="${esc(o.id)}"${o.off ? "" : " checked"}><span>${esc(o.name)}</span></label>`;
    const itemHtml = (it) => it.missing
      ? `<section class="m-card"><h3>${esc(it.name)}</h3><p class="m-error">Not found in Square under this name.</p></section>`
      : `<section class="m-card m-dessert${it.pos === false ? " off-pos" : ""}" data-item="${esc(it.id)}" data-name="${esc(it.name)}">
        <div class="m-photo">
          ${it.photo ? `<img src="${esc(it.photo)}" alt="${esc(it.name)}">` : `<div class="m-nophoto">No photo</div>`}
          <label>${it.photo ? "Change photo" : "Add photo"}<input type="file" accept="image/*" data-photo="${esc(it.id)}"></label>
          <span class="m-photo-msg" hidden></span>
        </div>
        <div>
          <h3>${esc(it.name)}</h3>
          ${priceBox(it)}
          ${descBox(it)}
          ${it.noPrice ? `<p class="m-warn">${it.price == null ? "No price in Square, so the iPad asks for an amount. Type the price and Save." : "A kind has no price in Square, so the iPad asks for an amount for it. Save puts this price on every kind."}</p>` : ""}
          ${it.noAsk ? `<p class="m-warn">The iPad doesn't ask which kind (it rings the first). Save fixes it.</p>` : ""}
          <div class="m-ticks">
            ${it.pos === null ? "" : `<label class="check m-pos"><input type="checkbox" data-pos="${esc(it.id)}" data-was="${it.pos ? 1 : 0}"${it.pos ? " checked" : ""}><span>On the POS</span></label>`}
            <label class="check m-pos m-treat"><input type="checkbox" data-treat data-was="${it.treat ? 1 : 0}"${it.treat ? " checked" : ""}><span>A treat <small>under Treats on the signs</small></span></label>
          </div>
          <div class="m-kinds" data-kinds="${esc(it.id)}">
            <p class="m-kind-head"><span>Kind</span><span>Left</span></p>
            ${it.kinds.map((k) => kindHtml(k, it)).join("")}
            <div class="m-add m-add-kind"><input type="text" placeholder="New kind, e.g. Turtle" maxlength="60" aria-label="New kind of ${esc(it.name)}"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="Left" aria-label="How many of the new kind"><button type="button" data-add-kind>Add</button></div>
          </div>
          ${it.lists.map((l) => `<div class="m-list" data-list="${esc(l.id)}">
            <p class="m-list-name">${esc(l.name)}</p>
            <div class="m-opts">${l.options.map(optHtml).join("")}</div>
            <div class="m-add"><input type="text" placeholder="New option, e.g. Strawberry" maxlength="60" aria-label="New option for ${esc(l.name)}"><button type="button" data-add>Add</button></div>
          </div>`).join("")}
        </div>
      </section>`;
    screen({ title: "Desserts", back: true,
      body: `<p class="m-note"><b>Left</b> is how many are in the case. Square counts it down as they sell, at the till and online,
        and shows a kind sold out online at 0. Leave it blank not to count one.
        <b>Cookies:</b> set them to 0 at the end of the day so DoorDash can't sell them overnight; the report keeps what was really left over, and in the morning each kind shows it under its name, to add to what's baked.
        <b>Remove</b> a kind once it's gone for good; <b>Add</b> a new one at the same price, or make a <b>new dessert</b> at the bottom for another price.
        Unticked options are hidden from online ordering. A new photo goes to Square straight away.
        <b>On the sign</b> is a kind's name on the dessert signs (blank, the sign makes one); <b>Description</b> is what online ordering shows under the dessert. <b>A treat</b> lists it under Treats at the bottom of the dessert signs.
        Untick <b>On the POS</b> to take a dessert off the iPad's Desserts tab without deleting it: its count, photo and kinds stay, and one tick puts it back. <b>Price</b> goes on every kind of that dessert.</p>
        <form id="m-desserts" novalidate>${r.items.filter((it) => it.pos !== false).map(itemHtml).join("")}
          ${r.items.some((it) => it.pos === false) ? `<h3 class="m-off-head">Off the POS <small>tick On the POS to put one back, at the end of the Desserts tab</small></h3>
          ${r.items.filter((it) => it.pos === false).map(itemHtml).join("")}` : ""}</form>
        <section class="m-card m-new-dessert">
          <h3>New dessert</h3>
          <p class="m-note">At its own price, in Desserts in Square, on the same iPad screens and online. It goes in straight away.</p>
          <div class="m-new-fields">
            <label class="m-field">Name<input type="text" id="nd-name" maxlength="60" placeholder="e.g. Brownie"></label>
            <label class="m-field">Price<span class="m-money">$<input type="text" id="nd-price" inputmode="decimal" maxlength="5" placeholder="3.00"></span></label>
            <label class="m-field">Left<input type="text" id="nd-count" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="–"></label>
          </div>
          <button type="button" class="m-new-btn" id="nd-add">Add to Square</button>
        </section>`,
      buttons: [{ label: "Save to Square", submit: "m-desserts", kind: "primary" }] });
    const form = document.getElementById("m-desserts");
    document.getElementById("nd-add").addEventListener("click", async () => {
      const val = (id) => document.getElementById(id).value.trim();
      if (!val("nd-name")) return document.getElementById("nd-name").focus();
      if (!/^\$?\d{0,2}(\.\d{1,2})?$/.test(val("nd-price")) || !val("nd-price")) { document.getElementById("nd-price").focus(); return alert("Price is like 3.00."); }
      if (!/^\d{0,3}$/.test(val("nd-count"))) { document.getElementById("nd-count").focus(); return alert("Left is a number, or blank."); }
      const dessert = { pin: Front.pin, name: val("nd-name"), price: val("nd-price"), count: val("nd-count") };
      busy("Desserts", "Adding to Square…");
      const r = await postJson("/api/front-dessert-new", dessert);
      if (!r.ok) return result("Desserts", r);
      openDesserts();
    });
    form.addEventListener("change", (e) => {
      const pos = e.target.closest("[data-pos]");
      if (pos) pos.closest(".m-dessert").classList.toggle("off-pos", !pos.checked);
      const opt = e.target.closest("[data-opt]");
      if (opt) opt.closest(".check").classList.toggle("off", !opt.checked);
      const file = e.target.closest("[data-photo]");
      if (file && file.files[0]) uploadPhoto(file, file.files[0]);
    });
    form.addEventListener("input", (e) => {
      const row = e.target.closest(".m-kind");
      if (row && !e.target.matches("[data-sign]")) row.classList.toggle("out", e.target.value.trim() === "0");
    });
    form.addEventListener("click", (e) => {
      // Remove marks a kind to go on Save; pressed again, it stays.
      const rm = e.target.closest("[data-remove]");
      if (rm) {
        const row = rm.closest(".m-kind");
        const gone = row.classList.toggle("gone");
        rm.textContent = gone ? "Keep" : "Remove";
        row.querySelector("input").disabled = gone;
        return;
      }
      // A new kind goes on the list; it's made in Square on Save.
      if (e.target.closest("[data-add-kind]")) {
        const box = e.target.closest(".m-add-kind");
        const [nameIn, countIn] = box.querySelectorAll("input");
        const name = nameIn.value.replace(/\s+/g, " ").trim();
        if (!name) return nameIn.focus();
        const n = countIn.value.trim();
        const it = { name: box.closest(".m-dessert").dataset.name };
        box.insertAdjacentHTML("beforebegin", `<div class="m-kind new${n === "0" ? " out" : ""}" data-new="${esc(name)}">
          <span class="m-kind-name">${esc(name)} <small>(new)</small></span>${countBox(name, n)}<button type="button" data-drop>Remove</button>
          ${signBox(name, it)}</div>`);
        nameIn.value = countIn.value = "";
        return;
      }
      const drop = e.target.closest("[data-drop]");
      if (drop) return drop.closest(".m-kind").remove();
      // Add puts the new option in the list, ticked; it's saved with the rest.
      if (!e.target.closest("[data-add]")) return;
      const box = e.target.closest(".m-list");
      const input = box.querySelector(".m-add input");
      const name = input.value.replace(/\s+/g, " ").trim();
      if (!name) return input.focus();
      box.querySelector(".m-opts").insertAdjacentHTML("beforeend",
        `<label class="check"><input type="checkbox" data-new="${esc(name)}" checked><span>${esc(name)} <small>(new)</small></span></label>`);
      input.value = "";
    });
    form.addEventListener("keydown", (e) => {
      const add = e.key === "Enter" && e.target.closest(".m-add");
      if (add) { e.preventDefault(); add.querySelector("button").click(); }
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const count = (row) => row.querySelector("input").value.trim();
      const bad = [...form.querySelectorAll(".m-kind:not(.gone)")].find((row) => !/^\d{0,3}$/.test(count(row)));
      if (bad) { bad.querySelector("input").focus(); return alert("Left is a number, or blank."); }
      const badPrice = [...form.querySelectorAll("[data-price]")].find((x) => !/^\$?(\d{1,2}(\.\d{1,2})?)?$/.test(x.value.trim()));
      if (badPrice) { badPrice.focus(); return alert("Price is like 3.50."); }
      const priceIn = (box) => box.closest(".m-dessert").querySelector("[data-price]");
      const descIn = (box) => box.closest(".m-dessert").querySelector("[data-desc]");
      const kinds = [...form.querySelectorAll("[data-kinds]")].map((box) => ({
        item: box.dataset.kinds,
        counts: [...box.querySelectorAll(".m-kind[data-kind]:not(.gone)")]
          .filter((row) => count(row) !== row.dataset.was)
          .map((row) => ({ id: row.dataset.kind, count: count(row) })),
        remove: [...box.querySelectorAll(".m-kind.gone")].map((row) => row.dataset.kind),
        add: [...box.querySelectorAll(".m-kind[data-new]")].map((row) => ({ name: row.dataset.new, count: count(row) })),
        ...(priceIn(box).value.trim() !== priceIn(box).dataset.was ? { price: priceIn(box).value.trim() } : {}),
        ...(descIn(box).value.replace(/\s+/g, " ").trim() !== descIn(box).dataset.was ? { description: descIn(box).value } : {}),
      }));
      // The sign names changed, by the dessert's and the kind's names.
      const signNames = [...form.querySelectorAll(".m-kind:not(.gone) [data-sign]")]
        .filter((x) => x.value.trim() !== x.dataset.was)
        .map((x) => ({ item: x.closest(".m-dessert").dataset.name, kind: x.dataset.kindName, name: x.value.trim() }));
      const lists = [...form.querySelectorAll("[data-list]")].map((l) => ({
        id: l.dataset.list,
        options: [...l.querySelectorAll("[data-opt]")].map((x) => ({ id: x.dataset.opt, off: !x.checked })),
        add: [...l.querySelectorAll("[data-new]:checked")].map((x) => x.dataset.new),
      }));
      const pos = [...form.querySelectorAll("[data-pos]")].filter((x) => (x.checked ? "1" : "0") !== x.dataset.was)
        .map((x) => ({ item: x.dataset.pos, on: x.checked }));
      // Under Treats on the signs (Mitch 2026-12-15), the signs' own.
      const treats = [...form.querySelectorAll("[data-treat]")].filter((x) => (x.checked ? "1" : "0") !== x.dataset.was)
        .map((x) => ({ item: x.closest(".m-dessert").dataset.name, on: x.checked }));
      busy("Desserts", "Saving to Square…");
      result("Desserts", await postJson("/api/front-desserts-save", { pin: Front.pin, kinds, lists, pos, signNames, treats }));
    });
  }

  // A photo from the phone: shrunk to 1600px on the long side and re-drawn
  // as a JPEG here, before it leaves the phone. Re-drawing drops everything
  // but the picture, including the GPS location phones write into photos.
  async function uploadPhoto(input, file) {
    const card = input.closest(".m-photo");
    const msg = card.querySelector(".m-photo-msg");
    msg.hidden = false;
    msg.textContent = "Uploading…";
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL("image/jpeg", 0.85);
      const r = await postJson("/api/front-dessert-photo", { pin: Front.pin, itemId: input.dataset.photo, photo });
      msg.textContent = r.ok ? "✓ Saved" : r.message;
      if (r.ok) {
        const img = card.querySelector("img") || Object.assign(document.createElement("img"), { alt: "" });
        img.src = photo;
        card.querySelector(".m-nophoto")?.replaceWith(img);
      }
    } catch {
      msg.textContent = "Couldn't read that photo. Try another.";
    }
    input.value = "";
  }

  Front.tools.desserts = openDesserts;
  Front.tile({ act: "desserts", title: "Desserts", order: 30, sub: () => "What's in, how many left",
    icon: '<path d="M5 11h14l-1.5 9h-11z"/><path d="M7 11a5 5 0 0 1 10 0"/><path d="M12 6V4"/>' });
})();
