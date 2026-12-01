// The Pancakes and French Toast post: its photos, prices and caption, from
// menu.json, photos.json, site.json and the piece's own front matter, so the
// picture and the words can't disagree. /studio/downloads/ renders `caption`
// (one string per paragraph) with a Copy button.

const dollars = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, "")}`;

// The menu's row for an item, by its exact name.
const menuItem = (menu, name) => {
  for (const c of menu.categories) {
    const hit = (c.items || []).find((i) => i.name === name);
    if (hit) return hit;
  }
  return null;
};

const hoursOf = (o) => `${o.opens.time.replace(":00", "")}${o.opens.meridiem} – ${o.closes.time.replace(":00", "")}${o.closes.meridiem}`;

module.exports = {
  eleventyComputed: {
    // "Serving until 12pm", from the breakfast category.
    serving: (data) => (data.menu.categories.find((c) => c.id === "breakfast") || {}).serving || "",
    hours: (data) => hoursOf(data.site.opening),

    // Each plate with the newest photo whose item is the menu's own name.
    tiles: (data) => {
      const photos = [...data.photos.photos].sort((a, b) => (a.date < b.date ? 1 : -1));
      return data.plates.map((p) => {
        const row = menuItem(data.menu, p.item);
        const photo = photos.find((ph) => ph.item === p.item);
        return {
          name: p.name,
          line: p.line,
          price: row ? dollars(row.price) : "",
          file: photo ? photo.file : null,
          alt: photo ? photo.alt : "",
        };
      });
    },

    caption: (data) => {
      const { site } = data;
      const price = (name) => {
        const row = menuItem(data.menu, name);
        return row ? dollars(row.price) : "";
      };
      const [pan, toast] = data.plates;
      const serving = (data.menu.categories.find((c) => c.id === "breakfast") || {}).serving || "";
      const same = price(pan.item) === price(toast.item);

      return [
        // The town up front: Facebook shows the post well beyond Leavenworth.
        `New for breakfast at The Café in ${site.address.locality}, ${site.address.region}: ${pan.name}, ${pan.line.toLowerCase()}, and ${toast.name}, ${toast.line.toLowerCase()}${same ? `, ${price(pan.item)} each` : ""}. ${serving ? `${serving.replace(/^Serving/, "Breakfast is served")}.` : ""}`.trim(),
        // One short sentence each, as written in the picture (lower-casing
        // them to join with semicolons breaks names like Strawberry Vinaigrette).
        `Also new on the menu. ${data.alsoNew.join(". ")}.`,
        // No web links (client 2026-11-07): Facebook caps posts with links
        // unless the Page pays for Meta Verified; the picture has the address.
        [
          `${site.address.street}, ${site.address.locality}, ${site.address.region}`,
          `Open ${site.opening.hoursDays}, ${hoursOf(site.opening)}`,
          site.phoneOrders ? `Call ${site.phone} to order ahead` : null,
          site.ordering.url ? "Order online through our website" : null,
        ].filter(Boolean).join(" · "),
      ];
    },
  },
};
