// Put today's planned specials into Square, once. Runs at startup, every
// minute after (which is what catches the date turning over), and right
// after the front saves today. A day with nothing planned puts the plain
// size names back, so yesterday's plate never prints on today's tickets;
// that happens only once the plan is in use, so a board that has never had
// one leaves Square alone.
const { localDate } = require("../util");
const { plan, savePlan, RETRY_MINUTES } = require("./plan");
const { dailyItems, saveDaily } = require("./daily");
const { applySides } = require("./sides");
const { applyDescriptions } = require("./descriptions");
const { applyPhotos, applyItemPhotos } = require("./photos");
const { applySalad, isSaladKey } = require("./salad");

let applying = null;
function applyToday() {
  if (!applying) applying = applyTodayOnce().finally(() => { applying = null; });
  return applying;
}

// After a save of today on the front page: every part of today checked
// against Square again, not only the parts whose words changed (Mitch
// 2026-12-10: a photo picked again after a morning that only looked done
// matched what the board had noted, so it never went in). Each part still
// writes only what differs from Square.
async function recheckToday() {
  if (applying) await applying.catch(() => {});
  const today = localDate();
  for (const key of ["applied", "sidesApplied", "descApplied", "photoApplied"]) if (plan[key]) delete plan[key][today];
  return applyToday();
}

async function applyTodayOnce() {
  const today = localDate();
  // A closed day (Mitch 2026-11-18) is put into Square as a day with nothing
  // planned: the plain names, no sides, words or photos of a plate.
  const planned = plan.days[today];
  const day = planned && planned.closed ? null : planned;
  const result = await applySpecials(today, day);
  const sides = await applySides(today, day);
  const words = await applyDescriptions(today, day);
  const photos = await applyPhotos(today, day);
  await applyItemPhotos();
  // What the front is told after saving today: the specials, or else the
  // sides, the descriptions, the photos.
  return [result, sides, words, photos].find((r) => r && r.error) || result;
}

async function applySpecials(today, day) {
  const sig = day ? JSON.stringify(day.items) : "clear";
  const last = plan.applied[today];
  if (last && last.sig === sig && (last.at || Date.now() - Date.parse(last.failedAt) < RETRY_MINUTES * 6e4)) return last;
  if (!day && !Object.values(plan.applied).some((a) => a.at && a.sig !== "clear")) return null;
  try {
    const current = await dailyItems();
    const changes = [];
    for (const it of current) {
      if (it.missing) continue;
      // The deli salad stays from day to day (Mitch 2026-12-14): only a
      // box saved for it changes it, even on a day with nothing planned.
      const want = day ? day.items[it.key] : isSaladKey(it.key) ? null : { today: "", prices: {} };
      if (!want) continue; // not planned today: left as it is
      changes.push({
        id: it.id,
        // Only a price planned and no name: the name in Square stays.
        today: day ? want.today || undefined : "",
        // A planned price, or the price Square has now ("" is priced at the till).
        variations: it.variations.map((v) => ({ id: v.id, price: (want.prices || {})[v.size] || v.price })),
      });
    }
    const saved = await saveDaily(changes, "the week's plan");
    // Sold out or not, by what the deli salad is now.
    await applySalad();
    plan.applied[today] = { sig, at: new Date().toISOString() };
    console.log(day
      ? `Today's specials put in Square from the plan (${new Date().toLocaleTimeString()}): ${saved.join(", ") || "already there"}.`
      : `Nothing planned for today: the specials' names are back to plain (${new Date().toLocaleTimeString()}).`);
  } catch (err) {
    if (!last || last.error !== err.message) console.error(`Today's specials from the plan: ${err.message}`);
    plan.applied[today] = { sig, failedAt: new Date().toISOString(), error: err.message };
  }
  savePlan();
  return plan.applied[today];
}

module.exports = { applyToday, recheckToday };
