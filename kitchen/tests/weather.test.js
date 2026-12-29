// The kitchen board's snow and rain (lib/weather.js), on made-up reports in
// the National Weather Service's shape.
const { test, afterEach } = require("node:test");
const assert = require("node:assert");
const board = require("./board");
const { live } = require("../lib/live");
const { falling, checkWeather, weatherNow } = require("../lib/weather");

const w = (weather, more = {}) => ({ intensity: "light", modifier: null, weather, rawString: "", inVicinity: false, ...more });
const report = (...presentWeather) => ({ rawMessage: "", textDescription: "Something", presentWeather });
const raw = (rawMessage) => ({ rawMessage, textDescription: "", presentWeather: [] });

const realFetch = global.fetch;
afterEach(() => { global.fetch = realFetch; live.weather = null; });
// Answers per station: { KMCI: a report or several, newest first, or a status number }.
const answers = (byStation) => {
  global.fetch = async (url) => {
    const a = byStation[url.match(/stations\/(\w+)\/observations/)[1]];
    return typeof a === "number" ? { ok: false, status: a } : { ok: true, json: async () => ({ features: [].concat(a).map((properties) => ({ properties })) }) };
  };
};

test("weather: only what is falling here shows", () => {
  assert.equal(falling(report(w("snow"))), "snow");
  assert.equal(falling(report(w("drizzle"))), "rain");
  assert.equal(falling(report(w("rain"), w("snow"))), "snow", "a mix is snow");
  assert.equal(falling(report()), null, "cloudy or clear");
  assert.equal(falling(report(w("fog_mist"))), null);
  assert.equal(falling(report(w("snow", { modifier: "blowing" }))), null, "off the ground");
  assert.equal(falling(report(w("rain", { inVicinity: true }))), null, "nearby, not here");
  assert.equal(falling({ rawMessage: "", textDescription: "", presentWeather: [] }), undefined, "a blank report says nothing");
});

test("weather: the airport's own text is read first", () => {
  assert.equal(falling(raw("KMCI 282153Z 08004KT 10SM -RA BKN033 OVC044 04/01 A3011 RMK AO2 SNE16 SLP201 PNO $")), "rain", "SNE16 after RMK is snow that ended");
  assert.equal(falling(raw("KMCI 231753Z 01012KT 2SM -SN BR OVC012 M02/M04 A3001 RMK AO2")), "snow");
  assert.equal(falling(raw("KMCI 231753Z 01012KT 2SM -RASN OVC012 01/M01 A3001")), "snow");
  assert.equal(falling(raw("KMCI 231753Z 01012KT 2SM +TSRA OVC012 21/19 A2991")), "rain");
  assert.equal(falling(raw("KMCI 231753Z 01012KT 2SM -FZDZ OVC012 M01/M01 A2991")), "rain");
  assert.equal(falling(raw("KSTJ 281653Z 11005KT 10SM VCSH BLSN OVC060 M04/M06 A3017")), null);
  assert.equal(falling(raw("KMCI 281753Z 07005KT 10SM BKN045 OVC060 05/M04 A3014 RMK AO2 RAB33")), null);
});

test("weather: a blank report is passed over for the one before it", async () => {
  answers({ KMCI: [{ timestamp: board.minutesFromNow(-5), ...raw("") }, { timestamp: board.minutesFromNow(-20), ...raw("KMCI 231753Z 01012KT 2SM -SN OVC012 M02/M04 A3001") }] });
  await checkWeather();
  assert.equal(weatherNow(), "snow");
});

test("weather: the first station with a recent report has the say", async () => {
  answers({ KMCI: { timestamp: board.minutesFromNow(-300), ...report(w("rain")) }, KMKC: { timestamp: board.minutesFromNow(-20), ...report(w("snow")) } });
  await checkWeather();
  assert.equal(weatherNow(), "snow");
  answers({ KMCI: { timestamp: board.minutesFromNow(-5), ...report() }, KMKC: { timestamp: board.minutesFromNow(-5), ...report(w("snow")) } });
  await checkWeather();
  assert.equal(weatherNow(), null);
});

test("weather: the last word stands through a failed check, until it's old", async (t) => {
  t.mock.method(console, "error", () => {});
  answers({ KMCI: { timestamp: board.minutesFromNow(-5), ...report(w("snow")) } });
  await checkWeather();
  answers({ KMCI: 503, KMKC: 503, KSTJ: 503 });
  await checkWeather();
  assert.equal(weatherNow(), "snow");
  assert.equal(weatherNow(Date.now() + 2 * 36e5), null);
});
