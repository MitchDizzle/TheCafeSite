# Kitchen order board

A full-screen order display for the kitchen mini PC. It reads orders from Square and shows them as big tickets the cooks can see at a glance. The kitchen printer keeps printing as before; this is the big-screen view alongside it.

Not part of the website. Nothing in this folder is built or uploaded.

## What shows up

- **Counter orders** rung up on Square POS today. Square marks these finished as soon as they're paid; the Restaurants app also marks their pickup step complete. Because of that, the board ignores Square's "completed" on counter orders, and they stay up until a cook presses **Done**. They appear once paid: a check that was sent but not charged yet can't be seen by the board, only by the kitchen printer.
- **Not for the kitchen: a `*` in the ticket name** (Mitch 2026-12-10). A counter sale named `*` (or `* Bob`, `Bob *`) goes on neither screen: for ringing something up on the POS that the kitchen doesn't make or has already made. It still counts in the day's sales and reports, with no kitchen time. Only the board leaves it off: a kitchen printer still prints it. Counter sales only; the symbol is `noKitchenMark` in `config.json` (`""` turns it off). `/check` lists such an order with why.
- **Unpaid counter orders** (pay-later phone orders) go to the kitchen straight away like any other, tagged **NOT PAID**: cook it and keep it in the warmer. The tag goes away by itself once it's paid in Square. If it was a sale that fell through (a declined card, a payment canceled on the terminal), the front presses **Canceled** and it leaves both screens.
- **Online / pickup orders** due today, starting 15 minutes before pickup time (`showAheadMinutes`; an hour until 2026-10-21). **A bigger order starts sooner** (client 2026-10-27): the usual time in the kitchen for orders its size over the last 8 weeks (the middle one, the median), plus 5 minutes (`leadBufferMinutes`), never less than 15 and never more than an hour. Size is what the kitchen makes (5 wraps is 5): 1–2, 3–5, 6–9 or 10+ items. A size with fewer than 3 timed orders yet goes by 2 more minutes for each item past the fourth. The same goes for a phone order with a time in its name. **Reports** shows each size's usual time and how far ahead it starts now. From an hour before (`waitRowMinutes`) they wait in the **WAIT UNTIL** row along the bottom of the board: small and dim, with the time they come up and what's on them, no number key. The front page has them from then too. They leave the board when a cook presses **Done** *or* when the front marks them ready or picked up in Square Order Manager. Square Online orders come from Square named "Ordering Profile - Web" and show as **Online**.
- **DoorDash orders** show as **DoorDash** (seen 2026-10-12: Square sends them as a DoorDash-managed delivery, paid). **On the kitchen board their timer counts up from when they went on it**, amber and red at the counter sales' 8 and 15 minutes, with the Dasher's time under it (client 2026-11-09: timed against the Dasher's time, one came up already "11 min late"). The front page still says how long until, or past, the Dasher's time. Uber Eats and Grubhub would be treated the same way. **They wait for a Dasher** (client 2026-10-21): a DoorDash order goes on the kitchen board once a Dasher has taken it (DoorDash then writes "Courier Name" into the order) or 15 minutes after it came in, whichever is first (`dasherWaitMinutes`; 0 = at once). **Once it's on, it stays on**, even if its Dasher drops it and nobody is named for a while (client 2026-11-09: a Dasher dropped one and another took it a few minutes later); its timer keeps going. Until then it's in the WAIT UNTIL row, "1:15 or a Dasher". The front page shows it straight away, marked **Not in the kitchen yet** and saying when it goes on by itself, with a **Send to kitchen now** button that puts it on the kitchen board at once (client 2026-11-03: a Dasher came for one before DoorDash had named them in Square, so the board was still holding it). **A DoorDash order scheduled for later** (client 2026-10-28) goes on like a pickup: 15 minutes before the Dasher's time (more for a big order), in the WAIT UNTIL row from an hour before, whenever its Dasher is named. Until then the board said "wait until" 15 minutes after it came in, hours early. **A DoorDash pickup** ("DoorDash - Storefront", DoorDash's own ordering site, where the customer comes in for it) waits for no Dasher: it goes on like an online pickup and shows as **DoorDash pickup** (client 2026-11-03: one was held its full 15 minutes for a Dasher who was never coming, while the customer was at the counter).
- **What the kitchen skips** (drinks, chips) is left off: single items, or whole Square categories. Skipped items go on the front page's "Add from the front" list instead, and a counter sale made up only of those items doesn't show at all. **Not for online and DoorDash orders:** the kitchen bags those whole, so their tickets list every item, drinks, chips and packets included, and the front has nothing to add. **A DoorDash order** (delivery or DoorDash pickup) still gets a red **DoorDash: check the bag** box at the top of its front card, listing its drinks, chips, desserts (the Desserts category and `dessertItems`) and packets again; tap each as it goes in the bag and the box turns green, "All in the bag" (ticks are per device, like the front list's). A minimized card says "check the bag: 2 left". The list is changed live from the front page: **Manage → Leave off kitchen tickets**. A ticked category also covers items added to it in Square later.
- Every ticket says **TO GO** (solid tag) or **FOR HERE** (outlined), as rung on the POS ("To Go" is the POS default). Online orders are always to go.
- **Some items to go on a For Here ticket** (eating here, and a plate to take home): items set to To Go on the POS go **last** on the ticket, under a dashed line with a **TO GO** tag, so the plates come first and the to-go ones get boxed. Such a ticket takes **two Dones**: the first (its button says **Plates done**) is for the plates, and the ticket stays in its spot, grey and untimed, with only the to-go items, until a second Done. Its kitchen time in the stats stops at the plates, so a bag made later doesn't count against it. Undo steps back one Done at a time ("Undo Table 7 plates"). The front page shows the same, "+2 to go" next to For Here, and "Plates out 12:31 · to go cooking" in between. **To mark an item to go, type "to go" in its note** on the POS ("to go", "togo", "to-go", "2go", "2 go" or "t/go", alone or with the rest of the note: "No onion, to go"); the words come off the note on the ticket. The POS's own per-item To Go doesn't work for this: Square never passes it on to the board (checked 2026-11-09, client: items set To Go on a For Here order came up as plates). A modifier named "To Go" on the item, or a split order with a For Here and a To Go fulfillment each listing its items, is read the same way if one ever arrives.
- **Items added to an order** (a phone order the customer adds to at the counter, so they pay once): anything the kitchen makes that is added after the ticket went on the board comes up as **a card of its own**, named like the order and tagged **+ ADDED**, with the chime, its own **Done**, and its own card on the front page. That holds after the first ticket was Done too. Each round of additions is its own card; a drink or anything else on the leave-off list makes no card and joins the order's front list. Added before the ticket reached the board (a phone order still waiting for its time), it's simply part of the order. Counter orders only.
- **What a ticket is called:** the customer's name if one was typed. A ticket name that is just a number is a **table number**: it shows as **Table 5** and counts as **FOR HERE**, even if the dining option was left on To Go. Two or more orders rung under the same table number within 15 minutes of each other (people sitting together, rung separately) are tagged **1 of 2**, **2 of 2** beside the name on both screens, and sit next to each other on the board, so they go out together; the same number later in the day is a new table.
- **A big group, each with their own number** (Mitch 2026-11-08): type each person's number and **G** as the ticket name at checkout: **21G**, **22G**, **23G** (a space is fine: "21 G"). Each ticket keeps its own number (**Table 21**), so the runner knows whose plate is whose, and the group's tickets are tagged **GROUP 1 of 3**, **GROUP 2 of 3**… under the name and sit together on the board, so the kitchen makes them together. A second group at the same time is **G2** ("30G2", "31G2"). Not a letter of your own: "11a" and "1p" already mean a pickup at 11am or 1pm. Like table numbers, they count as for here, and the checks join up when each is rung within 15 minutes of the one before. The demo orders include a group (21G, 22G, 23G) to practice on. With no name, a paid order shows its receipt number (`#` and four letters, the start of the payment's id); compare one against a printed receipt before relying on it.
- **A time in the ticket name** (a phone order for later: "Mike 1:00", "Sue 11:30am", "Bob 1pm") makes it due then, like an online pickup: the board shows **Due 1:00**, the front "Counter · due 1:00 PM", the ticket is called just **Mike**, and it goes on the board 15 minutes before (in the WAIT UNTIL row from an hour before). It needs a colon or am/pm ("Mike 2" is just a name). Without am/pm it's the next one after it was rung: "1:00" rung at 12:33 is 1pm. **Put the time first on a long name** ("11:30 Krystal (Frontier Heritage)"): Square keeps only the first 30 characters, so a time at the end can be cut off. When it is ("… 11" for 11:30), the board reads the earliest time it could be (11:00), so the ticket shows a little early rather than late.
- **Changing an order's time** in Square (an online pickup's time, or the time in a counter order's name) moves it on both screens at the next check. If it was already cleared with **Done** or **Handed off**, it comes back as new work for the new time (client 2026-11-06), and the console says so. A canceled order stays canceled, and Square isn't told Ready again. Not deliveries: DoorDash moves its driver's time by itself.
- A ticket named **TEST** (or starting with it) is marked TEST and left out of the day's numbers.
- Amounts typed on the POS keypad (custom amounts) never show on either screen, and an order that is only a keypad amount is no ticket; their money still counts in the day's sales (Square's Net sales), just not as any item. A special or off-menu plate has to be rung up as an item to reach the kitchen.

Header colors (amber and red mean time and nothing else on the board):

| Color | Counter order | Pickup or DoorDash order |
|---|---|---|
| Teal | under 8 min | — |
| Gray | — | due more than 10 min from now |
| Amber | 8–15 min | due within 10 min |
| Red | over 15 min | past due |

- **The timer:** a counter order counts up from when it was rung ("17:09 waiting"), timed by this PC's own clock from when it reached the board (client 2026-11-13: a sale came up already at 1:30 "waiting"; the kitchen PC's clock was about a minute fast, and Square's time was compared with it). The board checks its clock against Square's and writes "this PC's clock is 57 s fast" in the start log when it's 20 s or more off: then Windows Settings > Time & language > Date & time > **Sync now** (pickup "in 8 min" times still go by the clock). An order Square really is slow with is logged as "on the board, 40 s after it was rung up". Orders already in Square when the board starts, or seen more than 10 minutes after they were rung (the board was off), keep their rung-up time. A pickup or DoorDash order shows the time it's due, "Due 10:13", with "in 8 min" or "3 min late" under it, so the two never look alike.
- **The header names Online or DoorDash.** Counter, which is most tickets, isn't written. Every ticket says TO GO or FOR HERE.
- **Four tickets across** on the 1920-wide screen, kept large for the cooks who don't see well (client 2026-10-13), with a slim Done to fit more of each ticket. Five across fits nine tickets but smaller: `minmax(15rem, 1fr)` in `.board` in `board.html`.

### Square is told (online and DoorDash orders)

With `squareStatus` on (the default since 2026-10-12), nobody has to open these orders on the POS:

- **Done**, then **10 seconds without Undo** (`readyDelaySeconds`): the board marks the order **Ready** in Square. For a Square Online order that texts the customer; for DoorDash it tells DoorDash the food is waiting. **Undo within the 10 seconds and Square never hears of it.** Undo after that still brings the ticket back on the board, but Square stays Ready (the text has gone).
- **Handed off** on the front page (pressed by a person): 10 seconds later the board marks it **picked up** (Completed) in Square, and then closes the order itself if it's paid (Square doesn't close it on its own; until 2026-10-23 these were left open, and the sales reports missed them). Undo on the front page within those 10 seconds stops it. These orders never clear themselves off the front page, because clearing is what tells Square they were picked up.
- **Counter orders** are left alone: Square finishes them when they're paid.
- The program window logs each one ("order ...4F2A (Pat): ready in Square."). If Square refuses, it says why and tries again a minute later, five times at most; then do it on the POS. The tickets on both screens never wait for Square.
- **Still to see on a real order:** that the customer's text goes out when the board (not Order Manager) marks it ready. Watch the first online order after this update.

## Using it

Everything works from a number pad, with Num Lock on or off. The mouse is there for precision.

| Key | Does |
|---|---|
| **1–8** | Done on that ticket (the number in its corner). **Two numbered rows, 1–4 and 5–8** (Mitch 2026-11-08; 9 isn't used). A ticket keeps its number and its spot until it's done; a cleared one leaves a faint dashed box. A new order takes the spot after the last one taken, never a gap above it, so the board reads oldest first. **When the whole first row is clear, the second row moves up** (5 becomes 1, 6 becomes 2…, each in its own column, with one white pulse) and the next orders fill the second row. The move waits until nobody has touched the board for 6 seconds, so pressing 4 then 5 never has 5 change under you. Undo puts a ticket back in its old spot if that's still free. (Until 2026-11-08 a new order filled the first gap, client 2026-10-19.) |
| **Backspace** or **0** | Undo: brings back the last ticket cleared. Press again to go further back. Still works after a restart. |
| **+** / **−** | Scroll down / up |
| **Enter** | Check Square right now instead of waiting for the next check |

- **Past the eight numbered spots**, tickets wait below the rows ("Next: … without a number yet"), oldest first, **packed like bricks**: each takes the height it needs, so a short ticket sits under a short one and the page stays short. They get a number when a row clears; Done on them is with the mouse.
- **The plate's side on its own line** (Mitch 2026-12-09): a side picked for a Lunch Special or a hot sandwich shows last on the item, indented, as "Side: Mashed Potatoes", apart from the toppings and changes above it; the front page shows it the same way. A modifier is a side when it's on a side list in Square (the Lunch Special's Side 1-3, the Hot Sandwich Side, any list whose name ends in Side or Sides, not "on the side"), read with the catalog every 10 minutes and again when the day's sides are put in Square. One Square sends without its id is a side by its name: an option on a side list, a bag of chips, or No Side.
- **A changed Lunch Special side in red** (Mitch 2026-12-18): a side that isn't the one Square had picked already on its Side 1, 2 or 3 (the day's side, put in each morning) shows on the kitchen board in a red block, like a meat swap, with the side it replaced ("Side: GREEN BEANS not corn"). A list with nothing picked (an "or" side, choice of side with no default) flags nothing, nor does a side Square sends without its id. Read with the catalog, as above.
- **Cross off an item** (mouse): click an item on a ticket and it fades and is struck through, still readable; click again to bring it back. For starting a big order early (the cold part of an 11:45 pickup, say) and keeping the ticket up. Kept on the board's screen until the ticket is done.
- **Pin a ticket** (mouse): click its time. It shows **PINNED, no clock** instead of a time (no amber or red), moves below the numbered rows so it never holds a row up, and isn't counted in the kitchen's times; click PINNED to put the clock back. For an order that's up early on purpose, or an old order's add-on whose time would be wrong. It's the same pin as the front page's: pinned on one, pinned on both, and a pinned order never clears itself off the front page.
- **Anything cut off at the bottom** shows a pill: "▼ 2 orders continue below (press +)". It turns **amber** when one of those is getting late and **red** when one is late ("· 1 LATE"). Scrolled down and left alone, the board goes back to the top after a minute.
- **Undo with the mouse:** click Undo for a list of everything cleared today (name, first item, how long ago) and click the one to bring back. Backspace / 0 still steps back one at a time.
- **A new order** flashes mint around the edge of the whole screen, and the ticket keeps a mint outline and a mint **NEW** tag for a minute (mint, not amber, so new never looks like late). Without speakers, that's the only alert, so it lasts long enough to be noticed from the grill.
- **Allergy notes** (peanut, gluten, dairy and the like) show in red with a ⚠ sign, on the ticket or on the item.
- **A note keeps its lines** as typed, and **a line with a "!"** in it shows in a black band (Mitch 2026-11-02), so "Cut in half!" isn't lost among the rest. Square has to keep the line breaks for this: ring a $0 "Test" with a two-line note to see. The front page keeps the lines too.
- **Settings & help → avg in the kitchen:** with the mouse over it, today's longest order (its time, when, where from, how many items, the receipt number and what was on it).
- **More than one** of an item shows as a red **2×**.
- **The other meat** on a burger shows in a red block (**CHICKEN** not beef). The usual meat is the item's first variation in Square: Beef, except the Cordon Bleu Sandwich, which is Chicken first. Change the order of an item's variations in Square to change which is flagged.
- **The board checks Square every 5 seconds** from 5am to 2pm on open days, and **every 5 minutes** the rest of the time (nights and weekends, so the PC can stay on; `kitchenHours` and `quietPollSeconds` in `config.json`). **While the front page or `/today` is open on any device it's every 5 seconds anyway**, and from the moment one is opened, so someone working after 2pm sees changes at once; it slows again 2 minutes after the last one is closed. With nobody looking, an online order placed after hours shows within 5 minutes; a demo always runs at full speed. The refresh icon in the top right has a ring that empties as the next check approaches and refills when it runs. Tap it (or press **Enter**) to check right now. The ring turns light red when Square can't be reached.
- **The speaker icon** mutes and unmutes the chime and the alarm. Muted shows as a filled cream button with a cross, and that screen remembers the setting until someone taps it again.
- **A bell tune** (four rising notes, ding-ding-ding-DING, played once, about 1½ seconds) means a new order. **A low falling tone** plus a red banner means the board lost Square or its own program. Tickets shown at that point might be out of date, and new ones might be missing, so go by the printer until it clears.
- **A cream "continues below" pointer** appears when a ticket runs off the bottom of the screen. Press **+** to see it.
- **The power button** in the top right opens the board menu. It works with the mouse only, so nothing on the number pad can open it or confirm anything in it.
  - **Settings & help:** the key guide, today's numbers (orders, breakfast / lunch, average time in the kitchen, most ordered), whether sound is on, and a link to the order check page. **Demo orders** adds practice tickets for training the staff (see below). **Reset for the day** clears the Undo list on both screens (so test or yesterday's tickets can't come back with a stray Backspace) and restarts today's stats from that moment. Tick **Also clear every order on the board** to empty both screens too: the morning after testing, before the doors open. The key guide also shows on the board when there are no orders.
  - **Check for updates:** looks for new board code and installs it **quietly** (client 2026-10-29): the board window stays open, only the board program restarts, for a few seconds. Meanwhile the board says "Reconnecting…" (no alarm) and Done, Undo and Bring back still work: they're kept on the screen and sent when the program is back. A screen the update changed reloads itself once nobody has touched it for a few seconds, with no menu open; the front pages wait until Manage is closed. The same goes for **Manage → Check for updates** on the front page, so it can be updated from the counter while the cooks work. The old way (it runs `start-kitchen.bat`, which restarts the program and the window, about 10 seconds) is still used for an update that changes the launch files themselves (`start-kitchen.bat`, `stop-board.ps1`, `focus-board.ps1`). If there's nothing new, it says the board is up to date.
  - **An update waits for a clear board (Mitch 2026-12-14):** with orders on the kitchen board or the front page, Check for updates (on either) doesn't install: it queues the update and says so, and both screens show "Update waiting" until it's in. Once both are clear for two checks running (15 s apart), it installs by itself, the same quiet way. Pressing Check for updates again, or tapping the line on the front page, offers **Cancel the update** and **Install now**.
  - **Close the board:** closes the board window and the program window, back to Windows. Nothing reopens it until `start-kitchen.bat` is run (or the PC restarts). The front page is off too while it's closed.
  - **Restart the PC** and **Shut down the PC:** each asks first, then counts down from 5 with a big Cancel. Prefer Restart when working remotely: once the PC is off, someone has to press its power button.
  - **Turn off at 9pm** (On / Off): the PC shuts itself down at 9pm Central (`autoOffTime`, client 2026-11-06). It's **On every time the PC starts**; tap it to Off and the PC stays on until it's next restarted, even through an update. At 9pm the board shows a one-minute countdown with a big **Keep it on** (the same as switching it Off); tapping beside it or Escape doesn't stop it. Only between 9:00 and 9:30, once a night, so a PC switched on later in the evening is left alone. Test mode and development copies never turn off.
  - **Closed days** (Mitch 2026-12-03): the PC's BIOS wakes it every morning (it can't wake by weekday), so on a day the cafe is closed (not in `openDays`, or **Closed this day** in Specials) it **shuts down at 9am** (`closedDayOffTime`; `""` never) unless someone has used it that day: pressed anything on the board, or had the front page or Today open on any device. Same one-minute countdown and **Keep it on** (which, like the 9pm one, keeps it on until it's restarted), once a day, and only on a PC that was already on before 9am, so one switched on at 9:10 is left alone. Coming in on a Saturday? Tap the board or open the front page and it stays on until 9pm. A counter tablet left awake on the front page all weekend counts as someone using it.
  - In test mode (`KITCHEN_MOCK=1`) or on a development copy (`KITCHEN_DEV=1`) the power items only say what they would have done, so a laptop running the test board can't be shut down from it.
- **Sound needs speakers.** Make sure they're plugged in, set as the default output in Windows, and not muted.

## Setting up the mini PC (one time)

1. **Install Node.js** (the LTS version) from nodejs.org, and **Google Chrome** (Microsoft Edge also works). Use the default options.
2. **Copy this `kitchen` folder** onto the PC, for example `C:\KitchenBoard`. Nothing else from the repo is needed, and there's nothing to `npm install`.
3. **Get a Square access token.**
   1. Go to developer.squareup.com and sign in with the cafe's Square account.
   2. Create an application (call it "Kitchen Board") and open it.
   3. Switch to **Production**, open **Credentials**, and copy the **Production Access token**.

   Treat the token like a password. It never goes in git, an email, or a text message.
4. **Copy `config.example.json` to `config.json`** and paste in the token. `config.json` is gitignored, so updates never touch it. `skipItems` is only the starting skip list; once it's changed from the front page (Manage → Leave off kitchen tickets), that list is kept on the PC and `skipItems` no longer matters. Keep only those two settings: every other setting has a built-in default, and a line in `config.json` pins that setting so updates can't improve it. The board lists any such line when it starts and on `/check`.
5. **Double-click `start-kitchen.bat`.** It first pulls the latest board code with git (if the internet is down, it starts the version already on the PC). Then a minimized window runs the board program, and Chrome opens full-screen on the board. Press **Alt+F4** to leave full-screen. A desktop shortcut to it is fine. Running it again replaces the board program and the board window, never stacks a second one, and leaves everything else on the PC alone.
6. **Start it automatically.** Press Win+R and type `shell:startup`, then put a shortcut to `start-kitchen.bat` in that folder. Also set:
   - Settings → System → Power: **screen and sleep to Never**.
   - Windows to sign in automatically after a restart (run `netplwiz` and uncheck "Users must enter a user name and password"). Do this only if the kitchen PC is used for nothing else.
   - **Wake it every morning** in the BIOS (press **Del** while it starts; on the ZBOX, Power / ACPI → resume by RTC alarm, day **0** = every day, about 5:00am). With the shortcut and automatic sign-in above, the board comes up by itself; on closed days it goes off again at 9am (see **Closed days** under the board menu).
   - Windows Update **active hours** to cover service, so the PC doesn't restart mid-lunch.

## Updating the board

The kitchen PC runs the **`main`** branch, the same one that deploys the website. Work happens on **`dev`** and is merged into `main` to ship it (see "Branches" in the repo's CLAUDE.md). After a merge, restart the board on the kitchen PC: run `start-kitchen.bat`, restart the PC, or use **Check for updates**. Before starting, it fetches `main` and fast-forwards. The branch is set at the top of `start-kitchen.bat` (`BOARD_BRANCH`). If git isn't installed or the update fails, it says so on screen and starts the version already there. **Every start and update is timed, step by step,** in `datastart-log.txt` (asking GitHub, the download, closing the old program, Chrome, the Square item list, the first orders), and the board puts that file in the GitHub backup once its first orders are in, so a slow update can be read there and pinned to its step (client 2026-10-27). The windows these steps open close by themselves when they're done; only the minimized **Kitchen board program** window stays. `config.json` and the `data\` folder (cleared tickets, the plan, the history, photos) are never changed by an update.

**It only updates a copy that is on `main`** (or on `kitchen-board`, the branch the PC ran before 2026-10-08, which it moves to `main` once). A copy on any other branch is someone's work in progress, so it starts it as it stands and leaves git alone.

### On a development computer: `start-dev.bat`

Run **`start-dev.bat`**, not `start-kitchen.bat`. It sets `KITCHEN_DEV=1`, which means:
- **No git:** your branch and uncommitted work are left as they are. Check for updates says so instead of updating.
- **An ordinary Chrome window** on its own profile, not locked full screen. Close it like any window.
- **Demo orders** (`KITCHEN_MOCK=1`) unless `KITCHEN_MOCK` is already set. To try it against the real account in `config.json`, run `set KITCHEN_MOCK=0` first. Remember that Specials **writes to Square**.
- **The power menu and the watchdog are off**, so the board can't shut your computer down or keep reopening a window.

To make every run on your computer a development run, set it once for good: `setx KITCHEN_DEV 1`. Never set it on the kitchen PC.

### Keeping the board on screen

- **Watchdog:** the board checks in with its program every second. If it stops for 30 seconds while the program is running, the program reopens the board full screen. This covers a keyboard's Home or Back key taking Chrome to another page, a closed tab, or a crashed tab. **Close the board** ends the program too, so there's no watchdog after it. It doesn't run in test mode or on a development copy either. It waits 2 minutes between tries. Each reopen is logged in the program's window.
- **Turn the internet keys off (optional, kitchen PC only):** double-click `keyboard-lock.reg`, accept, and restart the PC. It disables the Browser Home / Back / Forward / Refresh / Search / Mail and app keys that many keyboards have, so a stray press does nothing at all. `keyboard-unlock.reg` turns them back on. Not needed once the kitchen has only a number pad.

## Training: demo orders

**Settings → Demo orders** adds a small lunch rush of practice tickets from the real menu: counter orders of different ages (so the amber and red show), two online pickups, a peanut-allergy note, a ketchup packet and drinks for the front, then a new order every minute for six minutes (so the NEW tag, the edge flash and the chime can be shown).

- They show on the board **and** the front page, dashed and tagged **DEMO**, with a purple banner on both.
- **Real orders keep showing** alongside them. A real order during training is never hidden.
- Done, Undo and Handed off all work on them, but nothing about them is saved and they never count in the stats.
- They stop by themselves after **30 minutes**, or press **End demo** in Settings.

## The front page (counter laptop or tablet)

The same orders for the counter, on any laptop, tablet or phone on the cafe wifi: `http://<kitchen PC name>:8090/front`. The board program prints the exact address when it starts, and `/check` shows it too. Bookmark it by the PC's name, not its IP address, because the router can change the address.

- **Not paid:** an order with no payment on it has a red band with how much is due, and a **Canceled** button next to Handed off. Canceled takes it off the kitchen board too; Undo in the top bar brings it back to both.
- **Ready** (green, on top): the kitchen pressed Done, so the food is coming out. It chimes once the **speaker** in the top bar is on; a muted speaker is slashed through and amber.
- **Not on the kitchen board yet** (Mitch 2026-11-19): a pickup or phone order for later that's still in the board's WAIT UNTIL row says so in a teal band, with when it goes on by itself, and a **Send to kitchen now** button for a customer who's here early. It goes on the kitchen board at once and its timer counts up from then like a counter sale, with "here early · due 12:21" under it; the front shows it as Cooking. If its time is changed in Square afterwards, it waits for the new time. (DoorDash orders waiting for a Dasher have the same button; see above.)
- **Change pickup time** (Mitch 2026-12-17): the clock at the top of an order card, on any order still cooking that isn't a DoorDash delivery (DoorDash sets those). For a customer who calls to come later or earlier, or a phone order rung up without a time in its name. Pick the new time (or +15 min, +30 min, +1 hr) and Save: the kitchen board goes by it, putting the order on a little before (`showAheadMinutes`, more for a big order) and taking it off until then if it's already there. The card says "due 12:30 PM (was 11:45 AM)", its clock stays teal, and it stays on the front page however far ahead, so it can be changed again; **Back to 11:45 AM** undoes it. Today only. **An online pickup is changed in Square too** (Mitch 2026-12-17; with `squareStatus` on, not DoorDash's own orders), so the order in the POS's Order Manager says the new time, and a box after Save says whether Square took it; if it didn't, the board still goes by the new time and the box says why. Counter orders and DoorDash orders are the board's only. **Don't count on Square telling the customer**: call them if they need to know. A time changed in Square afterwards wins. Done or Handed off already pressed stays pressed. Kept in `data\state.json` (`newTime`).
- **Cooking:** still on the kitchen board. A pickup counts down to its pickup time; a counter order counts up from when it was rung.
- **Add from the front:** a counter sale's skip-list items (drinks, chips) and any condiment packets: what the counter puts in the bag. A Square modifier with **"packet"** in its name ("Ketchup packet") is moved off the kitchen ticket and onto this list, totalled across the order. Online and DoorDash orders have no such list: the kitchen bags them whole. Tap a line to tick it off while bagging. Ticks are kept on that device only.
- **Online orders** say whether they've been marked ready in Square ("Marking it ready in Square…" for the few seconds after Done). With `squareStatus` on, **Handed off** is what marks them picked up in Square; an order stays on the front page until someone presses it.
- **An online or DoorDash order of only drinks or chips** goes on the kitchen board like any other order (those items on the ticket), and shows as Cooking here until the kitchen presses Done. A counter sale of only those doesn't show anywhere, because it's handed over as it's rung up.
- **Handed off** on a ready order clears it from the front page only; it never touches the kitchen board. **On an order still cooking it's held, not tapped** (client 2026-11-10): the button says **Hold to hand off**, fills green over a second, and a quick tap only says to hold it. Held, it presses the kitchen's **Done** too, so the order leaves the kitchen board as well (for when the kitchen forgot Done). **Undo** in the top bar lists today's hand-offs; click one to bring it back, on the kitchen board too if the hold took it off there. **A wrong Handed off can always come back** (client 2026-11-10): an online or DoorDash order the board has already marked picked up in Square is kept, so the front's Undo, or the kitchen's Undo on its Done, still brings it back (Square stays at picked up; the card says so). The kitchen's Undo of a Done puts a handed-off order back on the front page as well, where it stays until it's handed off by hand.
- **Pin and minimize** (the two small buttons on each card's top right; Mitch 2026-11-08, for a big order that isn't picked up straight away). **Pin** puts the order first in its list (Ready or Cooking), marks it PINNED and stops it clearing itself; it's kept on the kitchen PC, so every device shows it, until it's unpinned or handed off On the kitchen board the same order shows PINNED with no clock, below the numbered rows, and its times aren't counted (clicking a ticket's time on the board pins it the same way). **Minimize** folds the card to its name, status and one line (how many items, from the front, not paid, a note); tap the card to open it again. Minimized is per device, like the ticks.
- **Filter** (the button in the top bar; client 2026-11-10, so a third person on their phone sees only the bags they're packing): it opens a small menu of **All**, **To go** (to-go orders, and For Here ones with items to go), **DoorDash**, **Online** (Square Online) or **For here**, each with how many there are now; pick one and press **Apply**, or **Clear** for all. While one is on, the button is cream and says which ("Filter: DoorDash"). It's per device and remembered, so one phone can stay on DoorDash while the counter sees everything. An address ending `?show=doordash` (or `togo`, `online`, `here`) opens on that one, for a home-screen icon of its own; after that the button decides.
- **Ready orders clear themselves** after 10 minutes if nobody presses Handed off (`autoHandoffMinutes`; the Ready heading says so). They go on Undo, marked "cleared by itself", and one brought back stays until it's handed off by hand, as does a pinned one. Two kinds never clear themselves: a **not paid** order, and an **online or DoorDash order** (its Handed off tells Square it was picked up; with `squareStatus` off, only one not yet marked ready in Square).
- **Today**, under the orders: how many orders so far, breakfast vs lunch (before or after 10:30am, by when it was rung up or due; 11am until 2026-11-06, and saved days are split at 10:30 too), counter vs online, average and longest time in the kitchen (from when it went on the kitchen board to Done, so a pickup or phone order for later counts from 15 minutes before its time and a DoorDash order from when it stopped waiting for a Dasher; if a ticket is undone and Done again, the time it sat cleared doesn't count. Until 2026-10-21 counter orders only, from when they were rung), and the most ordered items. Canceled orders and unpaid open checks aren't counted. Sales and comparisons with other days are on the owner's phone page, `/today` (below).

Only the front page, its Handed off and Undo, the PIN-protected Manage actions and Today's report (`/today`) answer other devices. The kitchen board, `/check`, Done, the power menu and updates answer the kitchen PC alone.

### On a phone, like an app

The front page works on a phone on the cafe wifi: the orders stack in one column, and Manage opens full screen.

- **Put it on the home screen.** iPhone: open the front page in Safari, tap Share, then **Add to Home Screen**. Android: open it in Chrome, tap ⋮, then **Add to Home screen**. The icon is a cream C on teal, named "Café Front". On an iPhone it opens full screen, with no address bar. Android may open it in an ordinary Chrome tab, because the kitchen PC isn't on https; it works the same.
- **If the phone can't find the PC by name** (`http://kitchen-pc:8090/front`), try the name with `.local` on the end (`http://kitchen-pc.local:8090/front`). Phones often don't know Windows names without it.
- **Remember on this device**, under the PIN, keeps the PIN on that phone, so Manage opens straight to its menu. Use it on your own phone only. **Forget the PIN here** at the foot of the Manage menu removes it, and a phone forgets it by itself if the PIN is changed in `config.json`.
- **Only on the cafe wifi**, unless the phone has Tailscale (see "Away from the shop: Tailscale"). The kitchen PC isn't open to the internet, on purpose, so without it the page doesn't open from home or on mobile data.

### A fixed address for the front page (for the iPad's bookmark)

The router hands out addresses and can give the kitchen PC a different one after a restart, which breaks a bookmark made by address. The fix is a **DHCP reservation** in the router: it tells the router to always give the kitchen PC the same address.

1. **Find the PC's address and hardware address.** Start the board: its program window prints `or by address: http://192.168.1.117:8090/front (Ethernet, hardware address 70:85:c2:…)`, and **http://localhost:8090/check** shows the same. Use the line for the connection the PC actually uses (Wi-Fi or Ethernet).
2. **On Wi-Fi only: turn off random hardware addresses**, or the PC shows the router a different one now and then: Settings → Network & internet → Wi-Fi → the cafe network → **Random hardware addresses: Off**. Then restart the board and read the hardware address again. A cable (Ethernet) to the router avoids this and is steadier for the kitchen anyway.
3. **In the router's admin page** (its address and password are usually on a sticker on the router, often http://192.168.1.1), find **DHCP reservation**, "Address reservation" or "Static lease" (under LAN or DHCP settings). Add the kitchen PC by its hardware address, with the address it has now. Save.
4. **Bookmark it on the iPad:** `http://<that address>:8090/front` in Safari, then Share → **Add to Home Screen**.

If the router has a **local DNS / hostname** setting, a name like `kitchen` pointing at that address works too (`http://kitchen:8090/front`); many home and ISP routers don't have one, and the reservation is what matters either way. Without router access, the PC can be given a fixed address itself (Settings → Network → the connection → IP assignment → Edit → Manual), but pick one outside the router's DHCP range or two devices can end up with the same address; ask whoever manages the router first.

### Setting it up (one time, on the kitchen PC)

1. **Allow it through Windows Firewall.** In PowerShell **as administrator**:
   ```powershell
   New-NetFirewallRule -DisplayName "Kitchen board front page" -Direction Inbound -Program (Get-Command node).Source -Protocol TCP -LocalPort 8090 -Action Allow -Profile Private
   ```
   Do this before the board next starts. Otherwise Windows pops up its own firewall question over the full-screen board.
2. **Set the cafe wifi to Private** on the kitchen PC: Settings → Network & Internet → the wifi or Ethernet connection → Network profile: **Private**. On a Public network the rule above doesn't apply, and the front page won't load from other devices.
3. **Restart the board** (Check for updates, or restart the PC). The program window then says `Front page for the counter: http://…/front`. Open that address on the laptop.

Settings in `config.json`, both optional:

| Setting | Default | What it does |
|---|---|---|
| `frontOnNetwork` | `true` | `false` keeps everything on the kitchen PC; `/front` then works only there. |
| `frontKey` | none | If set, other devices must open `/front?key=<the key>`. Bookmark the full address. Worth setting if customers ever share the staff wifi. |
| `autoHandoffMinutes` | `10` | Ready orders leave the front page by themselves after this long (see above). `0` turns it off. |
| `squareStatus` | `true` | The board marks online and DoorDash orders Ready in Square after Done, and picked up after Handed off (see "Square is told"). `false`: the board only reads from Square. |
| `readyDelaySeconds` | `10` | How long after Done (or Handed off) Square is told: the time to Undo. |
| `descriptions` | Lunch Special: `Served from 11am.`, Soup of the Day: `Starting at 11am.` | The words each daily item's description ends with (see "Descriptions in Square"). `{}` leaves the descriptions alone. |
| `dailyPhotos` | `true` | Each morning Lunch Special's and Soup of the Day's picture becomes a photo of the day's dish (see "Photos in Square"). `false` leaves the pictures alone. |
| `itemPhotos` | `true` | A photo saved by Photo post for any other item in Square becomes that item's picture, the newest one (see "Photos in Square"). `false` leaves them alone. |
| `photoPlaceholders` | `placeholders/soup-of-the-day.png` for Soup of the Day only | The picture for each daily item on a day its dish has no photo. Leave an item out to show nothing of ours on those days. Lunch Special is left out (see "Photos in Square"); `"Lunch Special": "placeholders/lunch-special.png"` puts its card back. |
| `specialsUrl` | `https://lvcafetogo.com/specials.json` | Where **Specials** reads the website's specials from. `""` turns that off. |
| `openDays` | `[1, 2, 3, 4, 5]` | The days Specials lists (0 is Sunday, 6 Saturday). |
| `updatePin` | none | Turns on **Manage** on the front page: enter the PIN once, then pick a job from the menu: the everyday seven (Specials, Reservations, Desserts, Photo post, Signs, Cash tips, Tax exempt) are tiles at the top, and the rest fold away under **Numbers** (Today's report, Print a report and its daily email, Reports, Survey) and **Tools** (Leave off kitchen tickets, Saved photos, Back up now, Check for updates, Reset for the day); a phone remembers which of the two are open (Mitch 2026-11-08). Back returns to the menu; closing the panel forgets the PIN, unless **Remember on this device** was ticked. With this PIN it can set the **Specials** for today and the days ahead (see below), make a **Photo post** (see below), change the **Desserts** (see below), delete test shots or move the photos to GitHub in **Saved photos** (see Photo post), **Back up now** (the backup below, on demand; the board and orders carry on while it runs), change what to **Leave off kitchen tickets** (every Square category with its items; tick an item, or a whole category), **Check for updates** (the board's own update, installed quietly as on the board; see Settings above) or **Reset for the day** (same as the board's, including the clear-the-board option), or see **Reports** (see below), **Print a report** (see below), or open **Today's report** (see "Today's report"). Five wrong PINs in 10 minutes locks it for 10 minutes. Without it, Manage says it isn't set up. Example: `"updatePin": "2468"`. |

## Today's report (`/today`)

How the day is going, on the PC or the owner's phone, at the shop or away from it: `http://<kitchen PC name>:8090/today`, or **Manage → Numbers → Today's report** on the front page (called Today on the phone until 2026-11-08). On a phone it's one column; on a PC the numbers are on the left and the reservations and open orders on the right, with **Front page** in the top bar. Read-only: nothing on it presses Done or Handed off.

- **At the top, behind the PIN** (the Manage PIN; sales are the owner's business, not the counter's): net sales so far with the order count, average ticket and the day's tips, and how that compares with **last week's same day by this time** ("▲ $45 (12%) ahead of last Mon by now"). Pickups already booked for later today are listed apart, so a morning is compared with a morning.
- **The day's split:** breakfast / lunch, counter / online, to go / for here, and time in the kitchen.
- **Compared with:** today, last week's same day and a usual one (the average of up to four of them) up to this time, then those days' whole-day totals, then this week so far against last week's to the same day and time. A day the board never ran is missing from the history, so it isn't compared; the first weeks after this update show less.
- **Busiest hours:** orders per hour today, last week's same day beside each.
- **Most ordered today** (top ten), then **on the board now**: every open order as the front page has it, with how long it's been cooking or when it's due. It checks every 5 seconds while the page is open, the numbers every 30, and nothing while the phone is locked.
- **The numbers are the board's own count**, the same as Reports: Square's **Net sales** (what the items sold for after discounts, without tax, tips or gift cards sold), as Square's Dashboard shows them. Until 2026-10-27 it was each order's total, tax and tips in, about 15% over Square's; the board fills in Net sales for those days from Square once, when it starts. Square counts a sale on the day it's paid and the board on the day it's made (a pickup paid the night before), and a refund isn't taken off, so a day can still differ a little. Canceled, test and demo orders aren't in it. Square's Dashboard has the official sales, and it's the place to look when the kitchen PC is off.
- **The PIN** is asked once; **Remember on this device** (ticked) keeps it, shared with the front page's Manage on the same phone or PC. A changed PIN is forgotten by itself and asked again, never tried over and over (five wrong PINs would lock Manage for 10 minutes).
- **On the home screen** it's its own icon, "Café Today" (Share → Add to Home Screen, as for the front page).

### Away from the shop: Tailscale (one time)

The kitchen PC stays closed to the internet. **Tailscale** (free for personal use) joins the owner's phone and the kitchen PC in a private network of their own, so the phone reaches the PC as if it were on the cafe wifi, from anywhere, and nothing else can. No router settings, no port opened, no token or sales figures copied anywhere: the numbers never leave the PC except to the phone asking for them. It also brings the front page and Manage (Specials, Photo post, Reports) to the phone away from the shop.

1. **Make a Tailscale account** at tailscale.com (Personal, free). Sign in with the owner's own Google, Microsoft or Apple account.
2. **On the kitchen PC:** install Tailscale for Windows from tailscale.com/download, sign in with that account. In the Tailscale icon by the clock, turn on **Run unattended** (Preferences), so it connects after a restart without anyone at the PC.
3. **Stop its sign-in running out:** on login.tailscale.com, **Machines** → the kitchen PC → ⋯ → **Disable key expiry**. Otherwise it signs out after 180 days and someone has to sign it in again at the PC.
4. **Let the phone in through Windows Firewall.** In PowerShell **as administrator** (only Tailscale's own addresses, on any network profile):
   ```powershell
   New-NetFirewallRule -DisplayName "Kitchen board over Tailscale" -Direction Inbound -Program (Get-Command node).Source -Protocol TCP -LocalPort 8090 -RemoteAddress 100.64.0.0/10 -Action Allow
   ```
5. **On the phone:** install the Tailscale app, sign in with the same account, and switch it on. (iPhone: Settings in the app → **VPN On Demand**, so it connects by itself.)
6. **Open `http://<kitchen PC name>:8090/today`**, using the PC's name as the Tailscale app lists it under Machines (or its `100.x.x.x` address there), and add it to the home screen. With `frontKey` set, add `?key=<the key>`.

- **Only devices signed in to that Tailscale account** reach it. Never turn on **Funnel** or share the kitchen PC from the Tailscale admin page: either would open it to other people. A lost phone: remove it under Machines.
- **The kitchen PC must be on** and the board running. After closing (or if the page says it can't reach the kitchen PC), Square's own Dashboard app has the sales.

## When an order doesn't show up

Open **http://localhost:8090/check** in a normal Chrome window. Alt+Tab out of the board, or press Alt+F4 and reopen it with `start-kitchen.bat` afterwards. The page lists every order Square sent on its last check. For each one it says whether it's on the board, and if not, why: cleared with Done, every item on the skip list, pickup still more than an hour away, and so on. It also shows the current skip list and whether the Square catalog (needed to skip whole categories) could be read.

- **Raw** next to an order on `/check` shows it exactly as Square sent it: what to look at when the board reads something the POS recorded in a way it doesn't expect yet.
- **A ticket says TO GO when it should say FOR HERE, or the other way round:** the "Board type" column says which the board decided, and "From Square" shows what it was decided from. The POS records "To Go" as a PICKUP fulfillment; an order with no fulfillment, or any other kind, counts as for here.

- **If the order is missing from the list entirely**, Square didn't return it. Check the location shown at the top of the page, and check that the token belongs to the cafe's Square account.
- The minimized **"Kitchen board program"** window logs every new order it sees the same way, along with any errors from Square.

## Trying it without Square

From a command prompt in this folder:

```
set KITCHEN_MOCK=1
start-kitchen.bat
```

This shows fake orders under a purple TEST MODE banner (the demo's purple: practice, not a problem) and adds a new one every 45 seconds, so you can hear the chime. Test mode also makes up four weeks of history before today (in `stats-history-mock.json` only), so `/today` and Reports have something to compare with; they need `updatePin` in `config.json` (or a test config: `set KITCHEN_CONFIG=<a file with "updatePin">`). Bumps in test mode go to `state-mock.json` and never mix with real ones.

To test without sound (on another computer, say), also run `set KITCHEN_MUTE=1` before `start-kitchen.bat`, or just tap the speaker icon. A muted speaker shows as a filled cream button, so a silent board can't go unnoticed. To silence the kitchen PC for good, add `"sound": false` to `config.json`, but the chime is how a new order gets noticed, so leave it on there.

## Tests

`npm test` (or `node --test` in this folder) checks the rules that turn Square's orders into tickets: names, table numbers, to go and for here, the to-go split, items added to an order, packets and the skip list, online and DoorDash, which screen a ticket is on, and the specials' words in Square. No `npm install` needed. The tests run on demo orders, with `config.example.json`'s settings and a scratch folder for the board's own files, so they never touch Square, `config.json` or this PC's files. Add a test when an order surprises the board: copy its **raw** copy from `/check` into a test, minus names.

## Files

| File | What it is |
|---|---|
| `server.js` | Polls Square every 5 s (5 min after hours) and serves the board on `http://localhost:8090`. It only listens on the PC itself, not the network, and the power menu and update check only answer the board page itself. |
| `lib\` | The board program's parts, one file per job (config, Square, tickets, specials, stats, routes…); `server.js` lists them. Nothing to install. |
| `tests\` | The tests (see "Tests"). |
| `backup-tools\` | `read-history.js` and `HOW-TO-READ.md`, copied into the GitHub backup with each push (see "Reading the backup"). |
| `board.html` | The kitchen screen. |
| `front.html` | The front page for the counter (`/front`). |
| `today.html` | Today's report (`/today`), for the PC or the owner's phone: the day's numbers, the reservations and the open orders. |
| `google-script\Code.gs` | The reservations' Google Apps Script, pasted into the cafe's Google Sheet (see "Reservations"); it also sends the emailed report. Not run on this PC. |
| `front\` | The front page's Manage jobs, one file each (Specials, Reservations, Photo post, Saved photos, Reports, Print a report, Signs, Tax exempt, Cash tips, Desserts, Leave off kitchen tickets), and the Manage panel's styles. |
| `kitchen.css` | The colours, fonts and base styles every screen shares: House style (see "The look"). |
| `christmas.js`, `christmas.css` | The December lights and snow on the board and the front page (see "The look"). |
| `config.json` | The token and settings. Only on the kitchen PC; gitignored. |
| `data\` | This PC's own files, made by the board; gitignored, never touched by an update (see "The data folder and backups"). |
| `wordmark.svg` | The Café wordmark drawn into Photo post's pictures. |
| `icon-*.png` | The front page's home-screen icon. |
| `start-kitchen.bat` | Pulls updates from `main`, starts the program (restarting it if it ever stops), and opens Chrome in kiosk mode. Replaces any copy already running. `start-kitchen.bat window` only reopens the board window (what the watchdog runs). |
| `start-dev.bat` | `start-kitchen.bat` for a development computer: no git, a normal window, demo orders. See "Updating the board". |
| `keyboard-lock.reg`, `keyboard-unlock.reg` | Turn the keyboard's internet and app keys off / back on. Kitchen PC only, then restart. |
| `stop-board.ps1` | Run by `start-kitchen.bat` before it starts anything: stops the old board program (its loop and node) and the old board window, found by what they are rather than by window title, which Windows Terminal hides (that left an old program running and windows piling up, 2026-10-27). |
| `focus-board.ps1` | Run by `start-kitchen.bat` after Chrome opens: brings the board window to the front so the number pad types into it, not into a console window. Tries for 20 seconds; if it can't, click the board once. |

### The data folder and backups

Everything the board makes on this PC is in `data\`. Before 2026-10-13 these sat loose in the kitchen folder; the first start on the new code moved them in by itself.

| File | What it is |
|---|---|
| `state.json` | Which orders have been cleared, and the skip list. |
| `start-log.txt` | Each start and update, step by step with the time (`start-kitchen.bat` and `lib/startlog.js`), the last 400 lines. Nothing about orders or customers; goes to the GitHub backup. |
| `specials-plan.json` | Specials: the days ahead, the words for each day's photo, and which days are in Square already. |
| `stats-history.json` | Every day's orders and numbers, for Reports. Never deleted, and **the only copy of the kitchen times**. |
| `reservations.json` | Reservations: every table booked or asked for, with names and phone numbers. |
| `drawer-check.json` | Which mornings the drawer check ran and what it found (see Drawer check). |
| `cash-tips.json` | The tip jar's count for each day (Manage → Cash tips). Backed up here and to `backupDir`, not to the GitHub backup. |
| `cookies.json` | The cookie counts set in Desserts each day, as what was baked (Cookies, in the report). Backed up here and to `backupDir`, not to the GitHub backup. |
| `tax-exempt.json` | Veterans' exemption numbers against tax-free sales (Manage → Tax exempt). Backed up here and to `backupDir`, **not** to the GitHub backup. |
| `surveys.json` | The customer survey's answers (Manage → Survey). Ratings and comments; a first name only where the customer said a comment may be shared; never contact details. Backed up here and to `backupDir`, **not** to the GitHub backup. |
| `photos\` | Photo post: the photos and finished posts kept for the website, with `photos.json`. |
| `backups\` | The daily copies, below. |
| `offsite\`, `backup-key` | Backup to GitHub, below: the repo's clone and this PC's key for it. |

**Backups.** When the board starts, again at 2pm (closing) if it's still on, and whenever **Manage → Back up now** is pressed, it copies `stats-history.json`, `specials-plan.json`, `state.json`, `reservations.json`, `surveys.json` and `tax-exempt.json` into `data\backups\<date>\`, keeping the last 30 days. That covers a bad write or a deleted file, not a dead PC. For that, set **`backupDir`** in `config.json` to a folder off this PC's drive: a USB stick left plugged in (`"backupDir": "E:\\Kitchen backup"`, with two backslashes), a OneDrive folder on the Kitchen account, or a share on another PC. The same dated copies go there, plus every Photo post photo (`photos\`). If it can't be reached (the stick is out), the program window says so and the board carries on. `/check` shows when each place was last written.

**Backup to GitHub (the copy off this PC).** Set **`backupRepo`** in `config.json` to a private GitHub repo and the same backup is pushed there each time: one file per day of this month's history (`history\<date>.json`, one order a line), each finished month zipped into one file (`history\<month>.json.gz`: October 2026 went from 780 KB to 72 KB), the plan, `state.json` and the Photo post photos, with every earlier version kept by git. It can be read from any computer, and Claude can read it for reports. The PC never signs in to GitHub; it makes its own key, which can write to that one repo only:

1. On GitHub, make a **private** repo with nothing in it (no README needed), e.g. `CafeKitchenData`.
2. On the kitchen PC, add `"backupRepo": "git@github.com:<you>/CafeKitchenData.git"` to `config.json` (the repo's web address works too) and restart the board.
3. Open `localhost:8090/check`. The **Backup** line shows *This PC's backup key* (`ssh-ed25519 …`). Copy all of it.
4. On GitHub: the repo's **Settings → Deploy keys → Add deploy key**, paste it, tick **Allow write access**, Add key.
5. Within 10 minutes the board tries again and `/check` says when it pushed; the repo fills in.

The key is `data\backup-key` (and `.pub`); the clone it pushes from is `data\offsite\`. If the PC is ever replaced, delete the old key from Deploy keys and add the new PC's.

To put a file back: close the board, copy it from a dated folder into `data\`, start the board. For the history from GitHub: in a clone of the repo, `node tools/read-history.js --restore stats-history.json`, then copy that file into `data\` with the board closed.

**Reading the backup.** Each push also puts `tools/read-history.js` and `HOW-TO-READ.md` in the repo, from `kitchen/backup-tools/` here (edit them there: the board rewrites the repo's copies and its README). In a clone, `node tools/read-history.js 2026-10` sums up a month (days, totals, the slowest orders, by hour, top items, the Lunch Specials), `--csv` and `--items` write spreadsheets, and HOW-TO-READ.md says what every field means.

## Specials (Manage on the front page)

Today's specials and the days ahead on one screen (until 2026-10-09 they were two: Today's specials and Plan the week). **Each morning the board puts that day's specials into Square by itself**, as soon as it starts (or, if it was left on overnight, within a minute of midnight). Nothing has to be opened on the day. The items are the ones named in `dailyItems` in `config.json` (default: Lunch Special and Soup of the Day; names exactly as in Square. Salad of the Day was dropped 2026-10-09: when a special comes with a salad, the special says so).

- **The deli salad that changes (Mitch 2026-12-14):** one item in Square, **Deli Salad of the Day** (`saladItem`; added to the daily items by itself), in Sides and on Square Online once by hand, so a new salad never needs a new item. Today's Specials has a box for it: type what it is ("Twice Baked Potato Salad") and save, and that goes in its variation name (the ticket says which), its description, Lunch Special's swap lists and the hot sandwiches' list (not the Special Side). It **stays from day to day** until changed. **Empty the box and save to make it sold out**: the board counts it in Square at 0, so the till and online ordering show it sold out; a salad puts the count at `saladCount` (99) when it's at 0, and leaves a count set by hand alone.

- **Hot sandwiches get the special's sides (Mitch 2026-12-02):** each morning, with the special's sides, the board adds them and the day's extra sides (the website's and those typed in Specials, Mitch 2026-12-09) at the end of Square's **Hot Sandwich Side** list ($0) and takes the day before's off (`hotSideList` in config, "" to stop). The list's own options are left as they are; a side it already has isn't added twice.
- **Spelling (Mitch 2026-12-02):** after a save, a word the website's spelling check doesn't know is named in an amber box with a guess ("Check the spelling: Thu, Dec 10: "Krout" (Kraut?)"). The day is saved anyway: fix it and save again. A word that's right but new goes in the website's `src/_data/words.json` (ask Mitch). A side typed "Veggie" is saved as "Vegetable of the Day". Both need the website beside the board (`src/_lib/spelling.js`, `specials-caption.js`).
- **One row per day the cafe is open**, today first and open. Tap a day to open it. It shows only what's typed every week (Mitch 2026-11-13): **Main dish**, its **Comes with**, and **Soup of the day**. Everything else is folded under **More**, which says what's in use there ("in use: extra sides, photo"), so nothing set is out of sight:
  - **Closed this day** (Mitch 2026-11-18: Thanksgiving and Black Friday), with the reason if typed ("Thanksgiving" reads "Closed for Thanksgiving"): the day's dishes aren't kept and nothing goes into Square that day (it's put in as a day with nothing planned). **Message for the day** ("Happy Thanksgiving!"), closed or not. Both go to the website like the rest of the day: the /menu box (and the line at the top of every page for a closed day), the weekly post and its caption, and the specials signs; and the week's handout on Signs.
  - **Main dish and Soup of the day**, by name (Lunch Special and Soup of the Day in Square). (An item added to `dailyItems` with "Salad" in its name shows on today only, as it is decided on the day.)
  - **Comes with**, under the special: **Choice of side**, or **These sides** with commas between ("Mashed potatoes & gravy, green beans"). Two sides with **"or"** between ("Tossed salad or cooked broccoli") are one side the customer picks. Days from the website bring this with them. **It sets the side lists on Lunch Special in Square each morning** (below, "Sides in Square").
  - Under **More**: **Extra sides today** (client 2026-10-29): sides to offer beside the day's own, commas between ("Twice baked potato casserole", yesterday's being sold off). They go at the top of Side 1–3's swap list and on the **Special Side**. Tick **Counter only** to keep them off online ordering (Square's Hide on Square Online, set by the board); the till still has them. The website's own extra sides for the day are listed above the box and always apply. Saved apart from the day, so a website day stays the website's.
  - Under **More**: **Preset Modifiers**: Square's own modifier lists, such as **Add** and **Toppings** (client 2026-10-27). Pick one from the dropdown to put it on Lunch Special that day (✕ takes it off); the till and online ordering offer it, and it's off on a day without it. The lists stay as they are in Square (options, prices, how many can be picked); make or change them there. Picked for a dish, they come back by themselves the next time that dish is on ("as last time for this dish"). A sandwich no longer gets Add and Toppings by its name (that ran 2026-10-28 to 10-29): they go on only when picked, and Add and Toppings (`sandwichLists`) are switched off on every other day. A list never picked here and not one of those is never touched (the Dressing, Drinks), and neither are the board's own (Side 1–3, Specials Modifiers).
  - Under **More**: **Specials Modifiers** (client 2026-10-29): the day's own options, typed, commas between: "No onion, Add mayo, Extra cheese +$1". The board makes them one list on Lunch Special, **Specials Modifiers** (`modifiersList`), pick any, at the top above the sides (client 2026-11-03; after the sides and the dressing until then), so each one prints on the ticket. Free unless it ends in a price (`+$1`, `+1`, `$1.50`). Typed for a dish, they come back the next time that dish is on; emptied for a day, that day has none. A day with none typed takes the website's (its `leaveOff`, as "No ...", and its `modifiers`), and the list is off on a day with nothing.
  - Under **More**: each item's **Photo** (below, "Photos in Square") and **Words under the photo, for Photo post**: what Photo post writes under the picture of that day's special. Left empty, Photo post words it from Comes with ("Served with mashed potatoes & gravy and green beans", or "With choice of side"). These words are kept apart from the day, so writing them doesn't stop the website updating it, and they never go to Square or the website.
  - Under **More**: **Prices**, folded away: a box per size. **A blank price keeps whatever Square has** (shown faintly, or "at the till" when the till asks for one). Type a price only when it changes that day. To make an item ask for its price at the till, change it in the Square Dashboard.
- **What it is today goes into Square** as part of the item's size names, so it prints on the kitchen ticket and the receipt after the item name: Lunch Special's one size becomes "BBQ Ribs", and the soup's sizes become "Cup · Chicken Dumpling" and "Bowl · Chicken Dumpling". The item's own name never changes.
- **Today** shows the names Square has right now, so a change made in the Dashboard isn't saved over, and whether today's specials are in Square yet. Saving today puts them in straight away. If Square refuses (no internet, say), it says so and the board tries again every 5 minutes.
- **Days come in from the website by themselves.** Every half hour the board reads the specials the website publishes (`specialsUrl`, built from the site's `src/_data/specials.json`, the same days as the /menu box and the Facebook post). The plate goes into Lunch Special and the soup into Soup of the Day. They're tagged **From the website**.
- **Days saved here go onto the website by themselves** (Mitch 2026-11-13; setup below, "Specials onto the website"). Saving pushes the backup straight away, with `site-specials.json` in it: every day tagged **Set here** from today on (main dish, sides or choice of side, soup, and the plate's price if one is typed). The website's **Specials from the kitchen board** Action reads it twice a day, after the 2pm backup and at the end of the day (Mitch 2026-11-13: not every half hour), writes those days into `src/_data/specials.json` on `main` and deploys, so the /menu box, the weekly Facebook post and the signs follow then. With nothing new it deploys nothing. A day that can't wait: Actions > Specials from the kitchen board > Run workflow. Once the website lists the day from that save, the board tags it **From the website** again, so a fix made on the website later (a typo, a note, extra sides: by hand, by Claude, or with Fix something in the weekly post's approval email, `facebook/README.md`) comes back here as usual. Saving the day here again sends it again, and that save wins.
- **The website never overwrites:**
  - **today**, once it's in Square (and no earlier day). **Its sides are the exception:** fix them on the website and they reach Square's side lists within half an hour, or at **Check for updates** (client 2026-10-19). The plate's and the soup's names stay as they went in;
  - **a day changed here**, tagged **Set here**, until the website has it (above). Until then the website's copy of that day is ignored.

  So putting next week on the website mid-week changes nothing for this week. A day the website still lists can't be blanked here (clearing it lets the website's copy back in on the next read); change it on the website instead, or type something else here.
- **A day with nothing planned** puts the plain names back ("Regular", "Cup", "Bowl") that morning, so yesterday's plate never prints on today's tickets. Prices are left alone. A board that has never had a plan leaves Square alone.
- **What it writes to Square** is narrow: nothing but those items' prices and size names, and the side lists below. It reads each item fresh before saving, and if someone changed the item in the Dashboard a moment before, Square refuses the save and the front is asked to open it again, so nothing is overwritten. A mistyped price saves nothing at all.
- The plan is kept in `data\specials-plan.json` on the kitchen PC (gitignored). The program window logs every day it reads from the website and every write to Square.

### Specials onto the website (one time)

The website reads the days typed here from the board's GitHub backup ("Backup to GitHub"), with a key that can only read that one repo. On any PC with Git:

1. Make the key: `ssh-keygen -t ed25519 -N "" -C "website reads specials" -f kitchen-data-read` (two files: `kitchen-data-read` and `kitchen-data-read.pub`).
2. The backup repo on GitHub → **Settings → Deploy keys → Add deploy key**: title "Website reads specials", paste all of `kitchen-data-read.pub`, and leave **Allow write access off**.
3. The website's repo (TheCafeSite) → **Settings → Secrets and variables → Actions**:
   - **Secrets → New repository secret**: name `KITCHEN_DATA_KEY`, value all of `kitchen-data-read` (the file without `.pub`, from `-----BEGIN` to the `END` line).
   - **Variables → New repository variable**: name `KITCHEN_DATA_REPO`, value the backup repo as `owner/name`.
4. Delete both key files from the PC.
5. Test: **Actions → Specials from the kitchen board → Run workflow**. Its log says "Nothing new from the board", or which days it put on the website. Before the board has pushed `site-specials.json` once (it does at its next start, 2pm, or any Specials save), it says so.

Until steps 2–3 are done the Action says "Not set up yet" and does nothing; specials typed on the website still reach the board as before.

### Sides in Square

Each side the special comes with is its own modifier list on **Lunch Special** (`sideItem`): **Side 1**, **Side 2**, **Side 3** (`sideLists`). Every morning, with the special and the soup, the board rewrites them from that day's **Comes with**, so the counter, Square Online and DoorDash all offer the same thing (client 2026-10-11):

| Comes with | On Lunch Special |
|---|---|
| Set sides: "Mashed potatoes & white gravy, corn" | Side 1 = **Mashed Potatoes & White Gravy** (picked already), Side 2 = **Corn** (picked already), each then lists the plate's other side (to double up on one, 2026-11-12), then the deli salads |
| A side with "or": "Tossed salad or cooked broccoli" | Side 1 = Tossed Salad, Cooked Broccoli, then the deli salads, **nothing picked**: the counter or the customer picks one (no Chef's Choice, client 2026-10-29) |
| Choice of side, "Picked unless they choose: Tossed Salad" | Side 1 = the deli salads, **Tossed Salad picked already**; the sides sign boxes it and lists the rest to swap it for (Mitch 2026-11-17) |
| Choice of side, that box empty | Side 1 = the deli salads, **nothing picked**: the customer or the counter picks. Chef's Choice is gone (2026-11-17); type it in the box to have it back, picked |
| Nothing | the side lists switched off |

- **Nobody has to tap anything.** Each list is pick one, with the day's side picked already (marked on the option itself and on Lunch Special; the catalog calls use Square API 2025-05-21, as older versions got the pick wrong and Side 1 came up empty, 2026-10-19), so a plain Lunch Special comes as planned, and its sides print on the ticket. Tap a deli salad in Side 1 or Side 2 to swap that one side. The exceptions are a side with "or" and a choice of side with no default: nothing is picked, so the till and online ordering ask which, and the description says "Pick your side below."
- **The deli salads** are the website's `swapSides` in `/specials.json`, which is menu.json's Deli Salads row. Change them there; the board reads them with the specials.
- **The side lists come first** on Lunch Special after Specials Modifiers, Side 1 to Side 3, and its other lists (Dressing) after them, so the dressing is asked after the sides (client 2026-10-13). The board puts them in that order whenever it writes the sides.
- **A cup of the day's soup** comes last in every list, as **Soup of the Day** (the kitchen knows which), when the website's `soupSide` is on (client 2026-10-13). A day with no soup planned has none.
- **A day's extra sides** (`extraSides` on that day in the website's `specials.json`, "just for today", or typed in Specials under **Extra sides today**) come first, before the deli salads, that day only, and are on the Special Side too (2026-10-29). The plate's own sides don't need listing there to double up: every list offers the plate's other sides by itself (2026-11-12). They're the one part of a day the website can still change once today is in Square: they reach Square within half an hour, or at Check for updates.
- Every option is $0 (the price covers the sides). A list the day doesn't need is switched off on the item, not deleted, and a list is made the first time a day needs it. A day with more sides than lists logs which one can't be swapped.
- The deli salads sold on their own are separate items in Square (Sides), one button each; these lists are only the swap on the special.
- **At the counter only** (client 2026-10-29): a day's `counterOnly` in the website's `specials.json` (`["Twice Baked Potato Casserole"]`, yesterday's, sold off) hides those sides from online ordering that day, as does **Counter only** under Extra sides today in Specials: Square's **Hide on Square Online** on that option in Side 1–3 and the Special Side, set by the board, so the till still offers it. Lunch Special's description leaves it out. Read like extra sides: even for today once it's in Square, within half an hour or at Check for updates. Whether DoorDash honours it isn't confirmed.
- **Specials Modifiers** (`modifiersList`): typed in Specials (above), or a day's `leaveOff` (`["Bacon"]` on a Chicken Bacon Avocado Wrap day, as **No Bacon**, client 2026-10-18) and `modifiers` (`["Add Mayo", "Extra Cheese +$1"]`) in the website's `specials.json`. One list on Lunch Special, pick any, at the top, above the side lists (client 2026-11-03). The website's are read like extra sides: even for today once it's in Square, within half an hour or at Check for updates. It took over from the **Leave Off** list (`leaveOffList`) on 2026-10-29, which the board now only switches off. **A plate that is one of two** ("Cranberry Chicken Salad or Cranberry Ham Salad Croissant", client 2026-11-05) lists each as a Specials Modifier; on the ticket the one picked takes the place of the plate's long name ("Lunch Special · Cranberry Ham Salad", with "On Wheat" under it if a bread was picked). With none picked the long name stays, so the cook asks. A modifier counts as one of them when the plate's name has "or" in it and every word of the modifier is in that name (`isVersion` in the website's `src/_lib/specials-caption.js`, which the sides sign uses too).
- **The Special Side** (`specialSideItem`, the $2 side sold on its own) gets the same morning write: one list, **Today's Side** (`specialSideList`), with the sides the plate comes with ("Tossed salad or cooked broccoli" as both), then the day's extra sides (2026-10-29), so the ticket says which side (client 2026-10-15). One side is picked already, so it's one tap; with more, it asks which. Off on a day with neither; a choice-of-side day offers only its extra sides. No deli salads or soup on it: those are sold as their own items.

### Descriptions in Square

Online ordering and DoorDash show an item's description under its name, and the variation name (what the ticket prints) is easy to miss there. So every morning, with the names and sides, the board writes the day into **Lunch Special**'s and **Soup of the Day**'s descriptions (client 2026-10-12):

- Lunch Special: "Lasagna with Tossed Salad or Cooked Broccoli and Breadstick. Includes a fountain drink or iced tea. Swap a side below if you like. Served from 11am." The sides are worded by the website's `specialSides` (`src/_lib/specials-caption.js`), so they read as on /menu; the drink line follows `includesDrink` in `/specials.json`; "Pick your side below." on a choice-of-side day. A day's `note` in the website's `specials.json` goes right after the plate ("Macho Nachos. Our nacho cheese is made with jalapeño, onion & tomato. Includes…", client 2026-11-03), read even for today like extra sides: within half an hour, or at Check for updates. A day's `soupNote` goes after the soup in Soup of the Day's the same way ("Chicken Noodle. Made with our homemade noodles. …", client 2026-11-09).
- Soup of the Day: "Chicken Pot Pie. Starting at 11am."
- A day with nothing planned puts back the `descriptions` words alone. A day changed on the front page is rewritten straight away, like the names.

### Photos in Square

Each morning the board also puts a photo of the day's dish on **Lunch Special** (and **Soup of the Day**, once a soup is photographed), for online ordering and DoorDash (client 2026-10-12):

- **Found by name:** a photo whose title is the day's special ("BBQ Ribs"), ignoring case and punctuation. The photos are the website's Daily specials (`src/_data/photos.json`, `special: true`) and the ones Photo post saved on this PC that haven't moved to the website yet (`photos/photos.json`). Always the plain photo, never the finished post with words on it.
- **Rotates:** a dish photographed more than once shows the next photo each day it's served.
- **Picked by hand** (Mitch 2026-10-26): in **Specials**, each item of a day has a folded **Photo** row saying what it will show ("The usual: 1 photo of BBQ Ribs", or "no photo of … yet"). Open it to pick any photo the board has instead (the dish's own first, then the other specials', then the rest, with a search box) or **No photo**, then Save. Useful when the special's name doesn't match its photo's ("Pork Tenderloin Sandwich" and the photo "Pork Tenderloin on a Bun"). The pick is kept apart from the day (`photoPick` in `specials-plan.json`), so a day from the website stays the website's; a pick for today goes into Square on Save. If the picked photo is deleted later, the day goes back to the usual.
- **No photo yet** (or nothing planned): **Lunch Special shows no picture of ours** (client 2026-10-23). Square keeps one set of pictures per item for every channel, so its "Today's Lunch Special" card went to DoorDash as well, and it isn't wanted there; there is no way to send it to online ordering only. Soup of the Day still gets its placeholder, "Soup of the Day" over a bowl (`photoPlaceholders`, files in `placeholders/`). They're the studio's `square-placeholder-special` and `-soup` pieces: change one there, export it, and copy the PNG over this one (the Lunch Special card is kept for if it's ever wanted back). A picture put on the item by hand in the Dashboard is never removed; it sits behind ours, so on a day without a photo that's what shows. Once the board has this update it takes its card off Lunch Special by itself within a minute.
- Each picture is uploaded to Square once, by its contents; the board remembers its image (`squareImages` in `specials-plan.json`), so a changed placeholder goes up again by itself.
- **A new dish:** take it with Photo post and tick it as a special, with its title spelled as on the specials; the next time that dish is on, it shows.
- **Moved to GitHub:** a photo taken off this PC with **Saved photos → Move all to GitHub** is still found, in the backup's copy (`data\offsite\photos\`).

**The rest of the menu fills up the same way** (`itemPhotos`, client 2026-10-16). A Photo post made for any item in Square (step 2, "any item in Square") becomes that item's picture for online ordering and DoorDash within a minute of saving it, and so does a website photo with an `item` (`src/_data/photos.json`). With several photos of one item, the newest is used. Each photo goes up once: a picture changed afterwards in the Dashboard or in **Desserts** stays until the next Photo post of that item. Pictures already on the item stay behind it. An item name Square doesn't have (renamed since) is logged in the program window and skipped.

### The price

`/specials.json` carries the usual price of a special (`price`, $10) and a day's own when it differs; the board puts it into Square with the day's plate, like the name (client 2026-10-12). A price set on the front page for a day wins, as always.

## Reservations (Manage on the front page)

Tables booked ahead, for any number of people (client 2026-10-19). The paper book can stay; this is so the counter sees what's coming. Everyone still orders and pays at the counter, so a big table's checks are as separate as anyone's.

**Where they show**
- **The top of the front page** (not the kitchen board, since 2026-11-08: clutter for the cooks): a table booked for today shows from 90 minutes before its time (`reservationAheadMinutes`): "Table for 12 · Johnson · 11:30am · in 40 min". It turns amber 15 minutes before and stays until the hold runs out (20 minutes after its time, `holdMinutes` in the website's `site.json`), or until the front presses **Seated** (no PIN, like Handed off). The rest of today's tables are one line under it.
- **The front page** also shows a red button when the website has sent requests nobody has answered yet; it opens Reservations.
- **`/today`** on the owner's phone lists today's tables and the next two weeks'.
- **Email, from Google** (once it's set up, below): the cafe's inbox gets every website request as it comes in, and a list of the day's tables at 5am on any day that has some. Customers with an email address get the confirmation, any change, and a reminder at 3pm the day before.

**Manage → Reservations**
- **To answer:** the website's requests. **Accept** books it and, with *Email them the answer* ticked, emails the confirmation. **Decline** emails that you can't (call them to find another time). **Edit** fixes a request before answering it.
- **Coming up:** every table by day, with the phone number. **Seated** (today), **Edit**, **Cancel** (asks first, and can email them). A canceled or declined one can be **booked again**.
- **+ New reservation:** a phone call or a booking at the counter. It's booked straight away; with an email address it's confirmed by email too. A day the cafe is closed asks once more before it's kept.
- **Texting them:** after Accept, Decline, Cancel or a new booking, the screen has **Call**, **Text them** (opens the phone's or iPad's messages with the words written) and **Copy the text** (for pasting into Google Voice). Nothing can text a customer by itself without a paid texting service; Google Voice is free but only sends what a person sends from its app, so the words are ready to paste.
- The list shows the last 7 days too. A change that couldn't reach Google is marked *Not sent yet*; the PC tries again at its next check.
- **How often the PC checks Google:** every 2 minutes from 5am to 3pm, every 15 minutes the rest of the time, and straight away when Reservations is opened (it opens within 8 seconds even when Google is slow; a request still on its way turns up by itself). That's a few hundred short checks a day, far under the free account's limit of about 90 minutes of script time a day.

**The website's form** is `/reserve` (`src/reserve.njk`), in the menu as Reserve. Until the script's address is in `site.json` it shows the phone number instead of the form. The form checks the same things as the script: today up to 90 days ahead, Monday to Friday and not a closed day (`closedDays` in `site.json`, `CLOSED_DAYS` in `Code.gs`), 6am to 1:30pm, 1 to 80 people. It says the table is held for 20 minutes and to check in at the counter. Change those in both `site.json` (`reservations`) and the top of `google-script/Code.gs`.

### Setting up Google (one time)

All of it on the cafe's Google account (theabcafe@gmail.com), in a browser signed into **that account only** (a private window, or a Chrome profile of its own). Signed into several Google accounts, Apps Script opens as the first one and says "Sorry, unable to open the file at this time."

1. **Make the sheet:** in Google Sheets, a new blank spreadsheet named *Reservations*.
2. **Add the script:** in the sheet, **Extensions → Apps Script**. Delete what's in `Code.gs` there, paste in all of `kitchen/google-script/Code.gs` from this repo, and press Save. (A script made on its own at script.google.com works too: its first setup makes the *Reservations* sheet in Drive and logs where it is.)
3. **Run setup once:** pick **setup** in the function list at the top and press **Run**. Google asks for access (the sheet, sending email, running at set times): pick the cafe's account; on "Google hasn't verified this app", **Advanced → Go to … (unsafe)**. That warning is normal for a script you wrote yourself. When it finishes, the log at the bottom shows a long **key**. Copy it.
4. **Deploy it:** **Deploy → New deployment**, type **Web app**, *Execute as:* **Me**, *Who has access:* **Anyone**. Deploy, and copy the **Web app URL** (it ends in `/exec`).
5. **The website:** put that URL in `src/_data/site.json` as `reservations.formUrl`, build and upload (or tell Claude). The form appears on `/reserve`.
6. **The kitchen PC:** add `"reservationsKey": "<the key>"` to `config.json` and restart the board. `/check` shows *Reservations: Google: last checked …* once it's talking to the script. The PC reads the script's address from the website's `site.json`, which it already has.
7. **Try it:** send a request from `/reserve` with your own email. The cafe's inbox gets it, and within 2 minutes the front page shows the red request button. Accept it and the confirmation arrives.
8. **Google Business Profile:** in the profile's edit screen, add `https://lvcafetogo.com/reserve` as the **reservations** link, so Google Search and Maps show a Reserve button.

**After a change to `Code.gs`:** paste it into the script again, Save, then **Deploy → Manage deployments → ✎ Edit → Version: New version → Deploy**. The address stays the same. Without a new version the website keeps using the old script.

The key is a password for the reservations: it stays in `config.json` and the script's own settings, never in this repo, an email or a text. To change it, delete `KEY` under the script's **Project Settings → Script Properties**, run **setup** again, and put the new key in `config.json`.

The sheet is a copy of the book that the PC keeps up to date. Change reservations on the front page, not in the sheet: the PC never reads the sheet's edits back.

## Photo post (Manage on the front page)

Makes the Facebook dish post (a 1080 × 1250 picture) on the phone, from a photo taken there and then. It's the only way dish posts are made: the website's `/studio/` dish posts were archived on 2026-10-09. Nothing is generated anywhere else and nothing costs anything: the phone draws it.

1. **Take or choose a photo.** The phone's camera or photo library.
2. **What's in the photo:** today's special or soup (from Specials, with the words written there or its sides), "A special" to type one in, or any item in Square (its category, name and description come from Square).
3. **Change any of the words:** the name, the line above it, the words under the photo, and **Drink included** for a special. The picture redraws as you type.
4. **Frame it:** press **Move or zoom the photo**, drag the picture to move it and zoom with the slider, then **Done moving** (until then the picture scrolls the page like the rest of it, so a thumb going down the form never moves the photo). The post shows a square of it.
   - **Two kinds of one item** (regular and chocolate cream puffs): **Add a second photo** puts the two side by side, each with its own zoom, its own drag and a **Name on it** ("Regular", "Chocolate") on a tab at its foot. **Swap them** changes sides; **Back to one photo** drops the right one. Only the **left** photo is kept for the website and becomes the item's picture in Square; the right one is in the Facebook picture only.
5. **Make the picture.** Press and hold it to save it to the phone's photos (or Download), and **Copy caption**: with the order link, hours and menu link.

**Keep the photo on the kitchen PC for the website** (ticked by default) saves the photo (2000px, re-drawn on the phone so its GPS location is gone) and the finished post in `data\photos\` on the kitchen PC, listed in `data\photos\photos.json` in the same shape as the website's `src/_data/photos.json`. To put one on the website's `/gallery`, copy the photo into `src/assets/photos/`, move its entry over (a dish on the menu takes its menu name as `item`, not `special`), write its `alt` text, and run `npm run thumbs` (or ask Claude to).

**Manage → Saved photos** shows every photo kept this way, newest first (the finished post, so a test is easy to spot), and under it every other photo the board can use: **On the website** (`src/_data/photos.json`) and **In the GitHub backup** (moved off this PC), to look at only. **Find a photo** at the top narrows all of them by name. Tick the test shots and retakes, **Delete ticked**, confirm: the photo, its post and its `photos.json` entry go from the kitchen PC, and from the GitHub backup's current files at its next push (git's history still has them). A photo already copied to the website isn't touched.

**Move all to GitHub** (there when `backupRepo` is set) clears the kitchen PC of photos without losing them: it backs up first, then takes every photo the backup reached off the PC. They stay in the GitHub backup's `photos\` folder and its `photos.json`, ready for the website; `data\photos\photos.json` lists them under `cleared` so later backups leave them there. If the backup doesn't reach GitHub, nothing is moved. Delete test shots first, or they go to GitHub too.

- The post's fonts load from Google Fonts on the phone, like the website's. Without internet the picture uses plain fonts and the screen says so.
- The phone number, web address, hours, menu and order links in the picture and caption are the website's own: `src/_data/site.json` (`phone`, `social.website`, the `opening` hours), read each time the screen opens. Change them there and Photo post follows after the next update.

## Reports and the daily history (Manage on the front page)

**Every day's numbers are kept for good** in `data\stats-history.json` on the kitchen PC, one entry per day, saved as the day goes (every 30 seconds while orders come in), so nothing depends on the board being closed properly at night. Each day keeps every order that counted: when, breakfast or lunch, counter or online, to go or for here, paid, its total in Square, the items (with the size or "what it is today", so a report can tell which specials sold), and its time in the kitchen. No customer names. Test, demo and canceled orders never get in, and a **Reset for the day** restarts that day's history the same as Today's numbers.

**Manage → Reports** shows any range of days: This week, Last week, This month, Last month, Last 30 days, or any two dates. For the range: orders (and a day's average), sales, breakfast / lunch, counter / online, to go / for here, average and longest time in the kitchen, a line per day, **time in the kitchen by order size** (so a few big orders don't make a day look slow; with how far ahead each size starts now), and every item ordered. Since 2026-11-02 (Mitch: more detail when it's wanted):

- **Up or down:** orders, a day's average, sales, tips and the kitchen time each show the same stretch before (the same weekdays a week back, or the month before for a range starting on the 1st). The arrow says up or down; teal is good, red isn't (a longer kitchen time is red).
- **Avg in the kitchen / longest:** tap (or hover with a mouse) for the three slowest orders: time, when, where from, items, receipt number.
- **Counter / online:** tap for online pickups and DoorDash: the kitchen's time, then how long they waited until Handed off (for DoorDash, the Dasher). Counted from 2026-11-02 on.
- **By hour:** orders, a day's average and the kitchen time for each hour; tap an hour for its orders, slowest first.
- **Slowest dishes:** the kitchen time of the orders each dish was in (dishes in 3 or more timed orders; drinks and anything on the skip list left out), the Lunch Special and soup by what they were that day.
- **Specials sold:** each Lunch Special and Soup of the Day by what it was, best sellers first by how many sold a day it was on, cups and bowls apart.

Two downloads for a report made elsewhere (a spreadsheet opens them):

- **Days (CSV):** one row per day.
- **Every order (CSV):** one row per order, with its items, the receipt number, where from (counter, online, DoorDash) and the wait at the front.

**Custom amounts are counted apart** (Mitch 2026-12-09: catering keyed into Square as a custom amount skewed the numbers; a big order of menu items, over the phone or not, counts like any other). A custom amount is left out of the sales and average ticket on the front's Today, `/today`, Reports and the printed and emailed report, and an order that's nothing but one is left out of every number there (orders, breakfast / lunch, counter / online, the kitchen's times). Each is shown on its own line under them, with the total with it put back (what Square's Dashboard says); the printed and emailed end-of-day report lists each one (time, receipt number, the custom amount, tax, tip and what was paid on its order), so the payment is never lost track of. Card tips and "collected" keep them: that money still came in. Days saved before 2026-12-09 have the custom amounts filled in from Square when the board starts (until then an order with no items is read as one), so comparisons with earlier weeks stay like for like. The Days CSV has `custom_amounts` and `custom_amount_sales`; Every order has each order's `custom_amount`.

A day the board never ran is missing; Square's own reports still have its sales. Sales are Square's Net sales (see `/today` above); tips are on their own line (with how many orders had one), and "collected" beside them is what customers paid, tax and tips in, which is what the board counted as sales until 2026-10-27. The CSVs have both. It's the only place the kitchen times exist, so it's copied every day; set `backupDir` to keep a copy off the PC (see "The data folder and backups").

## Print a report (Manage on the front page)

**A day, a week or any dates on one printed page** (Mitch 2026-11-08: Square sends a summary, but Terry wants one with everything, to print). **Manage → Numbers → Print a report**: pick **Today**, **Last day open**, **This week**, **Last week**, **This month**, **Last month**, or any two dates, check the page shown, and press **Print** (on the PC, Chrome's print; any printer). It opens on today, or on the last day open when today has no orders yet.

**Black & white** (the tick above the page, Mitch 2026-11-09) prints it in black ink only, to save the colour ink: black type, grey rules and bars, no shaded boxes. The PC remembers it. For no colour ink at all, also pick Color → Black and white in Chrome's print box (a grey can still be mixed from colour inks).

It always fills one letter page, edge to edge: the type grows when there's room (a day) and shrinks when there's a lot (a month, a long list of items); a week is the size it's set for (Mitch 2026-11-09). Wording the cafe already knows is left off (breakfast and lunch hours, days open). It has:

- net sales, orders, average ticket and tips, against the same day last week (for several days, the same stretch before: the week before, or the month before for a month), and a usual day of the last few weeks;
- **counter, online pickup and DoorDash** side by side (orders, net sales, average, share), and breakfast against lunch;
- **DoorDash:** orders, sales and share, the kitchen's time and how long Dashers waited at the counter, and for a day each DoorDash order (time, items, sale, kitchen, wait). With `doordashFeePercent` in `config.json` (DoorDash's commission, say `25`) it also says about how much of that is DoorDash's; what DoorDash really keeps is being worked out (CafeWork TASKS KB-33);
- **DoorDash's sales tax:** DoorDash collects and pays the sales tax on its orders itself (its payout export: "tax remitted by DoorDash", nothing passed to the cafe; checked 2026-11-09), but Square adds tax to them too, so Square's tax total includes it. The report says how much of Square's tax is on DoorDash orders (not the cafe's to send in), and its "Collected in all" leaves it out;
- online pickups: the kitchen's time and how long they sat on the counter for the customer;
- orders and sales hour by hour, the specials sold (Lunch Special by what it was, soup cups and bowls), the kitchen's times (by order size, the slowest three), the tables booked, and **everything sold**;
- for several days, a line per day (orders, sales, average, tips, breakfast / lunch, counter, online, DoorDash, kitchen time), or per week for more than 23 days, and the specials day by day.

Made from the daily history, so it counts what Reports and Today's report count; Square's Dashboard has the official sales. A day the board never ran isn't in it.

## Paid invoice (Manage on the front page)

**A paid invoice for a catering sale already paid in Square** (Mitch 2026-12-09: a catering order paid over the phone by card, rung as a custom amount; Square's receipt says only "Custom amount" and has no customer). **Manage → Numbers → Paid invoice**, or the **Paid invoice** button beside a custom amount in Reports:

1. Pick the sale: the custom amounts and orders over $50 of the last 60 days, or any day's sales (from the daily history, so a day the board never ran isn't there).
2. Type who it's for (name or company, and email, phone, address if wanted), the event date and their PO if any, and what it was for: the lines start as Square's own (a custom amount as "Catering"); amounts on them are optional, and the screen warns when they don't add up to Square's subtotal.
3. **Make the invoice**, then **Download PDF** (made by the kitchen PC's Chrome) to attach to an email to the customer, or **Print**.

The money is always read from Square's order and payment: subtotal, discount, tax, tip, total, the card's brand and last 4, the day it was paid, Square's receipt number, "Taken over the phone" for a keyed-in card. Nothing typed changes it, and the invoice says PAID with a balance of $0.00 (NOT PAID for an open order). Its number is the day paid and the receipt number (`20261209-AB12`), the same every time. It's headed **The Café Catering** (catering.json `brand` adds a second name) with the cafe's address, phone and email from `site.json`.

What's typed is kept in `data\invoices.json` by the order's id, so the sale shows "invoiced ✓" and opens on its invoice to print again (Edit changes it). Customers' names and addresses: copied to `backupDir` with the day's backup, never to the GitHub backup. Never make a Square invoice for a sale already paid and mark it paid: Square would count the sale twice.

### Emailed every day

**The day's report is emailed at 2:10pm** on every day with orders (Mitch 2026-11-10: so Terry can print it when he needs it). It goes to the cafe's email (theabcafe@gmail.com) and up to five more addresses: the email is a short summary to read on a phone (net sales, orders, average, tips against last week; counter, online, DoorDash, breakfast, lunch; kitchen time), and **the page above is attached as a PDF**, so printing it from a phone or any PC gives the same one letter page. A day with no orders (closed) sends nothing.

**The subject always starts `[Cafe Report]`**, then Daily, Weekly or Dates, the day, net sales and orders: `[Cafe Report] Daily · Mon, Nov 9 · $752.69, 47 orders` (Mitch 2026-11-10: so Gmail can label them). To label them in Gmail: search box → Show search options → Subject `"Cafe Report"` → Create filter → Apply the label (new label "Cafe Report") → Create filter. `"Cafe Report Daily"` catches only the day's.

The PDF is made on the kitchen PC by Chrome (or Edge), printing the page headless with a profile of its own, so the board's window is never touched; `CHROME_PATH` names it if it isn't in the usual place. Without Chrome the page goes as an `.html` file instead, to open in a browser and print.

**Manage → Numbers → Print a report → Emailed every day** (the fold under the page): the day's on or off, the week's too (on the week's last open day, off unless ticked), the time, **Black & white PDF** (on unless unticked), and the other addresses (Terry's, say). Saved on the kitchen PC; `reportTime` and `reportTo` in `config.json` are only where it starts. **Email it** at the bottom sends the report on screen now, any day or dates.

If the PC was off at 2:10, or Google didn't answer, it goes as soon as it can: tried every 10 minutes, and the next days still (up to three days for a day's, a week for the week's). Never for a day before this update, so the first one is the first 2:10 after it. Test mode never emails, and a development copy (`start-dev.bat`) doesn't by itself. `/check` says when the last one went, or why it didn't.

**It goes through the reservations' Google script**, so it needs `reservationsKey` (see "Reservations"), and **the script needs this version of `Code.gs`** (its `report` action): paste it in again and deploy a new version (see "After a change to `Code.gs`" there). Until then, Email it says "Unknown action." Google allows about 100 emails a day from a free account; the report is one.

## Signs (Manage on the front page)

**The day's counter signs, ready to print** (client 2026-11-11: they were made by hand on the website every morning). **Manage → Signs** first asks which day and which signs, remembered on each device, and **Make signs** makes only those (Mitch 2026-11-18: no wait for signs not needed; **Change signs** goes back). Besides the three day signs below there are three for a week, this week's or next week's (**Week's specials for**, under the ticks, next week unless changed), from the days in **Specials**:

- **Week's specials, two to a page**: the website's `sign-specials-half-bw` handout, to cut in half (Mitch 2026-11-18).
- **Week's specials, colour counter sign**: the website's `sign-specials`, the one in colour in the stand on the counter, a whole letter page (Mitch 2026-11-20). **Christmas lights on the counter sign** (Mitch 2026-12-18), a tick under it, on by itself in December: lights across the top and a few snowflakes by the logo, drawn in the website's `src/_lib/sign-festive.js` (the website's own copy wears them in `site.json` → `seasonal.christmas`).
- **Facebook post**: the website's weekly post (`fb-weekly-specials`), on a letter page to print, with its caption under the ticks and **Copy caption** (Mitch 2026-11-20). **Picture for Facebook** makes the post as its 1080 × 1350 picture, as the website exports it, to save (press and hold it on a phone, or **Download**) and post with the caption. The picture is taken by the kitchen PC's Chrome (or Edge), headless with a profile of its own as the emailed report's PDF is, so it takes a few seconds and needs Chrome there; the caption is worded by the website's own `fb-weekly-specials.11tydata.js`, so the two can't drift.

The week's pages follow the board, not the website: a day typed in Specials is on them straight away, before the website has it. The usual price, the sides to swap in and the soup's Cup / Bowl prices are the website's and Square's, as on the day signs; the website's closed days (`site.json`) are in their place.

They show as letter pages, as they print, and **Print** sends them to any printer (on the PC, Chrome's print):

- **Special, sides & soup (one sign)**, the usual one (Mitch 2026-12-01: the counter has two holders, and the dessert sign wants one): the special sides sign and the special & soup sign on one sheet, in colour: the plate, its price and "Includes a drink", its sides boxed, the sides to swap in, then the soup with its Cup / Bowl prices and its note. The website's `sign-today`. A device that printed the two before starts with this one ticked instead; the two below stay, to tick.
- **Special sides** (black & white): the plate's sides in boxes ("comes with both", or "one side, pick from" for a side written with "or"), then the sides to swap in: the day's extra sides and the Deli Salad of the Day marked "today only", the Deli Salads, a cup of the soup. A choice-of-side day lists the sides to pick from; a plate that is one of two shows the two and its breads. A plate with no sides has no sides sign.
- **Special & soup**: the plate with its sides and "Includes a drink", and the soup with its Cup / Bowl prices and its note. Coloured type, light on ink; tick **Special signs in black & white** for black ink only (this one and the one sign).
- **Dessert fridge** (black & white): what's in the fridge with its price, dearest first, the cookies and bars under Treats, and a small "Not self serve" panel at the foot (the fridge is at the front counter).
- **Desserts, colour counter sign** (Mitch 2026-12-01, for the counter's second holder now the special, sides & soup are one sign): the dessert fridge sign's rows from the same ticks, in colour, without the warning; the cookies and bars under Treats and a ticked drink (the Starbucks Frappuccino) under Drinks. The website's `sign-desserts`. On by itself the first time on each device.

Nothing is typed there, so the signs can't disagree with the till: the plate, sides and soup are the day's in **Specials** (fix a wrong one there), and the desserts, their prices and the soup's prices are Square's (**Desserts**). **Today** is picked; the next two planned days can be printed ahead.

- **Untick a page** to leave it out of the print. The device remembers.
- **What's in the dessert fridge** lists every dessert kind with a tick. Square's count decides (0 is off), and Cinnamon Roll and Pecan Sticky Bun start off. A tick or untick is for **today only**, on every device; the next morning the sign follows Square again (2026-11-16: ticks kept for good outlived the desserts). To change what the sign shows for good, set the count in **Desserts**. Kept in `data\signs.json`, which can also hold `skipItems`, `treats` (the desserts under Treats at the bottom: the cookies, "Homemade Cookies" in Square since 2026-11, both names in the default, the Dessert Bar and Cinnamon Roll; ticked one by one with **A treat** in Desserts), `names` (a shorter name for the sign, by the kind's name in Square; without one, a cookie that doesn't say so gets "Cookie" on the end, "Snicker Doodle Cookie", Mitch 2026-12-15) and `caution` / `cautionSub` (the warning panel's words, `""` for none) to change the defaults in `lib/signs.js`.
- **Drinks** under it lists the fridge's drinks (Starbucks Frappuccino (Vanilla) and Bottle Juice, by their names in Square, at Square's price; Mitch 2026-11-23; the Starbucks one is just "Starbucks Frappuccino" on the sign, to fit one line). They start unticked; a ticked drink goes under **Drinks** at the foot of the sign and **stays ticked** until it's unticked (Square doesn't count them, so there's nothing for it to follow). The juice is one row: its flavours change as they run out. `drinkItems` in `data\signs.json` changes which drinks are offered.
- A page with too much on it (a long plate, a full fridge) shrinks to fit its sheet.
- **Square is read once and kept** (Mitch 2026-11-23: most of the wait was Square being read again for what it had just read). The prices, the desserts and their counts and the drinks are read the first time signs are made that day and kept until **Refresh from Square** (the button beside Print; the screen says when they were read), the next day, or a change the board itself makes in Square (Specials, Desserts, the morning's sides and words), which drops them so the next sign has it. **Any save in Specials** (a plate, sides, extra sides, a note, a photo, a list) also marks the signs stale (Mitch 2026-12-01): the next signs made read Square and the website's week again by themselves, so there's no Refresh to press and no 30-minute wait after changing the specials. Refresh from Square reads the website again too. A change made on the POS or Square's dashboard, or a dessert counted down by sales, isn't on the signs until **Refresh from Square**. `lib/square-cache.js`.
- **The fridge's ticks never lock** (Mitch 2026-11-23): tick or untick as many as you like; a moment after the last, the pages are remade in place, with the list left open.

The pages use the website's own styles (`src/assets/css/studio/sign.css`, and `fb-weekly-specials.css` for the post, which an update brings with it), so they match the /studio/ pieces they replace day to day: `sign-today`, `sign-todays-sides-bw`, `sign-day-letter` (without its desserts), `sign-desserts-bw`, `sign-desserts`, `sign-specials-half-bw`, `sign-specials` and `fb-weekly-specials`. Their markup is copied in `lib/signs.js`, so a change to one of those pieces' markup wants the same change there.

## The look (House style)

Picked 2026-11-08 from four looks (CafeWork `KDS-THEMES.html`): the website's, brought to the screens. The wordmark in the front page's and Today's report's bars and on the empty kitchen board, on the website's teal gradient; Playfair Display for headings and Lato for everything else; red for Manage's buttons, as on the website. The order cards keep their own colours (green Handed off, red only for late, not paid and allergies), and on the kitchen board colour still means time.

The fonts come from Google Fonts, loaded so a screen never waits for them: with the internet down, a screen opens in the system font. The colours are named for their job in `kitchen.css` (`--surface`, `--action`, `--brand-ground`…), so a dark mode is a second set of those.

**Dark mode** (front page, 2026-12-08): the gear in the front page's bar opens Settings, where each phone, tablet or laptop picks Light, Dark or Same as this device (no PIN; kept on that device). The dark colours are `front\dark.css`. The kitchen board is dark already.

**DoorDash** orders carry a tag with a red "D" mark wherever they show (board tickets, the WAIT UNTIL row, the front page's cards, its filter and bag check), so they're spotted at a glance: `.dd` in `kitchen.css`. Our own mark, not DoorDash's logo.

**Christmas** (2026-12-08): a small string of lights along the bottom of both screens' top bars, and a few snowflakes on the kitchen board only while it has no orders. December 1 to January 1 on Central time, like the website (`christmas.js`, `christmas.css`; keep the dates in step with `site.json`), so it comes down by itself. Kept out of the way: the bar makes room for the lights, so they never cover a ticket or a button, and their colours stay still (only the glow breathes). Each screen can turn it off: the board in Settings & help, the front page in Settings.

## Drawer check (mornings, by itself)

**An email when the drawer wasn't ended** (Mitch 2026-11-30). On an open day, from 5:45am (or as soon as the PC is on, until 2pm), the board asks Square once for cash drawers still **open** that weren't cashed out. The drawer is ended at cash-out and the next day's started right then, so an open drawer started after **1:30pm on the last open day** (Friday's for a Monday) is the usual one and fine; one started before that, or on an earlier day, means nobody cashed out. Then it emails the cafe and the same addresses as the day's report: "The drawer wasn't ended", with when it was opened, so it's counted and ended before the day's cash goes in. Nothing open, nothing sent. Once a day at most; a failed try (Square or Google didn't answer) goes again every 15 minutes. It goes through the Google script like the 2:10 report (needs `reservationsKey`), and the Square token needs to read cash drawers (CASH_DRAWER_READ). Test mode and development copies never send it. `/check` shows the last check.

## Cash tips (Manage on the front page)

**The tip jar's count for the day** (Mitch 2026-11-30): Square only has the tips put on a card, so the reports' tips were card tips alone. **Manage → Cash tips**: the day (today to start), the amount, **Save**. Saved by the time the day's report is emailed (2:10pm), it's in that email; saved later (the drawer is counted between about 1:30 and 2:30), it's in every report made after it: Print a report, a week's report and Reports. Pick an earlier day to fill it in or fix it; save it empty to take it off. Everywhere it shows, card tips and cash tips are two lines (the email and the printed report add them up beside the card tips, with "2 of 5 days" when some days have none); a day with nothing saved says **not entered**, never $0, and the ▲ ▼ comparisons stay card tips against card tips. The day's total only, never who it was split with. Kept in `data\cash-tips.json` on this PC.

## Tax exempt (Manage on the front page)

**Veterans' tax-exempt sales, with their exemption numbers** (Mitch 2026-11-23: Square has no tax-exempt customers, so the tax is taken off by hand at checkout and the number was written on paper). Ring the sale in Square as before, with the tax removed. The board sees a paid counter sale with no tax on it and puts a line at the top of the front page, **Tax-free sale at 10:42 ($12.50): add the exemption number**; tap it (the Manage PIN), type the number, and a name if you like, and **Save** (or Enter). The line goes once every tax-free sale today has its number. **Manage → Tax exempt** has every one for any days (this month to start): each sale with its number, how many sales and how much (before tax) were sold tax-free, and each number's total. A sale whose tax was taken off for some other reason: **Not an exemption** leaves it off (**Put back** brings it back). A sale the board can't find, rung before 2026-11-23 or written on paper, goes in with **Add a sale by hand** (the day, the amount before tax, the number). **Print** and **CSV** give the list for the sales tax return: every sale with a number, its date, receipt and amount, and each number's total.

The board finds them from the tax on each order, kept in the daily history from 2026-11-23 (days saved before that get it from Square once, when the board starts). Online and DoorDash orders are never counted. The numbers are customers' own: they're kept only in `data\tax-exempt.json` on this PC, copied by the nightly backup here and to `backupDir`, never to the GitHub backup, the website or Square.

## Survey (Manage on the front page)

The customer survey's answers, from the paper cards and the website's `/survey`, kept on the kitchen PC (`data\surveys.json`) and summed up for any range of days (client 2026-10-27).

- **Import a sheet:** an Excel file (.xlsx), a CSV, or rows copied from a spreadsheet and pasted in. One row per survey, the questions as headings in the first row. The headings are matched to the website's questions (`src/_data/survey.json`) by their name (`food`) or their wording (`The food`), so a sheet typed up from the cards needs no set order; `CafeWork/survey-sheet-template.csv` and `survey-sheet-brief.md` are the sheet to hand to whoever types them up. A `Date` column is used if there is one (2026-10-14, 10/14/2026 or Excel's own dates); otherwise every row goes on the day picked. **Check it** shows how each column was read, how many surveys were found, how many are already in (the same sheet imported twice adds nothing), and any rating it couldn't read, before anything is saved. Phone and email columns are always left out; a name is kept, as "Linda K.", only on a row whose share box was ticked.
- **The report:** surveys in the range (cards and website), each rating as Great / Good / Okay / Poor with its share, how people heard of the cafe, and every comment, newest first, marked where the customer said it may be shared. The last imports are listed under it, each with **Take out** for a sheet read wrongly.
- **For the website** saves `feedbackStats.json`: every survey ever imported, summed up (totals, each rating, month by month) plus the comments customers said may be shared. Nothing else: no names but those, no contact details, no other comments, and not how they heard of the cafe. Put it in the website as `src/_data/feedbackStats.json`, build and upload: the public **`/feedback`** page is built from it (and isn't built at all, or linked, while it has no surveys). The themes and "You said, we did" on that page are written by hand in `src/_data/feedback.json`.

## Counts (Manage on the front page)

One count shared by every size of a dish (Mitch 2026-12-02), so 3 Full Biscuits & Gravy left can't also sell 6 Halves. `lib/counts.js`, `front/counts.js`.

- **Biscuits & Gravy is counted in halves** (a Full is 2, a Half 1); **the soup in cups** (a Cup 1, a Bowl 2, and a Cup of Soup or Soup of the Day picked as a side 1). Each size's share can be changed on the screen (a Bowl as 3 cups).
- **Type what's left and Save.** The board turns on Square's stock count for those sizes, then, as orders come in (counter and online), takes off what sold and sets every size's count in Square from what's left: 3 halves left is Half 3, Full 1. Square shows a size sold out once there isn't enough for it. Orders rung before the count are left out; a canceled one gives its share back.
- **The front page shows a line** for each count that's on ("Biscuits & Gravy: 6 halves left (3 Full)"); tap it to open Counts.
- **What it can't stop:** one order for more than is left (Square checks each size on its own while an order is rung), so the count goes below zero and the line says how many more sold than counted, in red; and a side, which no program can mark sold out (Square's API only reads that), so it's counted but not stopped.
- **For one day.** The next morning the counts are off and Square stops counting those sizes, until someone counts again. **Stop counting** does the same now. If Square won't let the board switch counting on or off (a location's own setting, as with some desserts), the message says to do it once in Square.
- The dishes and sizes are `countPools` in config if they ever need changing (names as in Square; "Biscuit & Gravy" and "Biscuits and Gravy" are the same).

## Cookies (in the report)

The cookie tally (Mitch 2026-12-16), with nothing extra to type: baked, sold and left over for each kind, on the printed and emailed report (Print a report, and the 2:10pm email). `lib/cookies.js`.

- **Baked is the count set in Desserts.** Set Homemade Cookies' kinds to what came out of the oven, as for Square's sold-out count anyway. A second batch: type what's in the case now; what sold before is added back, so baked is the first batch plus the second. A kind with no count set that day shows its sales only.
- **Sold** is from the day's orders, the same ones Reports counts. A kind ending in "(2)" is a bag of 2 of that kind ("Snicker Doodle (2)"), so bags and singles are one kind, a bag counting 2.
- **Left over** is baked less sold. Cookies are baked fresh every day, so nothing carries to the next day.
- **On a day's report**, a line per kind ("Snicker Doodle: 12 baked, 9 sold, 3 left over"). **On a week or any dates**, a table by kind and one by weekday, with left over as a share of baked, to see which kinds and days leave the most.
- **How they sold and what for in Square**, under each kind on a day's report: "Sold as 3 bags of 2, 1 single for $10.75", before tax, after discounts (Mitch 2026-12-17: 6 sold read as 6 singles). A week has Bags and Sold for columns. A day saved before 2026-12-17 has no Sold for.
- **All cookies**, at the end: what every cookie sold for in Square that day (or over the dates), before tax. What they cost to make isn't in it (Mitch 2026-12-17: worked out later).
- The kinds are the variations of `cookieItem` (default "Homemade Cookies"). The counts set are kept in `data\cookies.json` on this PC (backed up here, not to GitHub).

## Desserts (Manage on the front page)

For the items in `dessertItems` in `config.json` (default: Cheesecake, Dessert Bar; names exactly as in Square) and every other item in the Square category `dessertCategory` (default: Desserts): the item's photo, its **kinds** and how many of each are left, and the options in its modifier lists, such as the cheesecake's sauce. Works on a phone on the cafe wifi.

Each kind is a **variation** of the item in Square (since 2026-10-21): Cheesecake is Plain and Pumpkin, Dessert Bar is Magic Bar and M&M Chocolate Rice Crispy Treat. The iPad asks which when the item is rung up, the ticket says it, and Square's reports count each kind. The Caramel or Chocolate sauce for a plain cheesecake is its own list, Cheesecake Sauce (pick one or none, no charge); Square can't show a list for one variation only, so it is on the item.

- **Left** is how many are in the case (for Homemade Cookies, also what was baked: see Cookies). Saving it turns on Square's stock count for that kind: Square counts it down as they sell, at the till and online, and online ordering shows it sold out at 0. Leave it **blank** to stop counting a kind (always available). Only a number you changed is sent, so a sale made while the screen was open isn't counted back in. Square won't let the board switch counting on or off for a kind that already has its own setting for the cafe (Cheesecake's Plain and Pumpkin, seen 2026-10-21): the count is still saved, and the board says to turn **Track stock** on (or off) for it once in Square. Kinds the board made itself it can switch.
- **Remove** takes a kind off for good once it's gone (it is deleted in Square; past sales keep its name). An item keeps at least one kind. **Add** puts in a new kind at the item's price, with how many there are.
- **New dessert** (at the bottom) makes a dessert at its own price: its own item in Square, in the Desserts category, with how many there are (or blank). It is set up like the dessert already there that's on the most sales channels (same iPad screens, tax and online ordering), and goes in straight away, at the end of the iPad's Desserts tab. It has one kind, which the screen shows under the dessert's own name.
- **Price** (under each dessert's name) is the price of every kind of it; changed and saved, every kind gets it. A kind with no price in Square makes the iPad ask for an amount (Pies, 2026-11-17), so the screen says so, and Save puts the price shown on it. Save also turns off Square's "skip the item details screen" on a dessert with more than one kind or with options, where the iPad otherwise rings the first kind without asking (Cookies and Pies, 2026-11-17: New dessert turns it on for its one kind, and kinds were added after).
- **On the POS** (under each dessert's name) takes it off the iPad's Desserts tabs (Lunch and Breakfast) when unticked, and puts it back at the end of each when ticked, on Save (Mitch 2026-11-17: the tab filled up with every dessert ever made). Nothing else changes: the item, its kinds, count, photo and online ordering stay in Square, so a dessert made again, or one whose count was wrong, is one tick away. It is not done by itself when a count reaches 0. A dessert off the POS is listed last on this screen, folded, and left off the fridge sign and `desserts.json`.
- **Description** (under the price) is what online ordering shows under the dessert's name ("Two cookies, baked here"; Mitch 2026-12-15). Saved to the item in Square as one paragraph; empty takes it off. The iPad and the ticket don't show it.
- **A treat** (beside On the POS) lists the dessert under Treats at the bottom of the dessert signs, with the cookies and the bars (Mitch 2026-12-15: Cinnamon Roll, a treat by default now). It is the signs' own, like On the sign (`treats` in `data\signs.json`); nothing changes in Square.
- **On the sign** (under each kind) is that kind's name on the dessert signs (Signs: the fridge, the colour desserts sign; Mitch 2026-12-15). Blank, the sign makes its own, shown greyed in the box: the kind's name, with "Cookie" on the end of a cookie that doesn't say so ("Snicker Doodle (2)" reads "Snicker Doodle Cookies (2)"). It is the board's, not Square's (`names` in `data\signs.json`, see Signs), so the till, the ticket and online ordering keep Square's name. The website's copies of the dessert signs in `/studio/` keep their own `signNames`.
- **Untick an option** to hide it from online ordering (Square's "hidden online"). It stays in Square, and ticking it again brings it back. **Add** under a list puts a new option on it, at no extra charge.
- **Change photo** opens the phone's camera or photo library. The phone shrinks the picture and re-draws it before uploading, which also strips the GPS location phones save in photos. It becomes the item's main picture in Square, the one online ordering shows.

Like Specials, every save reads fresh from Square first, so a change made in the Dashboard meanwhile is never overwritten.
