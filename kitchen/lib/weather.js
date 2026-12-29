// What is falling outside, for the kitchen board's snow and rain (Mitch
// 2026-12-28): "snow", "rain", or null for anything else (cloudy, clear, or
// no recent word). From the National Weather Service: free, no key, nothing
// sent but the airport's name. Decoration only, so a failure is a line in the
// program's window and a plain board, never a notice on the screen.
const { MOCK, cfg } = require("./config");
const { live } = require("./live");

const CHECK_MINUTES = 10;
// An airport reports about hourly, more often as the weather changes. Older
// than this, a report no longer says what it's doing now.
const OLD_MS = 90 * 6e4;

const SNOW = new Set(["snow", "snow_grains", "snow_pellets", "ice_pellets"]);
const RAIN = new Set(["rain", "drizzle"]);
// Snow the wind picks up off the ground: nothing is falling.
const OFF_GROUND = new Set(["blowing", "low_drifting"]);

// The report as the airport sent it: "KMCI 282153Z 08004KT 10SM -RA OVC044 ...
// RMK ...". Its weather is a group of its own before RMK: -RA, SN, FZRA,
// TSRA, RASN. VC (nearby), BL and DR (off the ground) aren't falling here.
const GROUP = /^[-+]?(?:MI|PR|BC|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP)+)$/;
function fallingRaw(raw) {
  const codes = raw.split(/\sRMK\b/)[0].split(/\s+/).map((g) => (GROUP.exec(g) || [])[1] || "").join(" ");
  if (/SN|SG|PL/.test(codes)) return "snow";
  if (/RA|DZ/.test(codes)) return "rain";
  return null;
}

// One report's "snow", "rain" or null; undefined when it doesn't say, as many
// come through half empty. The airport's own text first: the Weather
// Service's reading of it is often blank when the text has rain or snow in it
// (25 of a week's reports from KMCI, 2026-12-28). Snow wins over rain in a
// mix. What's only seen in the distance (inVicinity) isn't falling here.
function falling(report) {
  if (report.rawMessage) return fallingRaw(report.rawMessage);
  if (!report.textDescription) return undefined;
  const here = (report.presentWeather || []).filter((w) => w && !w.inVicinity && !OFF_GROUND.has(w.modifier));
  if (here.some((w) => SNOW.has(w.weather))) return "snow";
  if (here.some((w) => RAIN.has(w.weather))) return "rain";
  return null;
}

const recent = (at, now) => now - Date.parse(at) < OLD_MS; // false for no time at all

// Its newest report that says anything.
async function latest(station) {
  const res = await fetch(`https://api.weather.gov/stations/${encodeURIComponent(station)}/observations?limit=10`, {
    headers: { "User-Agent": "kitchen-board", Accept: "application/geo+json" }, // they refuse a request without a User-Agent
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`${station} answered ${res.status}`);
  return ((await res.json()).features || []).map((f) => f.properties).find((r) => falling(r) !== undefined);
}

// The first station with a recent report has the say. With none, the last
// word stands until it's old (weatherNow).
let failing = false; // said once, not every ten minutes
async function checkWeather() {
  const problems = [];
  for (const station of cfg.weatherStations) {
    try {
      const report = await latest(station);
      if (!report || !recent(report.timestamp, Date.now())) { problems.push(`${station} has no recent report`); continue; }
      live.weather = { kind: falling(report), at: report.timestamp };
      failing = false;
      return;
    } catch (err) {
      problems.push(err.message);
    }
  }
  if (!failing) console.error(`Weather for the board's snow and rain not read: ${problems.join("; ")}`);
  failing = true;
}

function weatherNow(now = Date.now()) {
  return live.weather && recent(live.weather.at, now) ? live.weather.kind : null;
}

function start() {
  if (MOCK || !cfg.weatherStations.length) return;
  checkWeather();
  setInterval(checkWeather, CHECK_MINUTES * 6e4);
}

module.exports = { start, checkWeather, weatherNow, falling };
