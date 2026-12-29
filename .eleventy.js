const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

module.exports = function (eleventyConfig) {
  // Passthrough copies. Everything under assets/ ships as-is.
  // The /studio/ board's auto-archive (src/_lib/studio-archive.js): a
  // piece that hasn't changed for two weeks, and isn't pinned, is not built,
  // exported or uploaded; the board lists it under Archive instead. Worked
  // out once, when the build (or `npm start`) begins.
  const studio = require("./src/_lib/studio-archive.js")(__dirname);
  for (const file of studio.ignore) eleventyConfig.ignores.add(file);
  // Claude's notes for each area (src/CLAUDE.md, src/_data/CLAUDE.md, …)
  // are Markdown, which Eleventy would otherwise build into pages.
  eleventyConfig.ignores.add("src/**/CLAUDE.md");
  eleventyConfig.addGlobalData("studioPieces", studio.pieces);
  eleventyConfig.addGlobalData("studioArchive", studio.archive);
  eleventyConfig.addGlobalData("studioArchiveDays", studio.days);

  eleventyConfig.addPassthroughCopy("src/assets");

  // Order Up is kept in parts in game/ (the code in game/js, the look in
  // game/css, the drawings in game/art) and put together here, before every
  // build, into the files /play uses (play.js, play.css and the sprite and
  // storefront partials; gitignored). Under `npm start` a change to a part
  // rebuilds it. game/build.js says what it does.
  const game = require("./game/build.js");
  game.build();
  eleventyConfig.on("eleventy.before", () => { game.build(); });
  for (const dir of Object.values(game.SRC)) eleventyConfig.addWatchTarget(`./${dir}`);

  // Dotfiles and root-level statics need explicit mappings — Eleventy will
  // not pick .htaccess up from a directory glob, and .svg/.txt/.xml are not
  // template formats so they are otherwise ignored entirely.
  eleventyConfig.addPassthroughCopy({ "src/.htaccess": ".htaccess" });

  // The studio drop folder. Eleventy ignores non-template formats, so a PDF
  // or PNG left in src/studio/files/ would never reach _site without this.
  // src/_data/studioFiles.js reads the same folder to build the board.
  eleventyConfig.addPassthroughCopy("src/studio/files");

  eleventyConfig.addPassthroughCopy("src/favicon.svg");
  // Order Up's home-screen install: its manifest and a do-nothing service worker.
  eleventyConfig.addPassthroughCopy("src/order-up.webmanifest");
  eleventyConfig.addPassthroughCopy("src/music.webmanifest");
  eleventyConfig.addPassthroughCopy("src/ou-sw.js");
  eleventyConfig.addPassthroughCopy("src/robots.txt");
  eleventyConfig.addPassthroughCopy("src/sitemap.xml");

  // Cache busting.
  //
  // .htaccess caches CSS and JS for 7 days, so without a changing URL a
  // deployed style change is invisible to anyone who has already visited.
  // The hash is content-based, so rebuilding an unchanged file leaves its
  // URL alone and the cache stays warm.
  const hashCache = new Map();
  eleventyConfig.addFilter("bust", (url) => {
    if (!url || typeof url !== "string") return url;
    if (hashCache.has(url)) return hashCache.get(url);

    const file = path.join(__dirname, "src", url.replace(/^\//, ""));
    let out = url;
    try {
      const hash = crypto
        .createHash("sha1")
        .update(fs.readFileSync(file))
        .digest("hex")
        .slice(0, 8);
      out = `${url}?v=${hash}`;
    } catch (err) {
      // Missing file: ship the plain URL rather than failing the build.
      console.warn(`[bust] could not hash ${file}`);
    }
    hashCache.set(url, out);
    return out;
  });

  // Format a plain number as US currency for menu pricing — 9 -> "$9.00".
  eleventyConfig.addFilter("money", (n) => `$${Number(n).toFixed(2)}`);

  // Words for a YYYY-MM-DD date — "2026-10-05" | dayDate("long") ->
  // "Monday, October 5". Read as a calendar date in UTC on purpose: parsed in
  // the build machine's local zone, midnight on the 5th can land on the 4th
  // and every specials label would be a day early. Formats: "weekday"
  // (Monday), "short" (Mon), "monthDay" (October 5), "long" (both),
  // "medium" (Monday, Oct 5: the closed-days line, where room is short).
  const DAY_FORMATS = {
    medium: { weekday: "long", month: "short", day: "numeric" },
    weekday: { weekday: "long" },
    short: { weekday: "short" },
    monthDay: { month: "long", day: "numeric" },
    long: { weekday: "long", month: "long", day: "numeric" },
  };
  eleventyConfig.addFilter("dayDate", (iso, format = "long") =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
      timeZone: "UTC",
      ...DAY_FORMATS[format],
    })
  );

  // The newest week of specials.json's `days`, for the printed and posted
  // pieces: `specials.days | latestWeek`. See _lib/specials-caption.js.
  // A Deli Salads row's choices as the specials offer them: without the ones
  // in its notOnSpecials (none now; Deli Salad of the Day 2026-11-30 to 2026-12-09).
  eleventyConfig.addFilter("specialSwaps", (row) => {
    if (!row || !Array.isArray(row.choices)) return [];
    const skip = new Set((row.notOnSpecials || []).map((c) => String(c).toLowerCase()));
    // alsoOnSpecials: sides sold on their own rows that are swaps too
    // (Fruit Side and Chips, Mitch 2026-12-10).
    return [...row.choices, ...(row.alsoOnSpecials || [])].filter((c) => !skip.has(String(c).toLowerCase()));
  });
  // A cookie that doesn't say so on a dessert sign: "Snicker Doodle Cookie".
  eleventyConfig.addFilter("cookieName", require("./src/_lib/dessert-name.js").cookieName);
  eleventyConfig.addFilter("latestWeek", require("./src/_lib/specials-caption.js").latestWeek);
  // "with your choice of side" / "with A and B": see specialSides there.
  // The week with site.json's closed days put in their place (weekly post).
  eleventyConfig.addFilter("withClosed", require("./src/_lib/specials-caption.js").withClosed);
  // "Closed for Thanksgiving" (or "Closed") for a closed day.
  eleventyConfig.addFilter("closedText", require("./src/_lib/specials-caption.js").closedText);
  eleventyConfig.addFilter("specialSides", require("./src/_lib/specials-caption.js").specialSides);
  // The week with repeated plates (or soups) dropped, for the day-free board signs.
  eleventyConfig.addFilter("distinctBy", require("./src/_lib/specials-caption.js").distinctBy);
  // Monday to Friday of a date's week, for the closed post and door sign.
  eleventyConfig.addFilter("workWeek", require("./src/_lib/specials-caption.js").workWeek);
  // A light Christmas on the specials counter sign (Mitch 2026-12-18): the
  // lights and snowflakes, and whether a day is in site.json's season.
  eleventyConfig.addShortcode("signFestive", require("./src/_lib/sign-festive.js").signFestive);
  eleventyConfig.addFilter("isNewYear", require("./src/_lib/sign-festive.js").isNewYear);
  eleventyConfig.addFilter("inSeason", require("./src/_lib/sign-festive.js").inSeason);
  // A plate that is one of two, and the other breads it comes on: its
  // Specials Modifiers as the kitchen board reads them (_lib/specials-caption.js).
  eleventyConfig.addFilter("versionsOf", require("./src/_lib/specials-caption.js").versionsOf);
  eleventyConfig.addFilter("breadsOf", require("./src/_lib/specials-caption.js").breadsOf);
  eleventyConfig.addFilter("plateRest", require("./src/_lib/specials-caption.js").plateRest);

  // The catering guide numbered and grouped: see _lib/catering.js.
  // The weekly post as data for the Facebook approval script (src/fb-weekly-feed.njk).
  eleventyConfig.addFilter("weeklyFeed", require("./src/_lib/weekly-feed.js").weeklyFeed);
  // The weekly post's look for the week holding a date (src/_data/postThemes.json).
  eleventyConfig.addFilter("postTheme", require("./src/_lib/post-theme.js").postTheme);
  // A day's own drawings and note on the weekly post (postThemes.json `days`).
  eleventyConfig.addFilter("dayDecor", require("./src/_lib/post-theme.js").dayDecor);
  eleventyConfig.addFilter("cateringGuide",require("./src/_lib/catering.js").cateringGuide);

  // Narrow a list to the items whose `key` equals `value`.
  //
  // Nunjucks 3.2 ships a selectattr, but it IGNORES its test arguments and
  // filters on truthiness alone — selectattr("category", "equalto", "Print")
  // quietly returns every item that has any category at all. The studio board
  // groups by category, so it needs a filter that actually compares.
  eleventyConfig.addFilter("where", (arr, key, value) =>
    (arr || []).filter((item) => item && item[key] === value)
  );

  // A price by name, for the fill-in signs (layouts/quick-sign.njk): a
  // dessert or one of its kinds as Square has it (desserts.json), else a
  // menu.json item with a single price. Undefined when neither has it, so
  // the sign shows no price rather than a wrong one.
  eleventyConfig.addFilter("priceByName", (name, desserts, menu) => {
    for (const item of (desserts && desserts.items) || []) {
      if (item.name === name || (item.kinds || []).some((k) => k.name === name)) return item.price;
    }
    for (const cat of (menu && menu.categories) || []) {
      for (const item of cat.items || []) {
        if (item.name === name && typeof item.price === "number") return item.price;
      }
    }
    return undefined;
  });

  // True if an asset exists in src/. Lets a template use real artwork when
  // it is present and fall back to styled text when it is not.
  eleventyConfig.addFilter("hasAsset", (url) => {
    if (!url || typeof url !== "string") return false;
    return fs.existsSync(path.join(__dirname, "src", url.replace(/^\//, "")));
  });

  // The /gallery grid's small copy of a photo: /assets/photos/x.jpg becomes
  // /assets/photos/thumbs/x.jpg, made by `npm run thumbs`. A photo with no
  // thumbnail yet gets the full photo, so a new one still shows.
  eleventyConfig.addFilter("thumb", (url) => {
    if (!url || typeof url !== "string") return url;
    const small = url.replace(/\/([^/]+)$/, "/thumbs/$1");
    return fs.existsSync(path.join(__dirname, "src", small.replace(/^\//, ""))) ? small : url;
  });

  // Inline an SVG file's markup into the page.
  //
  // An <img> is a separate document, so page CSS cannot reach inside it and
  // an SVG with no fill of its own renders black. Inlining puts the paths in
  // the document, where `fill` inherits normally — one wordmark file can then
  // be cream on the dark hero and dark anywhere else, driven purely by CSS.
  // The outline of a one-path SVG, for drawing it inside another SVG at any
  // size (the name on the window in Order Up's storefront). inlineSvg gives a
  // whole <svg>, which can't be placed and scaled inside a drawing.
  eleventyConfig.addFilter("svgPath", (url) => {
    try {
      const svg = fs.readFileSync(path.join(__dirname, "src", String(url).replace(/^\//, "")), "utf8");
      const d = svg.match(/<path[\s\S]*?\sd="([^"]+)"/);
      return d ? d[1] : "";
    } catch (err) {
      console.warn(`[svgPath] missing ${url}`);
      return "";
    }
  });

  eleventyConfig.addShortcode("inlineSvg", (url, className, label) => {
    const file = path.join(__dirname, "src", String(url).replace(/^\//, ""));
    let svg;
    try {
      svg = fs.readFileSync(file, "utf8");
    } catch (err) {
      console.warn(`[inlineSvg] missing ${file}`);
      return "";
    }

    // Strip the XML prolog, doctype, and editor comments — none are legal
    // partway through an HTML document.
    svg = svg
      .replace(/<\?xml[\s\S]*?\?>/gi, "")
      .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .trim();

    // Strip stroke-width out of inline style attributes.
    //
    // Inkscape stamps the artwork with the stroke-width it used at authoring
    // time — style="...;stroke-width:0.264583;..." on the path, 0.264583 being
    // 1px expressed in this file's mm user units. An inline style beats a
    // stylesheet, so that one declaration silently overrode every stroke-width
    // the page asked for: .hero-wordmark and .wordmark--light both request 2.1
    // user units and both were rendering a ~1/8th-weight hairline instead.
    //
    // The font-* declarations go too: they are vestigial on a path that is
    // already outlines, and dropping them keeps this in step with what
    // lvcafetogo.com ships today (its paths carry only fill-opacity:1).
    // fill-opacity is kept because it still does something. stroke-width
    // PRESENTATION attributes are left alone: those already lose to CSS, so
    // they can legitimately carry an author's intent.
    svg = svg.replace(/\sstyle="([^"]*)"/gi, (whole, decls) => {
      const kept = decls
        .split(";")
        .filter(
          (d) =>
            d.trim() &&
            !/^\s*(stroke-width|font-size|font-family|-inkscape-font-specification)\s*:/i.test(d)
        )
        .join(";");
      return kept ? ` style="${kept}"` : "";
    });

    // Inkscape writes fixed mm width/height. Dropping them lets CSS size the
    // mark; the viewBox alone carries the aspect ratio.
    svg = svg.replace(/<svg\b[^>]*>/i, (open) => {
      let tag = open
        .replace(/\s(width|height)\s*=\s*"[^"]*"/gi, "")
        .replace(/\s(sodipodi|inkscape):[a-z-]+\s*=\s*"[^"]*"/gi, "");
      if (className) tag = tag.replace(/<svg\b/i, `<svg class="${className}"`);
      // A logotype is meaningful content, so it needs an accessible name;
      // without one a screen reader announces nothing at all here.
      tag = label
        ? tag.replace(/<svg\b/i, `<svg role="img" aria-label="${label}"`)
        : tag.replace(/<svg\b/i, '<svg aria-hidden="true" focusable="false"');
      return tag;
    });

    return svg;
  });

  // Order Up (/play) has a test handle for `npm start` (window.__ou at
  // /play?debug: move the clock, own any item). It must never reach the live
  // site, so a build cuts it out of the play.js it writes: everything from
  // "DEV-ONLY:START" to "DEV-ONLY:END". The dev server serves assets straight
  // from src/, so there the handle stays. A build that finds a marker it
  // can't pair fails rather than ship the handle.
  eleventyConfig.on("eleventy.after", ({ dir, directories, runMode }) => {
    if (runMode === "serve") return;
    // `directories` is where this run really wrote (it follows --output); `dir` is only the configured name.
    const file = path.join((directories && directories.output) || dir.output, "assets", "js", "play.js");
    if (!fs.existsSync(file)) return;
    const source = fs.readFileSync(file, "utf8");
    let built = source.replace(/[ \t]*\/\* DEV-ONLY:START[\s\S]*?\/\* DEV-ONLY:END \*\/\r?\n?/g, "");
    if (/DEV-ONLY|__ou\b/.test(built)) throw new Error("[play] the test handle is still in the built play.js: check the DEV-ONLY markers");
    // The results key: a GitHub secret (OU_KEY) on the deploy, the same value
    // as the results script's KEY. Without it the game still runs; its results
    // just can't be checked.
    const key = process.env.OU_KEY || "";
    if (process.env.GITHUB_ACTIONS === "true" && (!key || process.env.OU_PLAIN)) {
      throw new Error("[play] deployment requires OU_KEY and an obfuscated production build");
    }
    if (key && !/^[A-Za-z0-9_-]+$/.test(key)) {
      throw new Error("[play] OU_KEY must contain only letters, numbers, underscores and hyphens");
    }
    if (!key) console.warn("[play] OU_KEY is not set: results from this build will not be signed with the real key");
    built = built.replace("__OU_SIGN_KEY__", key || "unset");
    // Minified and obfuscated for the live site; `npm start` serves the
    // readable source. Set OU_PLAIN=1 to build without it (to debug a build).
    if (!process.env.OU_PLAIN) {
      const Obfuscator = require("javascript-obfuscator");
      built = Obfuscator.obfuscate(built, {
        compact: true,
        seed: 20261112,                       // the same source builds the same file
        identifierNamesGenerator: "hexadecimal",
        renameGlobals: false,                 // window.* names the page relies on stay
        stringArray: true,
        stringArrayEncoding: ["base64"],
        stringArrayThreshold: 0.75,
        stringArrayRotate: true,
        stringArrayShuffle: true,
        splitStrings: true,
        splitStringsChunkLength: 6,
        transformObjectKeys: false,
        controlFlowFlattening: false,         // the game loop runs every frame: keep it quick
        deadCodeInjection: false,
        selfDefending: false,
        debugProtection: false,
        unicodeEscapeSequence: false,
        target: "browser",
      }).getObfuscatedCode();
    }
    fs.writeFileSync(file, built);
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
    templateFormats: ["njk", "md", "html"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
};
