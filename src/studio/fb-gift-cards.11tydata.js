// The eGift cards post's caption, from site.json, so the hours and address
// match the picture. /studio/downloads/ renders `caption` (one string per
// paragraph) with a Copy button.

const hoursOf = (o) => `${o.opens.time.replace(":00", "")}${o.opens.meridiem} – ${o.closes.time.replace(":00", "")}${o.closes.meridiem}`;

module.exports = {
  eleventyComputed: {
    caption: (data) => {
      const { site } = data;
      return [
        `Gift cards for The Café in ${site.address.locality}, ${site.address.region} can now be bought online. Pick an amount, and the eGift card is sent straight to their email, ready to spend at the counter.`,
        "Easy for Christmas, a birthday or a thank-you, and no trip out to buy it.",
        // No web links (client 2026-11-07): Facebook caps posts with links
        // unless the Page pays for Meta Verified; the picture has the address.
        "Find Gift cards on our website, on the Menu page or at the bottom of any page.",
        [
          `${site.address.street}, ${site.address.locality}, ${site.address.region}`,
          `Open ${site.opening.hoursDays}, ${hoursOf(site.opening)}`,
        ].join(" · "),
      ];
    },
  },
};
