// A little Christmas on the kitchen board and the front page (Mitch
// 2026-12-08), the website's lights brought to the screens. Kept out of the
// way of the work: a small string of lights along the bottom of the top bar,
// never over a ticket or a button, the colours still (a colour that changes
// on the board would read as a ticket changing), only a slow soft glow; and
// on the kitchen board a few slow snowflakes while it has no orders, gone
// the moment one arrives. Look: christmas.css.
//
// Shown from December 1 to January 1 on Central time, the website's dates
// (site.json -> seasonal.christmas: keep the two in step), so it comes down
// by itself. ?xmas in the address shows it out of season. Each screen can
// turn it off for itself (the board's Settings & help, the front's
// Settings); the script tag's data-off-key names where that is kept.
//
// The page marks where things go: [data-xmas-lights] gets the string,
// [data-xmas-snow] the snow. Decoration only: aria-hidden, no clicks.
(() => {
  const FROM = "12-01", TO = "01-01";
  const me = document.currentScript;
  const offKey = (me && me.dataset.offKey) || "xmas-off";
  const forced = /[?&]xmas\b/.test(location.search);

  const inSeason = () => {
    const md = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }).slice(5);
    return FROM <= TO ? md >= FROM && md <= TO : md >= FROM || md <= TO;
  };
  const turnedOff = () => { try { return localStorage.getItem(offKey) === "1"; } catch { return false; } };

  const COLOURS = ["#E0473B", "#F0C64E", "#3FAE6A", "#5BB8D4"];
  let n = 0;
  function lights(el) {
    if (el.dataset.xmasDone) return;
    el.dataset.xmasDone = "1";
    const id = `xk-shade-${n++}`;
    // Enough bulbs for a wide screen; the string is cut at the edge.
    let bulbs = "";
    for (let i = 0; i < 70; i++) {
      bulbs += `<span class="xk-bulb" style="color:${COLOURS[i % 4]};--i:${i};--tilt:${((i % 4) - 1.5) * 5}deg"><span class="xk-glow"></span><svg viewBox="-10 0 20 32"><rect x="-3.5" y="0" width="7" height="8" rx="1.5" fill="#1C3326"/><path d="M0 7 C-7 10 -8 22 0 30 C8 22 7 10 0 7Z" fill="currentColor"/><path d="M0 7 C-7 10 -8 22 0 30 C8 22 7 10 0 7Z" fill="url(#${id})"/><ellipse cx="-2.2" cy="14" rx="1.4" ry="3" fill="#fff" opacity=".8"/></svg></span>`;
    }
    el.innerHTML = `<svg width="0" height="0" style="position:absolute"><defs><radialGradient id="${id}" cx=".5" cy=".5" r=".6" fx=".35" fy=".35"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs></svg><div class="xk-string">${bulbs}</div>`;
    el.setAttribute("aria-hidden", "true");
  }
  // Very few flakes, slow: [left %, size rem, opacity, fall s, delay s, sway s].
  const FLAKES = [[5,0.55,0.5,24,-3,5],[14,0.4,0.45,19,-11,4],[23,0.5,0.5,27,-19,6],[33,0.65,0.45,30,-7,5],[44,0.4,0.4,21,-14,4],[55,0.5,0.45,26,-2,6],[64,0.6,0.45,28,-16,5],[73,0.4,0.4,20,-9,4],[82,0.55,0.5,25,-21,6],[93,0.45,0.45,29,-5,5]];
  function snow(el) {
    if (el.dataset.xmasDone) return;
    el.dataset.xmasDone = "1";
    el.innerHTML = FLAKES.map(([l, s, o, f, d, w]) => `<span class="xk-flake" style="left:${l}%;--s:${s}rem;--o:${o};--fall:${f}s;--delay:${d}s;--sway:${w}s"></span>`).join("");
    el.setAttribute("aria-hidden", "true");
  }

  function apply() {
    const on = (inSeason() || forced) && !turnedOff();
    document.documentElement.classList.toggle("is-xmas", on);
    if (!on) return;
    document.querySelectorAll("[data-xmas-lights]").forEach(lights);
    document.querySelectorAll("[data-xmas-snow]").forEach(snow);
  }

  window.Xmas = {
    // In season (or ?xmas): whether the screens' settings offer the switch.
    get season() { return inSeason() || forced; },
    get enabled() { return !turnedOff(); },
    setEnabled(v) {
      try { v ? localStorage.removeItem(offKey) : localStorage.setItem(offKey, "1"); } catch {}
      apply();
    },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
  // The board runs for days: comes down on January 2 without a reload.
  setInterval(apply, 30 * 6e4);
})();
