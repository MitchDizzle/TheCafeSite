// Manage -> Numbers -> Survey as a board module (lib/modules.js): the
// customer survey's answers, importing a typed-up sheet, and the summary for
// the website's /feedback page (surveys.js); its row and screen (front.js,
// front.css).
const surveys = require("./surveys");

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Behind the PIN: the answers for a range, importing a sheet (preview
// first), taking an import back out, and the summary for /feedback.
function handle(body, url) {
  try {
    if (url.pathname === "/api/front-survey") {
      if (!DAY.test(body.from || "") || !DAY.test(body.to || "") || body.from > body.to) {
        return { ok: false, message: "Pick a start date on or before the end date." };
      }
      return { ok: true, ...surveys.surveyReport(body.from, body.to) };
    }
    if (url.pathname === "/api/front-survey-import") {
      const r = surveys.importSheet({ text: body.text, xlsx: body.xlsx, file: body.file, date: body.date, source: body.source, preview: !!body.preview });
      if (r.ok && !body.preview) console.log(`Survey: ${r.added} answer(s) imported from ${body.file || "a pasted sheet"}`);
      return r;
    }
    if (url.pathname === "/api/front-survey-remove") {
      const n = surveys.removeImport(String(body.batch || ""));
      return { ok: true, message: `Took out ${n} answer${n === 1 ? "" : "s"}.` };
    }
    return { ok: true, stats: surveys.websiteStats() }; // /api/front-survey-website
  } catch (err) {
    return { ok: false, message: `Couldn't read that: ${err.message}` };
  }
}

module.exports = {
  name: "survey",
  routes: ["/api/front-survey", "/api/front-survey-import", "/api/front-survey-remove", "/api/front-survey-website"].map((path) => ({ path, handle })),
  // Customers' own words: copied every night, never to GitHub.
  backupFiles: ["surveys.json"],
  offsiteFiles: [],
};
