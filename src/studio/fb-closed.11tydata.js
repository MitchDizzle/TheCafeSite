// The closed post's caption, built from the same closure as the picture so
// the two can never disagree. /studio/downloads/ renders `caption` (one
// string per paragraph) with a Copy button.
//
// The closure comes from one of two places:
// - `closedDates` (a list) in the front matter: days marked closed in
//   specials.json (typed on the kitchen board), like the letter door sign,
//   with `back` (the next day open) and optional `holiday` and `thanks`
//   overriding the board's reason and message;
// - `closedDate` alone: that day's entry in site.json's closedDays.

const { closedText } = require("../_lib/specials-caption.js");

const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
  timeZone: "UTC", weekday: "long", month: "long", day: "numeric",
});

function closure(data) {
  if (Array.isArray(data.closedDates) && data.closedDates.length) {
    const days = data.closedDates.map((date) =>
      ((data.specials && data.specials.days) || []).find((d) => d.date === date) || { date, closed: true });
    const why = closedText(days[0]).replace(/^Closed( for )?/, "");
    return {
      name: data.holiday || why || "the Holiday",
      dates: data.closedDates,
      back: data.back,
      thanks: data.thanks || days.map((d) => d.message).find(Boolean) || "",
    };
  }
  const c = data.site.closedDays.find((d) => d.date === data.closedDate);
  return { name: c.name, dates: [c.date], back: c.back, thanks: c.thanks || "" };
}

module.exports = {
  eleventyComputed: {
    closure,
    // The first closed day: the week strip (partials/studio/closed-week.njk)
    // is the week around it.
    closedDate: (data) => closure(data).dates[0],
    caption: (data) => {
      const { site } = data;
      const c = closure(data);
      const o = site.opening;
      const opens = `${o.opens.time.replace(":00", "")}${o.opens.meridiem}`;
      const closes = `${o.closes.time.replace(":00", "")}${o.closes.meridiem}`;
      const when = c.dates.map(day).join(" and ");

      return [
        // The holiday first, as on the picture, and the town up front:
        // Facebook shows the post well beyond Leavenworth.
        `Closed for ${c.name}: The Café in ${site.address.locality}, ${site.address.region} will be closed ${when}.`,
        c.dates.length === 1
          ? `Just that one day. We'll be back ${day(c.back)} at ${opens}.`
          : `We're open as usual the rest of the week, and back ${day(c.back)} at ${opens}.`,
        c.thanks,
        // No order link: the post is telling people not to come that day.
        `${site.address.street}, ${site.address.locality}, ${site.address.region} · Open ${o.hoursDays}, ${opens} – ${closes}`,
      ].filter(Boolean);
    },
  },
};
