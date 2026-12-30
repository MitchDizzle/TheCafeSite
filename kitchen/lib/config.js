// config.json and the switches the board is started with. Everything else
// reads its settings from `cfg`.
const fs = require("fs");
const path = require("path");

// The kitchen folder (the engine), the home (its config.json and data\, the
// kitchen folder unless started with --home) and data\: lib/data.js.
const { DIR, HOME, DATA } = require("./data");
// KITCHEN_CONFIG moves config.json elsewhere. Only the tests use it, so a
// test run never reads the real config.
const CONFIG_FILE = process.env.KITCHEN_CONFIG || path.join(HOME, "config.json");
const MOCK = process.env.KITCHEN_MOCK === "1";
// KITCHEN_MUTE=1 silences the board for testing on another computer. On the
// kitchen PC, leave sound on: the chime is how a new order gets noticed.
const MUTE = process.env.KITCHEN_MUTE === "1";
// KITCHEN_DEV=1 marks a development copy (start-dev.bat sets it): it never
// updates itself from git, never powers the computer off, and never runs
// the watchdog that reopens the board window. Only the kitchen PC runs
// without it.
const DEV = process.env.KITCHEN_DEV === "1";

const DEFAULTS = {
  accessToken: "",
  environment: "production", // or "sandbox"
  locationIds: [], // empty = every active location on the account
  port: 8090,
  pollSeconds: 5,
  // Outside the kitchen's hours (this PC's clock; from an hour before
  // opening to closing, on openDays) Square is checked every
  // quietPollSeconds instead, so a PC left on overnight and at weekends
  // isn't asking every 5 seconds (client 2026-10-27). While the front page
  // or the phone page is open it's every pollSeconds anyway (lib/orders.js,
  // watched); with nobody looking, an online order for tomorrow still shows
  // within quietPollSeconds, and Check now on the board checks at once.
  kitchenHours: [5, 14],
  quietPollSeconds: 300,
  // The PC shuts itself down at this time, Central (HH:MM, 24-hour), unless
  // it's switched off in the board menu since the PC started (lib/auto-off.js,
  // client 2026-11-06). "" never.
  autoOffTime: "21:00",
  // On a day the cafe is closed (not in openDays, or Closed this day in
  // Specials) the PC, woken by its BIOS each morning, shuts down at this time
  // unless someone has used the board or the front page that day
  // (lib/auto-off.js, Mitch 2026-12-03). "" never.
  closedDayOffTime: "09:00",
  // Where the kitchen board's snow and rain come from (lib/weather.js, Mitch
  // 2026-12-28): National Weather Service stations, nearest first, the next
  // one asked when the one before has nothing recent. Kansas City
  // International, Kansas City Downtown, St. Joseph (Sherman Army Airfield in
  // Leavenworth, KFLV, sends them nothing). [] = no weather.
  weatherStations: ["KMCI", "KMKC", "KSTJ"],
  sound: true, // new-order chime and lost-connection alarm
  // Pickup orders (and phone orders with a time) go on the kitchen board
  // this long before they're due: 15 covers big and small orders (client
  // 2026-10-21; 60 until then, which started the kitchen clock too early).
  showAheadMinutes: 15,
  // A bigger order goes on sooner: its size's usual kitchen time from the
  // history, plus this (lib/lead.js, client 2026-10-27).
  leadBufferMinutes: 5,
  // Before that they wait in the WAIT UNTIL row at the bottom of the board,
  // from this long before they're due, and the front page has them.
  waitRowMinutes: 60,
  // DoorDash orders stay off the kitchen board until a Dasher is assigned or
  // this many minutes after they came in, whichever is first (client
  // 2026-10-21: a Dasher can take up to an hour). 0 shows them at once.
  // One scheduled for later goes by its time instead, like a pickup.
  dasherWaitMinutes: 15,
  // ...except an order with one of these in it, which goes on as it comes in
  // (Mitch 2026-12-28): they take long enough that the Dasher ends up
  // waiting. Any item with the words in its name, "Pancakes (3)" too.
  // [] holds every DoorDash order alike.
  slowItems: ["Pancake", "French Toast"],
  // ...and one this big (Mitch 2026-12-28), counting what the kitchen makes,
  // not drinks and chips: from 6, 1 order in 5 takes 13 minutes or more.
  // 0 turns it off. A pickup's size already puts it on sooner (lib/lead.js).
  bigOrderItems: 6,
  // Already made, only packed (Mitch 2026-12-28): these don't count toward a
  // big order. Any item with the words in its name.
  easyItems: ["Biscuit & Gravy", "Biscuits & Gravy"],
  // The kitchen board's Biscuits button goes away at this time (Mitch
  // 2026-12-28), when breakfast is over; the count itself carries on. "" keeps
  // it up all day.
  biscuitsUntil: "12:00",
  // Each day's biscuits start here by themselves (Mitch 2026-12-28). It's only
  // a guess until someone counts, so Square sells on as normal till then: a
  // usual day takes about 31, more than one batch. 0 starts with no count.
  biscuitsStart: 20,
  // A counter sale whose ticket name has this in it ("*", "* Bob") goes on
  // neither screen (Mitch 2026-12-10): rung on the POS for something the
  // kitchen doesn't make or already made. Still counted in the day's sales.
  // "" turns it off.
  noKitchenMark: "*",
  openLookbackDays: 14, // how far back to look for pre-ordered pickups
  skipItems: [], // the skip list to start from; after that it's edited live on /front (Manage)
  frontOnNetwork: true, // serve /front to other devices on the wifi; false = this PC only
  frontKey: "", // if set, other devices must open /front?key=<this>
  updatePin: "", // if set, /front can run Check for updates with this PIN
  // Items whose price (and, for a one-size item, what it is today) the front
  // can set each morning: Manage -> Specials. Names as in Square.
  dailyItems: ["Lunch Special", "Soup of the Day"],
  // The deli salad that changes every few days (Mitch 2026-12-14): one item
  // in Square's Sides, on Square Online once by hand, never a new item per
  // salad. It's a daily item too (added to dailyItems by itself): its box on
  // today's Specials is what it is ("Twice Baked Potato Salad"), which goes
  // in its variation name, so the ticket says which. It stays from day to
  // day until changed; an empty box makes it sold out (Square's stock count
  // 0) and a salad puts saladCount back. While there's one, it's also a swap
  // side on Lunch Special and on the hot sandwiches' list, not on the
  // Special Side. "" turns it off.
  saladItem: "Deli Salad of the Day",
  saladCount: 99,
  // Items whose photo and options (flavors) the front can change: Manage ->
  // Desserts. Names as in Square.
  dessertItems: ["Cheesecake", "Dessert Bar"],
  // ...and every item in this Square category, which is also where a new
  // dessert made there goes. "" for the items above only.
  dessertCategory: "Desserts",
  // The cookie tally in the report (lib/cookies.js): the item whose kinds
  // (variations) are the cookies, a kind ending in "(2)" a bag of 2 of it.
  cookieItem: "Homemade Cookies",
  // Cookies at a price of their own, each its own item (Mitch 2026-12-30:
  // Strawberry Cheesecake costs more and is harder to make). Their kinds are
  // in the tally with cookieItem's.
  moreCookieItems: ["Specialty Cookies"],
  // The item whose sides are set each morning, and its side lists, one per
  // side the plate comes with: each pre-picks the day's side (the default
  // side on a choice-of-side day, nothing on an "or" side or without one) and lists the sides it
  // can be swapped for. Names as in Square;
  // a list that isn't there yet is made the first time it's needed.
  sideItem: "Lunch Special",
  sideLists: ["Side 1", "Side 2", "Side 3"],
  // The side sold on its own, and its list: each morning it offers the sides
  // the day's plate comes with (pick one; picked already when there's one).
  // On a day without any (a choice-of-side plate) it's sold out, by Square's
  // stock count at 0; a day with one puts specialSideCount back.
  // "" leaves it alone.
  specialSideItem: "Special Side",
  specialSideCount: 999,
  specialSideList: "Today's Side",
  // Square's list of a hot sandwich's sides (Mitch 2026-12-02): each morning
  // the special's own sides that day ("Mac & Cheese") are added at the end,
  // $0, and the day before's taken off; its own options stay as they are.
  // "" leaves it alone.
  hotSideList: "Hot Sandwich Side",
  // The board's own list on sideItem for the day's Specials Modifiers, typed
  // in Specials ("No Onion, Add Mayo, Extra Cheese +$1") or the website's day
  // `modifiers` and `leaveOff`: pick any, $0 unless priced, off on a day
  // without any (client 2026-10-29). "" leaves it alone.
  modifiersList: "Specials Modifiers",
  // The list that held the day's leaveOff before the Specials Modifiers took
  // it over (2026-10-29): only ever switched off now. "" leaves it alone.
  leaveOffList: "Leave Off",
  // Square's lists on sideItem a sandwich special used to get by its name
  // (2026-10-28): now they go on only when picked in Specials (Preset
  // Modifiers), and are switched off on a day they aren't. [] leaves them alone.
  sandwichLists: ["Add", "Toppings"],
  // The daily items' descriptions, which online ordering and DoorDash show
  // under the name: each morning the board writes the day's plate or soup in
  // front of these words ("Lasagna with ... Served from 11am."), and puts
  // them back alone on a day with nothing planned. {} leaves them alone.
  descriptions: { "Lunch Special": "Served from 11am.", "Soup of the Day": "Starting at 11am.", "Deli Salad of the Day": "Our deli salad changes every few days." },
  // Each morning, the daily items' picture in Square (online ordering and
  // DoorDash) becomes a photo of the day's dish, found by its name among the
  // photos (see "Photos in Square" in the README). false leaves them alone.
  dailyPhotos: true,
  // A photo Photo post saved for any other item in Square becomes that item's
  // picture (the newest one), so the online menu fills up as dishes are
  // photographed. false leaves them alone.
  itemPhotos: true,
  // The picture on a day the dish has no photo yet (or nothing is planned),
  // per item, relative to this folder. The studio's square-placeholder pieces.
  // An item left out shows nothing of ours on those days. Lunch Special's is
  // left out (client 2026-10-23): Square has one picture per item for every
  // channel, so it went to DoorDash too, and a "Today's Lunch Special" card
  // isn't wanted there. Its file stays in placeholders/ to put back here.
  photoPlaceholders: { "Soup of the Day": "placeholders/soup-of-the-day.png" },
  // Tell Square what the kitchen and the front did, for online and delivery
  // orders (counter sales are finished in Square when they're paid): Done
  // on the board marks the order Ready in Square readyDelaySeconds later
  // (Undo before then and Square never hears of it), which texts a Square
  // Online customer and tells DoorDash; Handed off on the front page marks
  // it picked up (Completed). false = the board only reads from Square.
  squareStatus: true,
  readyDelaySeconds: 10,
  // The week's specials as the website publishes them (built from the site's
  // src/_data/specials.json). Read every half hour into Manage -> Plan the
  // week; "" turns that off and the plan is only what the front types in.
  specialsUrl: "https://lvcafetogo.com/specials.json",
  // Days the cafe is open (0 = Sunday ... 6 = Saturday): the days Plan the
  // week offers.
  openDays: [1, 2, 3, 4, 5],
  // A ready order nobody pressed Handed off for leaves the front page by
  // itself after this many minutes (it goes on Undo like any hand-off).
  // 0 = never. Not for unpaid orders, or online orders not yet marked ready
  // in Square: those still need someone.
  autoHandoffMinutes: 10,
  // A second place for the nightly backup of data\ (lib/backup.js), off
  // this PC's drive: a USB stick ("E:\\Kitchen backup" in config.json), a
  // OneDrive folder or a share on another PC. "" = only the copies in
  // data\backups\.
  backupDir: "",
  // The private GitHub repo the daily backup is pushed to
  // (lib/offsite.js), as "git@github.com:<owner>/<repo>.git" or its web
  // address. "" = not pushed anywhere.
  backupRepo: "",
  // Reservations (modules/reservations, lib/google-script.js): the key setup() in
  // google-script/Code.gs prints, which lets this PC read the website's
  // table requests and save the book to the cafe's Google Sheet. "" = the
  // book stays on this PC and nothing is emailed. The script's address comes
  // from the website (reservations.formUrl in src/_data/site.json);
  // reservationsUrl overrides it.
  reservationsKey: "",
  reservationsUrl: "",
  // The same two by their newer names (2026-12-20: the script does more
  // than reservations). Either name works; these win.
  googleScriptKey: "",
  googleScriptUrl: "",
  // A table booked for today gets its own row at the top of the front page
  // from this many minutes before its time. (Not on the kitchen board, Mitch
  // 2026-11-08: the cooks don't need it.)
  reservationAheadMinutes: 90,
  // The emailed report (lib/report-mail.js): the day's at this time
  // (Central, HH:MM, 24-hour) on every day with orders, to the cafe's email
  // and these. Where it starts: once it's saved in Manage -> Numbers ->
  // Print a report, "Emailed every day", that is what's used. Sent through
  // the Google script, so it needs googleScriptKey.
  reportTime: "14:10",
  reportTo: [],
  // DoorDash's commission, in percent, for the printed report's "about $X
  // to DoorDash" line (lib/report.js). 0 leaves the line out.
  doordashFeePercent: 0,
  // The business's name on the screens, the report and the home-screen
  // icons (lib/theme.js), and the time zone its day is kept in (the PC's
  // clock is set to it; auto off goes by it). KDS split A4.
  businessName: "The Café",
  timeZone: "America/Chicago",
  // The business's email, phone, address and website, for the Google
  // script's emails (lib/google-script.js sends them to it). "" = the
  // website's (site.json), when the website is beside the board.
  businessEmail: "",
  businessPhone: "",
  businessAddress: "",
  businessWebsite: "",
  // Which of the board's modules (kitchen/modules/<name>, lib/modules.js)
  // are on, by folder name: ["tax-exempt"]. null = every module there.
  modules: null,
};

// Settings that are the cafe's own and have no meaningful default: never
// flagged as "differs from the default".
const OWN = new Set(["accessToken", "locationIds", "skipItems", "frontKey", "updatePin", "dailyItems", "dessertItems", "openDays", "autoHandoffMinutes", "backupDir", "backupRepo", "reservationsKey", "reservationsUrl", "reportTime", "reportTo", "doordashFeePercent", "modules", "businessName", "timeZone", "googleScriptKey", "googleScriptUrl", "businessEmail", "businessPhone", "businessAddress", "businessWebsite"]);

// What's worth knowing about config.json, in plain words. Written to the
// program window at startup and shown on /check.
//
// The point: a line in config.json pins that setting forever, so when a
// default improves in an update (pollSeconds went 10 -> 5), a PC whose config
// still says 10 never gets it. Saying so is how an update reaches it.
function reviewConfig(file) {
  const notes = [];
  for (const [key, value] of Object.entries(file)) {
    if (key.startsWith("_")) continue; // notes, not settings
    if (!(key in DEFAULTS)) {
      notes.push(`"${key}" is not a setting the board knows; check the spelling. It is being ignored.`);
    } else if (!OWN.has(key) && JSON.stringify(value) !== JSON.stringify(DEFAULTS[key])) {
      notes.push(
        `"${key}" is set to ${JSON.stringify(value)} in config.json; the current default is ` +
          `${JSON.stringify(DEFAULTS[key])}. Delete that line to use the default, or keep it if it's on purpose.`
      );
    }
  }
  return notes;
}

function loadConfig() {
  let file = {};
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      file = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    } catch (err) {
      console.error(
        `config.json has a typo and can't be read (${err.message}).
` +
          "Usual causes: a missing comma between lines, a comma after the last line, or a missing quote."
      );
      process.exit(1);
    }
  } else if (MOCK) {
    // Test mode with no config: borrow the example's settings (skip list etc.).
    file = JSON.parse(fs.readFileSync(path.join(DIR, "config.example.json"), "utf8"));
  } else {
    console.error(
      `No config.json${HOME === DIR ? "" : ` in ${HOME}`}. Copy config.example.json to config.json and add the Square access token.\n` +
        "To try the board without Square: set KITCHEN_MOCK=1"
    );
    process.exit(1);
  }
  const known = Object.fromEntries(Object.entries(file).filter(([k]) => k in DEFAULTS));
  const cfg = { ...DEFAULTS, ...known };
  cfg.notes = fs.existsSync(CONFIG_FILE) ? reviewConfig(file) : [];
  // The deli salad is a daily item, even on a PC whose config.json lists its own.
  if (cfg.saladItem && !cfg.dailyItems.some((n) => n.trim().toLowerCase() === cfg.saladItem.trim().toLowerCase())) cfg.dailyItems = [...cfg.dailyItems, cfg.saladItem];
  if (!MOCK && !cfg.accessToken) {
    console.error("config.json has no accessToken.");
    process.exit(1);
  }
  return cfg;
}

const cfg = loadConfig();

module.exports = { DIR, HOME, DATA, CONFIG_FILE, MOCK, MUTE, DEV, DEFAULTS, cfg };
