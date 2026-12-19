// The morning drawer check as a board module (lib/modules.js): emails the
// cafe when a cash drawer wasn't ended (drawer-check.js). No screen of its
// own: a timer, and its line on /check.
const dc = require("./drawer-check");

module.exports = {
  name: "drawer-check",
  start: dc.start,
  checkLine: () => `Drawer check: ${dc.line()}`,
};
