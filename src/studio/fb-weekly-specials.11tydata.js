// The weekly specials post's caption, built from src/_data/specials.json so
// it can never disagree with the image. /studio/downloads/ renders `caption`
// (one string per paragraph) with a Copy button.
//
// Edit the wording here; edit the food in the JSON. The day lines come from
// _lib/specials-caption.js.

const { weekRange, dayLines, latestWeek, withClosed } = require("../_lib/specials-caption.js");
const { dayDecor } = require("../_lib/post-theme.js");

module.exports = {
  eleventyComputed: {
    caption: (data) => {
      const week = latestWeek(data.specials && data.specials.days);
      if (!week.length) return [];

      const { site } = data;
      // "$10", or "$10.50": the usual price of a special (specials.json).
      const dollars = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, "")}`;
      const price = data.specials.price ? dollars(data.specials.price) : "";
      const o = site.opening;
      const hours = `${o.opens.time.replace(":00", "")}${o.opens.meridiem} – ${o.closes.time.replace(":00", "")}${o.closes.meridiem}`;

      // Kept short on purpose (client 2026-10-08): Facebook text is read on a
      // phone, and the details (which drinks, which sides) are explained at
      // the counter. The order link is our own /order (src/order.njk), which
      // forwards to the ordering page, like the printed QR codes: it reads
      // better than the ordering page's own address and survives a change
      // of it. Since 2026-11-07 the caption names no link at all: Facebook
      // caps posts with links unless the Page pays for Meta Verified, and the
      // picture already prints the web address.
      // The sides, every week: what "with choice of side" means, and what
      // can be swapped in on any other special (client 2026-10-09).
      const sides = (data.menu.categories.find((c) => c.id === "sides") || { items: [] })
        .items.find((i) => i.choices);
      const choiceLine = sides
        // Without the row's notOnSpecials (Deli Salad of the Day, Mitch
        // 2026-11-30), as the specialSwaps filter gives the picture and signs.
        ? `Sides (pick one on a choice-of-side day, or swap for the sides on any special): ${sides.choices.filter((c) => !(sides.notOnSpecials || []).some((n) => String(n).toLowerCase() === String(c).toLowerCase())).join(", ")}${data.specials.soupSide ? ", or a cup of the day's soup" : ""}` : null;

      return [
        // The town up front: Facebook shows the post well beyond Leavenworth.
        `Lunch specials at The Café in ${site.address.locality}, ${site.address.region}, ${weekRange(week)}. From 11am${price ? `, ${price} each` : ""}${data.specials.includesDrink ? ", with a drink" : ""}.${week.some((d) => d.soup) ? " Soups are sold separately." : ""}`,
        // A day that costs something else says so on its own line.
        // A closed day (site.json closedDays) gets its own "Closed for" line.
        // Each day carries its soup too (dayLines): one list of days.
        // A day's note from postThemes.json `days` ("The Cold Moon is full
        // tonight") after its line, as the picture has it under the plate.
        ...((rows) => dayLines(rows).map((line, i) => (rows[i].price && rows[i].price !== data.specials.price ? `${line} (${dollars(rows[i].price)})` : line))
          .map((line, i) => { const n = (dayDecor(rows[i].date, data.postThemes) || {}).note; return n ? `${line} · ${n}` : line; }))(withClosed(week, site.closedDays)),
        ...[choiceLine].filter(Boolean),
        [
          `${site.address.street}, ${site.address.locality}, ${site.address.region}`,
          `Open ${o.hoursDays}, ${hours}`,
          site.phoneOrders ? `Call ${site.phone} to order ahead` : null,
          site.ordering.url ? "Order online through our website" : null,
        ].filter(Boolean).join(" · "),
      ];
    },
  },
};
