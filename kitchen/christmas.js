// A little Christmas on the kitchen board and the front page (Mitch
// 2026-12-08), the website's lights brought to the screens. Kept out of the
// way of the work: a small string of lights along the bottom of the top bar,
// never over a ticket or a button, the colours still (a colour that changes
// on the board would read as a ticket changing), only a slow soft glow; and
// on the kitchen board a few slow snowflakes, always behind the tickets.
// Look: christmas.css.
//
// From December 25 the kitchen board turns to New Year's (Mitch 2026-12-28):
// a midnight ground, gold and silver lights, and a few fireworks in the top
// bar, behind its words, when an order arrives (Xmas.fireworks). Only a page
// whose script tag has data-new-year; the front page keeps its lights.
//
// Shown from December 1 to January 1 on Central time, the website's dates
// (site.json -> seasonal.christmas: keep the two in step), so it comes down
// by itself. ?xmas in the address shows it out of season, ?newyear the New Year's look. Each screen can
// turn it off for itself (the board's Settings & help, the front's
// Settings); the script tag's data-off-key names where that is kept.
//
// The rest of the year the kitchen board shows the weather (Mitch
// 2026-12-28): the same snow while it's snowing outside, a light rain while
// it's raining, nothing otherwise. The board passes on what lib/weather.js
// found (Xmas.setWeather). The holidays come first: in season the weather
// waits. Its own switch in Settings & help. ?snow or ?rain in the address
// shows it at any time.
//
// The page marks where things go: [data-xmas-lights] gets the string,
// [data-xmas-snow] the snow, [data-xmas-rain] the rain,
// [data-xmas-fireworks] the fireworks. Decoration only: aria-hidden, no clicks.
(() => {
  const FROM = "12-01", TO = "01-01";
  const NEW_YEAR_FROM = "12-25"; // to TO
  const me = document.currentScript;
  const offKey = (me && me.dataset.offKey) || "xmas-off";
  const forcedXmas = /[?&]xmas\b/.test(location.search);
  const forcedNewYear = /[?&]newyear\b/.test(location.search);
  const forced = forcedXmas || forcedNewYear;
  const forcedWeather = (location.search.match(/[?&](snow|rain)\b/) || [])[1] || null;
  const WEATHER_OFF_KEY = "kb-weather-off";
  const hasNewYear = !!me && "newYear" in me.dataset;

  const within = (from, to) => {
    const md = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }).slice(5);
    return from <= to ? md >= from && md <= to : md >= from || md <= to;
  };
  const inSeason = () => !forcedWeather && within(FROM, TO);
  const isNewYear = () => hasNewYear && (forcedNewYear || (!forcedXmas && within(NEW_YEAR_FROM, TO)));
  const isOff = (key) => { try { return localStorage.getItem(key) === "1"; } catch { return false; } };
  const setOff = (key, off) => { try { off ? localStorage.setItem(key, "1") : localStorage.removeItem(key); } catch {} };
  const turnedOff = () => isOff(offKey);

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
  // A few flakes, slow: [left %, size rem, opacity, fall s, delay s, sway s].
  const FLAKES = [[5,0.55,0.5,24,-3,5],[14,0.4,0.45,19,-11,4],[23,0.5,0.5,27,-19,6],[33,0.65,0.45,30,-7,5],[44,0.4,0.4,21,-14,4],[55,0.5,0.45,26,-2,6],[64,0.6,0.45,28,-16,5],[73,0.4,0.4,20,-9,4],[82,0.55,0.5,25,-21,6],[93,0.45,0.45,29,-5,5],
    [2,0.4,0.4,23,-17,5],[10,0.65,0.45,29,-24,6],[19,0.45,0.45,22,-1,4],[28,0.4,0.4,25,-12,5],[38,0.55,0.5,27,-22,6],[49,0.6,0.45,29,-10,5],[60,0.4,0.4,22,-6,4],[69,0.5,0.45,24,-20,5],[78,0.65,0.45,30,-13,6],[88,0.4,0.4,21,-18,4],[97,0.55,0.5,26,-8,5]];
  function snow(el) {
    if (el.dataset.xmasDone) return;
    el.dataset.xmasDone = "1";
    el.innerHTML = FLAKES.map(([l, s, o, f, d, w]) => `<span class="xk-flake" style="left:${l}%;--s:${s}rem;--o:${o};--fall:${f}s;--delay:${d}s;--sway:${w}s"></span>`).join("");
    el.setAttribute("aria-hidden", "true");
  }

  // Rain: thin streaks, faint, [left %, length rem, opacity, fall s, delay s],
  // spread by fixed steps so no two fall together.
  const DROPS = Array.from({ length: 36 }, (_, i) => [(i * 37) % 101, 1.1 + (i % 4) * 0.3, 0.2 + (i % 3) * 0.06, 1.5 + (i % 5) * 0.17, -((i * 0.61) % 2.2)]);
  function rain(el) {
    if (el.dataset.xmasDone) return;
    el.dataset.xmasDone = "1";
    el.innerHTML = DROPS.map(([l, s, o, f, d]) => `<span class="xk-drop" style="left:${l}%;--s:${s.toFixed(1)}rem;--o:${o.toFixed(2)};--fall:${f.toFixed(2)}s;--delay:${d.toFixed(2)}s"></span>`).join("");
    el.setAttribute("aria-hidden", "true");
  }

  // Fireworks: [left %, top %, size rem, delay s, colour]. In the bar's two
  // empty stretches, either side of the clock, and clipped to the bar.
  const BURSTS = [[22,48,5.5,0,0],[72,42,5,0.25,1],[34,40,4.2,0.6,2],[64,55,5.8,0.9,3],[27,60,4.2,1.25,1],[40,52,5.4,1.6,0],[79,48,5.2,1.85,2],[28,45,5.8,2.3,3],[68,45,5.6,2.6,0]];
  const SPARKS = ["#F5D77A", "#FAF7F2", "#8ED9D4", "#F29AB0"];
  const RAYS = Array.from({ length: 14 }, (_, i) => {
    const far = i % 2 ? 33 : 45;
    return `<g transform="rotate(${(i * 360) / 14})"><path d="M0 -13V${-(far - 7)}"/><circle cy="${-far}" r="2.6"/></g>`;
  }).join("");
  let clearing = 0;
  // Called by the board as an order arrives; nothing outside New Year's.
  function fireworks() {
    if (!document.documentElement.classList.contains("is-newyear")) return;
    const els = document.querySelectorAll("[data-xmas-fireworks]");
    els.forEach((el) => {
      el.setAttribute("aria-hidden", "true");
      el.innerHTML = BURSTS.map(([l, t, s, d, c]) => `<svg class="xk-burst" viewBox="-50 -50 100 100" style="left:${l}%;top:${t}%;--s:${s}rem;--delay:${d}s;color:${SPARKS[c]}">${RAYS}</svg>`).join("");
    });
    clearTimeout(clearing);
    clearing = setTimeout(() => els.forEach((el) => { el.innerHTML = ""; }), 5000);
  }

  let weather = null; // "snow", "rain" or null, as the board last heard
  function apply() {
    const on = (inSeason() || forced) && !turnedOff();
    document.documentElement.classList.toggle("is-xmas", on);
    document.documentElement.classList.toggle("is-newyear", on && isNewYear());
    const outside = inSeason() || forced || isOff(WEATHER_OFF_KEY) ? null : forcedWeather || weather;
    document.documentElement.classList.toggle("is-snowing", outside === "snow");
    document.documentElement.classList.toggle("is-raining", outside === "rain");
    if (on) document.querySelectorAll("[data-xmas-lights]").forEach(lights);
    if (on || outside === "snow") document.querySelectorAll("[data-xmas-snow]").forEach(snow);
    if (outside === "rain") document.querySelectorAll("[data-xmas-rain]").forEach(rain);
  }

  window.Xmas = {
    fireworks,
    get newYear() { return isNewYear(); },
    // In season (or ?xmas): whether the screens' settings offer the switch.
    get season() { return inSeason() || forced; },
    get enabled() { return !turnedOff(); },
    setEnabled(v) {
      setOff(offKey, !v);
      apply();
    },
    // Called by the board on every update: "snow", "rain" or null.
    setWeather(kind) {
      if ((kind || null) === weather) return;
      weather = kind || null;
      apply();
    },
    get weatherEnabled() { return !isOff(WEATHER_OFF_KEY); },
    setWeatherEnabled(v) {
      setOff(WEATHER_OFF_KEY, !v);
      apply();
    },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
  // The board runs for days: comes down on January 2 without a reload.
  setInterval(apply, 30 * 6e4);
})();
