// The eGift cards post's caption, from site.json, so the hours and address
// match the picture. /studio/downloads/ renders `caption` (one string per
// paragraph) with a Copy button.

const hoursOf = (o) => `${o.opens.time.replace(":00", "")}${o.opens.meridiem} – ${o.closes.time.replace(":00", "")}${o.closes.meridiem}`;

module.exports = {
  eleventyComputed: {
    caption: (data) => {
      const { site } = data;
      return [
        `Gift cards for The Café in ${site.address.locality}, ${site.address.region} can now be bought online. Pick an amount, and the eGift card is emailed to you, ready to wrap up or slip into a gift exchange, or straight to them if you'd rather. Redeem it at checkout, or add it to your digital wallet to tap to pay.`,
        "Easy for Christmas, a birthday or a thank-you, and no trip out to buy it.",
        // The one link (Mitch 2026-12-08): Facebook caps posts with links
        // unless the Page pays for Meta Verified, and he spends one here.
        `Buy one here: https://${site.social.website}/giftcard`,
        [
          `${site.address.street}, ${site.address.locality}, ${site.address.region}`,
          `Open ${site.opening.hoursDays}, ${hoursOf(site.opening)}`,
        ].join(" · "),
      ];
    },
  },
};
