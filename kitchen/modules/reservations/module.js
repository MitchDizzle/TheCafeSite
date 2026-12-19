// Manage -> Reservations as a board module (lib/modules.js): the book and its
// sync with the cafe's Google script (reservations.js), the Manage tile and
// screen and the tables band at the top of the front page (front.js,
// front.css), and the card on Today's report (today.js, today.css).
const rv = require("./reservations");
const { reply } = require("../../lib/modules");

// Manage -> Reservations, behind the PIN. A change that emails the customer
// waits for Google, so the front can say whether it went.
async function change(body, url) {
  try {
    const done = url.pathname === "/api/front-reservation-save"
      ? await rv.saveReservation(body.reservation || {}, !!body.email)
      : { message: await rv.actOn(String(body.id || ""), String(body.act || ""), !!body.email) };
    return { ok: true, ...done, ...rv.manageView() };
  } catch (err) {
    console.error(`Reservations: ${err.message}`);
    return { ok: false, message: err.plain ? err.message : `Didn't work: ${err.message}` };
  }
}

module.exports = {
  name: "reservations",
  routes: [
    // The book, Google's new requests fetched first. Google gets a few
    // seconds to hand them over; a slow one carries on behind the screen
    // (it's checked every 2 minutes anyway).
    { path: "/api/front-reservations", async handle() {
      try {
        const done = await Promise.race([rv.syncNow().then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))]);
        return { ok: true, ...rv.manageView(), stillChecking: !done };
      } catch (err) {
        console.error(`Reservations: ${err.message}`);
        return { ok: false, message: err.plain ? err.message : `Didn't work: ${err.message}` };
      }
    } },
    // A new or changed reservation; Accept / Decline / Cancel / Seated and the rest.
    { path: "/api/front-reservation-save", handle: change },
    { path: "/api/front-reservation-act", handle: change },
    // Seated, from the band at the top of the front page: no PIN, like
    // Handed off. Anything else about a reservation is in Manage.
    { path: "/api/reservation-seated", pin: false, handle(body) {
      if (typeof body.id !== "string" || !body.id) return reply(400, { error: "id required" });
      rv.markSeated(body.id);
      return require("../../lib/orders").frontSnapshot();
    } },
  ],
  // Today's tables and the next two weeks', with no phone numbers or emails
  // (the front page answers anyone on the wifi): the front's band, the
  // Reservations tile's count and Today's card.
  snapshot: () => rv.screenView(),
  // The printed and emailed report's "Reservations: 3 tables, 20 people".
  report(dates) {
    const set = new Set(dates);
    const list = rv.book.list.filter((r) => set.has(r.date) && (r.status === "booked" || r.status === "seated"));
    return { tables: list.length, people: list.reduce((a, r) => a + (Number(r.party) || 0), 0) };
  },
  start: rv.startReservations,
  checkLine: () => `Reservations: ${rv.reservationsLine()}`,
  // The book has names and phone numbers: copied every night, and to the
  // private GitHub backup too.
  backupFiles: ["reservations.json"],
  offsiteFiles: ["reservations.json"],
};
