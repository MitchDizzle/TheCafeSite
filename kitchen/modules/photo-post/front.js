// Manage -> Photo post: the Facebook dish post, drawn on the phone.
// Loaded by front.html after its own script, which shares its helpers as
// window.Front (see "Manage" there).
(() => {
  const { esc, postJson, screen, busy, result, dialog, listWords } = Front;

  // ---- Photo post: the Facebook dish post (1080 x 1250) drawn on this phone
  // from a photo it just took. Nothing is sent
  // anywhere to make it: the words come from today's plan or Square's menu,
  // anything can be typed over, and the picture is drawn here. The kitchen PC
  // only keeps the photo and the post afterwards, for the website.
  //
  // This is the only dish post now. The website's /studio/ version (fb-dish,
  // the same design in HTML and CSS) was archived on 2026-10-09 and is in
  // archive/site-src/ as a reference. The look: photo in the top 1080 square,
  // the name over a teal fade at the top, and a band under the photo with the
  // words, the wordmark, the phone and the web address.
  // Phone, web address, menu and order links, hours: the website's
  // src/_data/site.json, sent by the kitchen PC when the screen opens
  // (siteDetails in photo-post.js beside it).
  let SITE = null;
  const INK = { cream: "#FAF7F2", teal: "#2C5E70", tealDark: "#1F4552", mint: "#8ED9D4", accent: "#C0392F", coral: "#EB5E64" };
  const SERIF = '"Playfair Display", Georgia, serif';
  const SANS = 'Lato, "Segoe UI", Arial, sans-serif';

  // The post's own fonts, from Google Fonts like the website. Loaded only for
  // this screen (the rest of the page needs nothing from the internet); if
  // they can't load, the picture falls back to Georgia and says so.
  let fontsReady = null;
  function loadFonts() {
    if (fontsReady) return fontsReady;
    fontsReady = new Promise((resolve) => {
      const link = Object.assign(document.createElement("link"), {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@1,400;1,900&family=Lato:wght@400;700&display=block",
      });
      const fail = () => { fontsReady = null; resolve(false); };
      link.onload = () => Promise.all(['italic 900 60px "Playfair Display"', 'italic 400 28px "Playfair Display"', "400 30px Lato", "700 24px Lato"]
        .map((f) => document.fonts.load(f))).then((list) => resolve(list.every((l) => l.length)), fail);
      link.onerror = fail;
      setTimeout(fail, 8000);
      document.head.appendChild(link);
    });
    return fontsReady;
  }

  // The wordmark twice: its coral offset, and the cream letters with the
  // teal outline (the website's .wordmark--light.wordmark--hero).
  let marks = null;
  async function loadMarks() {
    if (marks) return marks;
    const svg = await (await fetch("/front-wordmark.svg")).text();
    const img = (fill, stroke) => new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace('fill="FILL"', `fill="${fill}"`).replace('stroke="STROKE"', `stroke="${stroke}"`));
    });
    marks = await Promise.all([img(INK.coral, INK.coral), img(INK.cream, INK.tealDark)]);
    return marks;
  }

  // Words over as many lines as they need, each no wider than maxW.
  function wrapText(ctx, text, maxW) {
    const lines = [];
    let line = "";
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  // Letter-spaced capitals, centred on x (canvas letterSpacing isn't on
  // every phone yet).
  function spacedText(ctx, text, x, y, spacing) {
    const chars = [...text];
    const w = chars.reduce((sum, c) => sum + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
    let at = x - w / 2;
    ctx.textAlign = "left";
    for (const c of chars) { ctx.fillText(c, at, y); at += ctx.measureText(c).width + spacing; }
  }

  // Where each photo goes in the top square: the whole square for one, two
  // halves side by side with a cream line between for two (two kinds of one
  // item, Mitch 2026-10-27: the regular and chocolate cream puffs).
  const GAP = 8;
  function frames(n) {
    if (n < 2) return [{ x: 0, y: 0, w: 1080, h: 1080 }];
    const w = (1080 - GAP) / 2;
    return [{ x: 0, y: 0, w, h: 1080 }, { x: w + GAP, y: 0, w, h: 1080 }];
  }
  // A photo's scale in its frame: covering it at zoom 1.
  const scaleIn = (s, f) => Math.max(f.w / s.img.width, f.h / s.img.height) * s.zoom;

  function drawPost(canvas, pp) {
    const ctx = canvas.getContext("2d");
    const W = 1080, PHOTO = 1080, BAND = 1088, H = 1250;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = INK.tealDark;
    ctx.fillRect(0, 0, W, H);

    // The photos, each filling its frame, moved and zoomed as dragged.
    if (pp.shots.length) {
      ctx.fillStyle = INK.cream;
      ctx.fillRect(0, 0, PHOTO, PHOTO);
      const fr = frames(pp.shots.length);
      pp.shots.forEach((s, i) => {
        const f = fr[i];
        const sc = scaleIn(s, f);
        const dw = s.img.width * sc, dh = s.img.height * sc;
        const x = f.x + Math.min(0, Math.max(f.w - dw, f.w / 2 - s.cx * dw));
        const y = f.y + Math.min(0, Math.max(f.h - dh, f.h / 2 - s.cy * dh));
        ctx.save();
        ctx.beginPath();
        ctx.rect(f.x, f.y, f.w, f.h);
        ctx.clip();
        ctx.drawImage(s.img, x, y, dw, dh);
        ctx.restore();
      });
      // Each half's own name ("Chocolate") on a teal tab at its foot.
      if (pp.shots.length > 1) {
        pp.shots.forEach((s, i) => {
          const label = (s.label || "").trim();
          if (!label) return;
          const f = fr[i];
          ctx.font = `italic 900 40px ${SERIF}`;
          const tw = Math.min(ctx.measureText(label).width, f.w - 80);
          const bw = tw + 48, bh = 64;
          const bx = f.x + (f.w - bw) / 2, by = f.y + f.h - bh - 36;
          ctx.fillStyle = "rgba(31, 69, 82, 0.9)";
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 32); else ctx.rect(bx, by, bw, bh);
          ctx.fill();
          ctx.fillStyle = INK.cream;
          ctx.textAlign = "center";
          ctx.fillText(label, f.x + f.w / 2, by + 45, f.w - 80);
        });
      }
    } else {
      ctx.fillStyle = INK.teal;
      ctx.fillRect(0, 0, PHOTO, PHOTO);
      ctx.fillStyle = INK.mint;
      ctx.font = `700 44px ${SANS}`;
      ctx.textAlign = "center";
      ctx.fillText("Take or choose a photo", W / 2, 600);
    }

    // The name on one line, sized by the archived fb-dish's rule (Playfair
    // Black Italic runs about 0.56em a letter across the 960px measure), then
    // made smaller only if this phone's fonts still run wider than that.
    const title = pp.title || "Name";
    let size = Math.min(104, Math.floor(960 / (title.length * 0.56)));
    const titleFont = (n) => `italic 900 ${n}px ${SERIF}`;
    ctx.font = titleFont(size);
    while (size > 30 && ctx.measureText(title).width > 960) ctx.font = titleFont((size -= 2));
    const kickerH = 29;
    const titleTop = 38 + kickerH + 6;
    const headH = titleTop + size * 1.08 + 70;
    const fade = ctx.createLinearGradient(0, 0, 0, headH);
    fade.addColorStop(0, "rgba(31, 69, 82, 0.98)");
    fade.addColorStop(0.58, "rgba(31, 69, 82, 0.72)");
    fade.addColorStop(1, "rgba(31, 69, 82, 0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, headH);

    if (pp.kicker) {
      ctx.font = `700 24px ${SANS}`;
      ctx.fillStyle = INK.mint;
      spacedText(ctx, pp.kicker.toUpperCase(), W / 2, 38 + 23, 24 * 0.18);
    }

    // Cream letters, teal outline under them, coral offset: the website's
    // .dish-title (text-stroke 0.07em, drop-shadow 0.03em 0.045em).
    ctx.font = titleFont(size);
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = size * 0.07;
    const base = titleTop + size * 0.84;
    ctx.fillStyle = ctx.strokeStyle = INK.coral;
    ctx.strokeText(title, W / 2 + size * 0.03, base + size * 0.045);
    ctx.fillText(title, W / 2 + size * 0.03, base + size * 0.045);
    ctx.strokeStyle = INK.tealDark;
    ctx.strokeText(title, W / 2, base);
    ctx.fillStyle = INK.cream;
    ctx.fillText(title, W / 2, base);

    // The band: red rule, teal gradient.
    ctx.fillStyle = INK.accent;
    ctx.fillRect(0, PHOTO, W, BAND - PHOTO);
    const band = ctx.createLinearGradient(0, BAND, W, H);
    band.addColorStop(0, INK.tealDark);
    band.addColorStop(1, INK.teal);
    ctx.fillStyle = band;
    ctx.fillRect(0, BAND, W, H - BAND);

    // Right: wordmark (200px across its letters) over the phone and address.
    const markW = 200, unit = markW / 132.5;
    const markH = 40.7 * unit;
    const callLines = [SITE.phone, SITE.website];
    ctx.font = `400 24px ${SANS}`;
    const signW = Math.max(markW, ...callLines.map((l) => ctx.measureText(l).width));
    const signH = markH + 8 + callLines.length * 31;
    const signTop = BAND + (H - BAND - signH) / 2;
    if (marks) {
      const mx = 1020 - markW - 2 * unit;
      ctx.drawImage(marks[0], mx + markW * 0.00626, signTop + markW * 0.00903, 136.5 * unit, markH);
      ctx.drawImage(marks[1], mx, signTop, 136.5 * unit, markH);
    }
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(250, 247, 242, 0.9)";
    callLines.forEach((l, i) => ctx.fillText(l, 1020, signTop + markH + 8 + 24 + i * 31));

    // Left: the words, then "Drink included", centred in the band.
    const infoW = 1020 - 40 - signW - 60;
    let descSize = 30;
    ctx.font = `400 ${descSize}px ${SANS}`;
    let lines = wrapText(ctx, pp.desc || "", infoW);
    if (lines.length > 3) { descSize = 26; ctx.font = `400 ${descSize}px ${SANS}`; lines = wrapText(ctx, pp.desc, infoW).slice(0, 4); }
    const lh = descSize * 1.3;
    const extra = pp.special && pp.drink ? "Drink included" : "";
    const infoH = lines.length * lh + (extra ? 6 + 36 : 0);
    let y = BAND + (H - BAND - infoH) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = INK.cream;
    for (const l of lines) { ctx.fillText(l, 60, y + descSize * 0.95); y += lh; }
    if (extra) {
      ctx.font = `italic 400 28px ${SERIF}`;
      ctx.fillStyle = INK.mint;
      ctx.fillText(extra, 60, y + 6 + 28);
    }
  }

  // The caption: the dish, then one line for when and where. Kept short on
  // purpose (client 2026-10-08): it's read on a phone, and the details are
  // explained at the counter.
  function photoCaption(pp) {
    const desc = (pp.desc || "").trim().replace(/\.$/, "");
    const lines = [];
    if (pp.special) {
      const what = desc ? `${pp.title}, ${desc.charAt(0).toLowerCase()}${desc.slice(1)}` : pp.title;
      lines.push(`Today's special: ${what}.${pp.drink ? " A drink is included." : ""}`);
    } else {
      const price = pp.price != null ? ` ${pp.sizes ? "From " : ""}$${pp.price.toFixed(2)}` : "";
      lines.push(`${pp.title}${desc ? `: ${desc}` : ""}.${price}`);
    }
    // No web links (client 2026-11-07): Facebook caps posts with links
    // unless the Page pays for Meta Verified. The picture has the address.
    lines.push(`Open ${SITE.hours} · Order online or see the menu on our website`);
    return lines.join("\n\n");
  }

  let pp = null; // the post being made: photo, framing and words

  async function openPhoto() {
    busy("Photo post", "Getting ready…");
    const [r, fontsOk] = await Promise.all([
      postJson("/api/front-photo", { pin: Front.pin }),
      loadFonts(),
      loadMarks().catch(() => null),
    ]);
    if (!r.ok) return result("Photo post", r);
    SITE = r.site;
    // shots: one photo, or two side by side. Only the first is kept for the
    // website and Square; the second is in the post only.
    pp = { setup: r, fontsOk, shots: [], adjust: false, keep: true, choice: "", title: "", kicker: "", desc: "", drink: false, special: false, price: null, sizes: false, item: null };
    const t = r.today;
    choosePhotoSubject(t.special ? "special" : t.soup ? "soup" : "other");
    showPhotoEditor();
  }

  // Fill the words from what the photo is of. Anything typed afterwards wins.
  function choosePhotoSubject(choice) {
    const t = pp.setup.today;
    Object.assign(pp, { choice, special: false, drink: false, price: null, sizes: false, item: null });
    if (choice === "special") {
      // The day's words for the photo from Specials, if written; otherwise
      // what the plate comes with.
      Object.assign(pp, { special: true, drink: true, kicker: "Daily Special", title: t.special,
        desc: t.description || (t.anySide ? "With choice of side"
          : t.sides && t.sides.length ? `Served with ${listWords(t.sides.map((x) => x.toLowerCase()))}` : "") });
    } else if (choice === "soup") {
      Object.assign(pp, { special: true, kicker: "Soup of the Day", title: t.soup, desc: "A cup or a bowl, from 11am" });
    } else if (choice === "other") {
      Object.assign(pp, { special: true, drink: true, kicker: "Daily Special", title: "", desc: "" });
    } else {
      const it = pp.setup.items[Number(choice.slice(5))];
      Object.assign(pp, { kicker: it.category || "", title: it.name, desc: it.description.replace(/\.$/, ""), price: it.price, sizes: it.sizes, item: it.name });
    }
  }

  function showPhotoEditor() {
    const t = pp.setup.today;
    const opt = (v, label) => `<option value="${esc(v)}"${pp.choice === v ? " selected" : ""}>${esc(label)}</option>`;
    const groups = new Map();
    pp.setup.items.forEach((it, i) => {
      const g = it.category || "Other";
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(opt(`item:${i}`, it.name));
    });
    const two = pp.shots.length > 1;
    const fileBtn = (i, label) => `<label class="pp-photo-btn">${label}<input type="file" accept="image/*" data-shot="${i}" class="pp-file"></label>`;
    const shotFields = pp.shots.map((s, i) => `<div class="pp-shot">
        ${two ? `<p class="pp-shot-head">${i ? "Right photo" : "Left photo (the one kept for Square and the website)"}</p>
        <label class="m-field">Name on it<input type="text" class="pp-label" data-shot="${i}" value="${esc(s.label)}" maxlength="24" placeholder="${i ? "Chocolate" : "Regular"}"></label>` : ""}
        <label class="m-field pp-adjust-only">${two ? (i ? "Zoom the right photo" : "Zoom the left photo") : "Zoom"}<input type="range" class="pp-zoom" data-shot="${i}" min="1" max="3" step="0.01" value="${s.zoom}"></label>
      </div>`).join("");
    // Moving and zooming is a mode (client 2026-11-07): on a phone the
    // picture fills the screen's width, so if dragging it always moved the
    // photo, and the zoom sliders were always under it, a thumb scrolling
    // down the form kept grabbing one or the other. Until "Move or zoom the
    // photo" is pressed, the picture scrolls the page like the rest of it.
    const adjustBtn = pp.shots.length ? `<button type="button" class="m-btn pp-adjust-btn" id="pp-adjust" aria-pressed="${pp.adjust ? "true" : "false"}">${pp.adjust ? "Done moving" : "Move or zoom the photo"}</button>
        <p class="m-note pp-adjust-only">Drag the picture to move ${two ? "the photo under your finger" : "the photo"}.</p>` : "";
    screen({ title: "Photo post", back: true,
      body: `<div class="pp${pp.adjust ? " pp--adjust" : ""}">
        ${fileBtn(0, pp.shots.length ? (two ? "Change the left photo" : "Take or choose another photo") : "📷 Take or choose a photo")}
        <canvas id="pp-canvas" class="pp-canvas" width="1080" height="1250" aria-label="The post as it will look"></canvas>
        ${adjustBtn}
        ${shotFields}
        ${pp.shots.length === 1 ? fileBtn(1, "＋ Add a second photo, side by side (two kinds)") : ""}
        ${two ? `${fileBtn(1, "Change the right photo")}
        <div class="pp-two-btns"><button type="button" class="m-btn" id="pp-swap">Swap them</button><button type="button" class="m-btn" id="pp-one">Back to one photo</button></div>` : ""}
        ${pp.fontsOk ? "" : `<p class="m-error">The post's fonts didn't load (is the internet down?), so this uses plain ones. Open Photo post again once it's back.</p>`}
        <label class="m-field">What's in the photo
          <select id="pp-what">
            ${t.special ? opt("special", `Today's special: ${t.special}`) : ""}
            ${t.soup ? opt("soup", `Today's soup: ${t.soup}`) : ""}
            ${opt("other", "A special (type its name below)")}
            ${[...groups].map(([g, o]) => `<optgroup label="${esc(g)}">${o.join("")}</optgroup>`).join("")}
          </select></label>
        <label class="m-field">Name<input type="text" id="pp-title" value="${esc(pp.title)}" maxlength="60"></label>
        <label class="m-field">Line above the name<input type="text" id="pp-kicker" value="${esc(pp.kicker)}" maxlength="40"></label>
        <label class="m-field">Words under the photo<textarea id="pp-desc" rows="2" maxlength="200">${esc(pp.desc)}</textarea></label>
        ${pp.special ? `<label class="check"><input type="checkbox" id="pp-drink"${pp.drink ? " checked" : ""}><span>Drink included</span></label>` : ""}
        <label class="check"><input type="checkbox" id="pp-keep"${pp.keep ? " checked" : ""}><span>Keep the photo on the kitchen PC for the website</span></label>
      </div>`,
      buttons: [{ label: "Make the picture", act: "pp-make", kind: "primary" }] });
    const canvas = document.getElementById("pp-canvas");
    let drag = null;
    // While a photo is being dragged, dashed lines through the middle of its
    // frame, so it's plain when the dish is centred. Only on this preview:
    // the finished post is drawn without them.
    const redraw = () => {
      drawPost(canvas, pp);
      if (drag) drawGuides(canvas, frames(pp.shots.length)[drag.i]);
    };
    fitCanvas();
    redraw();
    const box = dialog.querySelector(".pp");
    box.addEventListener("input", (e) => {
      const id = e.target.id;
      if (id === "pp-title") pp.title = e.target.value;
      else if (id === "pp-kicker") pp.kicker = e.target.value;
      else if (id === "pp-desc") pp.desc = e.target.value;
      else if (e.target.classList.contains("pp-zoom")) pp.shots[e.target.dataset.shot].zoom = Number(e.target.value);
      else if (e.target.classList.contains("pp-label")) pp.shots[e.target.dataset.shot].label = e.target.value;
      else return;
      redraw();
    });
    box.addEventListener("change", async (e) => {
      const id = e.target.id;
      if (id === "pp-drink") { pp.drink = e.target.checked; redraw(); }
      else if (id === "pp-keep") pp.keep = e.target.checked;
      else if (id === "pp-what") { choosePhotoSubject(e.target.value); showPhotoEditor(); }
      else if (e.target.classList.contains("pp-file") && e.target.files[0]) {
        const label = e.target.closest("label");
        label.firstChild.textContent = "Reading the photo…";
        try {
          const i = Number(e.target.dataset.shot);
          const shot = await readPhoto(e.target.files[0]);
          shot.label = pp.shots[i] ? pp.shots[i].label : "";
          pp.shots[i] = shot;
          pp.keptPost = null;
          showPhotoEditor();
        } catch {
          label.firstChild.textContent = "Couldn't read that photo. Try another.";
        }
      }
    });
    box.addEventListener("click", (e) => {
      // Toggled in place, not re-drawn, so the panel keeps its scroll.
      if (e.target.id === "pp-adjust") {
        pp.adjust = !pp.adjust;
        box.classList.toggle("pp--adjust", pp.adjust);
        e.target.textContent = pp.adjust ? "Done moving" : "Move or zoom the photo";
        e.target.setAttribute("aria-pressed", pp.adjust ? "true" : "false");
        return;
      }
      if (e.target.id === "pp-swap") pp.shots.reverse();
      else if (e.target.id === "pp-one") pp.shots.length = 1;
      else return;
      pp.keptPost = null;
      showPhotoEditor();
    });
    // Drag to move a photo: the one under the finger, the drag in screen
    // pixels scaled to the canvas (drag is declared above, with redraw).
    canvas.addEventListener("pointerdown", (e) => {
      if (!pp.shots.length || !pp.adjust) return;
      const k = canvas.width / canvas.clientWidth;
      const px = (e.clientX - canvas.getBoundingClientRect().left) * k;
      const fr = frames(pp.shots.length);
      const i = pp.shots.length > 1 && px > fr[1].x ? 1 : 0;
      drag = { i, x: e.clientX, y: e.clientY, cx: pp.shots[i].cx, cy: pp.shots[i].cy };
      canvas.setPointerCapture(e.pointerId);
      redraw();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const k = canvas.width / canvas.clientWidth;
      const s = pp.shots[drag.i];
      const f = frames(pp.shots.length)[drag.i];
      const sc = scaleIn(s, f);
      const clamp = (v, size, frame) => { const half = frame / 2 / (size * sc); return Math.min(1 - half, Math.max(half, v)); };
      s.cx = clamp(drag.cx - ((e.clientX - drag.x) * k) / (s.img.width * sc), s.img.width, f.w);
      s.cy = clamp(drag.cy - ((e.clientY - drag.y) * k) / (s.img.height * sc), s.img.height, f.h);
      redraw();
    });
    const end = () => { if (!drag) return; drag = null; redraw(); };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  }

  // The preview no taller than the panel shows at once, with whatever is
  // above it (the photo button), so the whole post is in view while a photo
  // is moved (Mitch 2026-11-04: it ran off the bottom of the screen).
  function fitCanvas() {
    const canvas = document.getElementById("pp-canvas");
    const body = canvas && canvas.closest(".m-body");
    if (!body) return;
    const cs = getComputedStyle(body);
    const above = canvas.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - parseFloat(cs.paddingTop);
    const room = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - above;
    canvas.style.maxWidth = `${Math.max(200, Math.floor((room * canvas.width) / canvas.height))}px`;
  }
  addEventListener("resize", fitCanvas);

  function drawGuides(canvas, f) {
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 12]);
    for (const [color, offset] of [["rgba(0, 0, 0, 0.55)", 0], ["rgba(255, 255, 255, 0.95)", 15]]) {
      ctx.strokeStyle = color;
      ctx.lineDashOffset = offset;
      ctx.beginPath();
      ctx.moveTo(f.x + f.w / 2, f.y);
      ctx.lineTo(f.x + f.w / 2, f.y + f.h);
      ctx.moveTo(f.x, f.y + f.h / 2);
      ctx.lineTo(f.x + f.w, f.y + f.h / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The photo, turned upright and re-drawn: what's drawn into the post, and
  // the copy kept for the website (2000px, re-drawn, so no GPS location).
  async function readPhoto(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bitmap.width * scale);
    c.height = Math.round(bitmap.height * scale);
    c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
    return { img: c, photo: c.toDataURL("image/jpeg", 0.85), zoom: 1, cx: 0.5, cy: 0.5, label: "" };
  }

  async function makePhotoPost() {
    if (!pp.shots.length) return alert("Take or choose a photo first.");
    if (!pp.title.trim()) return alert("The post needs a name.");
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1250;
    drawPost(canvas, pp);
    let post;
    try {
      post = canvas.toDataURL("image/jpeg", 0.92);
    } catch {
      // An older phone that won't let a drawn SVG out of a canvas: make it
      // again without the wordmark rather than not at all.
      marks = null;
      drawPost(canvas, pp);
      post = canvas.toDataURL("image/jpeg", 0.92);
    }
    const file = `${pp.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-post.jpg`;
    screen({ title: "Photo post", back: true,
      body: `<div class="pp-result">
        <img src="${post}" alt="The finished post">
        <p class="m-note">Press and hold the picture to save it to your photos, or use Download.</p>
        <label class="m-field">Caption<textarea class="pp-caption" id="pp-caption" rows="7">${esc(photoCaption(pp))}</textarea></label>
        <p class="m-note" id="pp-kept">${pp.keep ? "Keeping the photo on the kitchen PC…" : "Not kept on the kitchen PC."}</p>
      </div>`,
      buttons: [{ label: "Change it", act: "pp-edit" }, { label: "Copy caption", act: "pp-copy" }, { label: "Download", act: "pp-download", kind: "primary" }] });
    dialog.querySelector('[data-act="pp-copy"]').addEventListener("click", (e) => {
      // http, so no clipboard API: select the text and copy it the old way.
      const ta = document.getElementById("pp-caption");
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand && document.execCommand("copy");
      e.target.textContent = ok ? "Copied" : "Press and hold to copy";
    });
    dialog.querySelector('[data-act="pp-download"]').addEventListener("click", () => {
      const a = Object.assign(document.createElement("a"), { href: post, download: file });
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
    if (pp.keep && !pp.keptPost) {
      pp.keptPost = post;
      // The first (left) photo only: it's what Square and the website show.
      const r = await postJson("/api/front-photo-save", { pin: Front.pin, photo: pp.shots[0].photo, post,
        meta: { title: pp.title, item: pp.item, special: pp.special, includesDrink: pp.special && pp.drink, description: pp.desc, kicker: pp.kicker } });
      const el = document.getElementById("pp-kept");
      if (el) { el.textContent = r.ok ? `✓ ${r.message}` : r.message; el.className = r.ok ? "m-note" : "m-error"; }
      if (!r.ok) pp.keptPost = null;
    }
  }

  Front.tools.photo = openPhoto;
  Front.tile({ act: "photo", title: "Photo post", order: 50, sub: () => "A dish's Facebook picture",
    icon: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>' });
  Front.acts["pp-edit"] = () => { pp.keptPost = null; showPhotoEditor(); };
  Front.acts["pp-make"] = makePhotoPost;
})();
