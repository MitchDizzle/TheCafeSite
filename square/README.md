# Square catalog import

`catalog-import.csv` is Square's own catalog template (`template.csv`, a blank
export from the Square Dashboard) filled in from `src/_data/menu.json`.
Prices and descriptions are read straight from the menu data, never retyped,
so it cannot disagree with `/menu`, the printed menus or the board.

This folder is outside `src/`, so it is not built and not uploaded with
`_site/`. Nothing here is private: every price and description is already
public on `/menu`.

**Rebuild it after any menu change** instead of editing the CSV by hand:

```bash
npm run square
```

That runs `scripts/square-catalog.py`, which is where every layout decision
below lives. Commit the regenerated CSV with the `menu.json` change that
caused it.

## Importing

**A change to an item already in Square is made by hand in the Dashboard,
not by importing** (2026-10-13). The file has no Square ids, so an import can
duplicate items or undo what was changed there since (sales channels,
modifier lists, desserts, the Lunch Special). The CSV stays the record of
what the menu says; import it only to add many new items at once.

Square Dashboard → **Items → Import** (or Actions → Import library) → upload
`catalog-import.csv` → choose **add to library**, not replace. Leave the five
instruction rows at the top; they are Square's own header. Review the preview
before confirming — Square lists anything it rejects.

## How the menu was mapped

| On the menu | In Square | Why |
|---|---|---|
| Full / Half (salads, biscuits & gravy), Cup / Bowl, 2 / 3 egg | **Variations** of one item | One tile on the POS, the size prints on the ticket |
| The 7 burgers (incl. Patty Melt) | Item "Hamburger", variations **Beef / Chicken** at the same price | The kitchen needs to see which one. The menu says "chicken instead of beef" once in the category note, not in each name |
| Build Your Own 1 / 2 / 3 meats, half | One item, four **variations** | Price is set by the variation; the picks are modifiers (below). A half can't be made on a croissant, and Square can't take one bread off one size, so the description says a half ordered on a croissant is made on white bread (client 2026-10-12: kept as one item rather than a separate half item, for the POS and online) |
| Chips flavours, each tea and fountain drink, Regular / Decaf coffee | **Variations** at one price | Counts which one sells, for ordering stock. The drinks are `squareChoices` in `menu.json` (Square only, not on the menus); an online or DoorDash order picks one, so the front knows what to pour. Added by hand in the Dashboard (2026-10-13), replacing the old **Iced Tea** and **Fountain Drink** variations |
| Toast, Biscuit or English Muffin | One item + the **Breakfast Base** modifier (below) | Was Toast / Biscuit / English Muffin variations until 2026-10-08, which never said which bread the toast was. Delete those three old variations in the Dashboard after importing |
| Wraps, kids meals | One price per item | Choices are modifiers (below) |
| Everything | Item type *Prepared food and beverage*, not stockable, category = reporting category | No inventory tracking yet |

"Skip Detail Screen in POS" is **Y** only on items with one variation and no
choices (a side of bacon, a bottle of water) so the counter can ring them in
one tap. Everything that needs a choice opens the detail screen.

Some descriptions say more in Square than on the printed menu, because Square
is where the choice is made: the Big Breakfast reads "2 fresh cracked eggs your way…"
(the Eggs list below), sandwiches name their default bread, and every egg
dish (Big Breakfast, Breakfast Sandwich, Omelet, Side of Eggs) says the eggs
are fresh cracked (client 2026-11-09).

**Not in the file on purpose:** dietary marks (GF/V) — not kitchen-confirmed,
see `dietsConfirmed` in `menu.json`; the consumer advisory; any tax setup
(Square applies it by location); catering, which will be its own category of
pre-packaged items later.

## Sales channels — set by hand in the Dashboard

The import and the Catalog API leave an item's sales channels alone (a write to them is ignored, tried 2026-10-12), so these are ticked in the Dashboard:

Online ordering (the Order Online link, Cash App) is the **Ordering Profile - The Cafe** channel. **Square Online** (the older Square website channel) is a different one, and ticking it doesn't put an item on the online menu (Mitch 2026-12-17: most desserts had Square Online ticked but not the Ordering Profile, so they didn't show). An item shows online only if it has that channel **and** is in a tab of the Breakfast or Lunch menu **and** can be picked up: either it uses the location's fulfillment settings (every lunch item does) or Pickup is ticked on the item itself. Editing an item's visibility in the Dashboard can switch it to its own settings with nothing ticked, and it drops off online ordering (2026-12-17: the Breakfast items did, leaving only the Frappuccino and Homemade Cookies). The API ignores this setting as it does channels, so fix it by hand.

- **Desserts**: Point of Sale, **Ordering Profile - The Cafe** and DoorDash, like Dessert Bar and Cream Puff. The board's **New dessert** copies the channels of the dessert with the most, so check a new one once.
- **Lunch Special**: Point of Sale **and online ordering** (client 2026-10-12), with pickup on. The kitchen board renames its one variation each morning rather than making a new one, so the setting sticks. A day planned with no price is priced at the till, which online ordering can't sell.

## Modifier lists — create these by hand in the Dashboard

Square's import template has no columns for modifiers, so these have to be
built under **Items → Modifiers** and then attached to the items listed.
**Every choice is $0 except Extras and Add Cheese** — bread swaps never cost extra; extras
like extra cheese are $0.50.

**Default bread is White Bread** unless the item names its own (Kaiser Bun on the
burgers, rye on the Reuben and Patty Melt, hoagie on the Philly). Some come
**toasted** by default — Clubhouse and BLT on white toast, Big Breakfast
toast — and the description says so. A blank Bread choice means "the
default in the description". (`defaultBread` in `menu.json`.)

| Modifier list | Options | Rule | Attach to |
|---|---|---|---|
| **Bread** | White Bread, Wheat Bread, Rye Bread, Croissant (12 Grain taken out 2026-12-04, Mitch: we don't carry it), Hoagie, Kaiser Bun (each says what it is since 2026-12-03, Mitch: a burger rung on "White" read oddly on the ticket; renamed in Square by Claude with the board's key the same day) | Pick 1, optional | Every Cold and Hot Sandwich except the burgers |
| **Toasting** | Toasted, Not toasted | Pick 1, optional (blank = as described) | Every Cold Sandwich incl. Build Your Own |
| **Extras** | Extra cheese **+$0.50** (add further extras here at $0.50) | Pick any, optional | All sandwiches, burgers, wraps, Breakfast Sandwich, Burrito, Omelet |
| **Add Cheese** | Cheese **+$0.50** | Pick 1, optional | **Fried Potatoes** and **Side of Eggs** (client 2026-10-11). Its own list, not Extras, so the ticket says "Cheese", not "Extra cheese". Fried Potatoes opens its detail screen for it |
| **Bun** | Kaiser Bun (default), plus the Bread list, named as there | Pick 1, optional | The 7 burgers |
| **Wrap** | White Tortilla, Spinach Tortilla (Tomato Tortilla off 2026-11-30) | Pick 1, required | All 7 wraps and Lunch Special. "White", not "Flour (white)" (client 2026-10-12) |
| **BYO Meats & Salads** | Turkey, Ham, Roast Beef (added 2026-11-30), Bacon, Curry Chicken Salad, Walnut Tuna Salad, Egg Salad | Pick 1–3, required | Build Your Own Sandwich (staff match the count to the 1/2/3-meat variation; Square can't tie them together) |
| **BYO Cheese** | American, Pepper Jack, Provolone, Swiss | Pick 1, required | Build Your Own Sandwich |
| **BYO Bread** | Not a list of its own in Square (checked 2026-12-03): Build Your Own uses **Bread** | Pick 1, required | Build Your Own Sandwich |
| **Breakfast Fillings** | Bacon, Sausage, Ham, Turkey, Hamburger (added 2026-11-30), Cheese, Onion, Tomato, Jalapeno, Potato, Mushroom, Olives, Bell Pepper, Everything (Square calls the list Fillings) | Pick any | Burrito, Omelet |
| **Sour Cream or Salsa** | Sour cream, Salsa | Pick 1 | Burrito, Omelet |
| **Breakfast Meat** | Bacon, Sausage, Ham | Pick 1, required | Breakfast Sandwich, Big Breakfast. In Square each has its own **Meat** list (+$1 on the sandwich, +$2 on the Big Breakfast); the Big Breakfast's also has **Beef Patty +$2** since 2026-11-30, and the sandwich's **Turkey Slices +$1** since 2026-12-08 (Mitch) |
| **Eggs** | Scrambled, Sunny side up, Over easy, Over medium, Over hard | Pick 1, required. Every style **except poached**, which the kitchen does not do. Add basted or boiled only if the kitchen offers them. | Big Breakfast (Scrambled picked already). The **Breakfast Sandwich has its own copy**, shown as Eggs ("Eggs (Breakfast Sandwich)" in the Dashboard), with **Over hard** picked already on the list (Mitch 2026-12-09: the register ignored a default set on the item). A change to the egg styles goes in both |
| **Breakfast Base** | **Biscuit, Croissant, English Muffin** (the three the menu names — list them first), then White, Wheat, Rye (no 12 Grain since 2026-12-04) | Pick 1, required | Breakfast Sandwich, and the **Toast, Biscuit or English Muffin** side (toast = White, Wheat or Rye) |
| **Side 1, Side 2, Side 3** | **Not made by hand.** The kitchen board writes them every morning from the day's sides: the day's side (or Chef's Choice) picked already, then the Deli Salads to swap in, all $0. See `kitchen/README.md`, "Sides in Square" | Pick 1, required, the day's side picked already (optional until 2026-10-13: Square Online then couldn't change the pick) | Lunch Special. Replaced the "Choice of Side" list switched by hand (client 2026-10-11) |
| **Leave Off** | **Not made by hand.** The kitchen board writes it every morning from the day's `leaveOff` in specials.json ("No Bacon"); off on a day without one. See `kitchen/README.md`, "Sides in Square" | Pick any, optional, $0 | Lunch Special |
| **No Bacon** | No Bacon | Pick any, optional, $0 (client 2026-10-18). Make it once in the Dashboard. A cooking instruction: prints on the kitchen ticket | Chicken Bacon Wrap (and any other bacon item that gets asked for). Its own list, not the Lunch Special's Leave Off, which the board rewrites each morning |
| **Sugar & Creamer** (internal name Coffee Sugar & Creamer) | Sugar packet, Splenda packet, Gourmet Table Zero Calorie Sweetener packet, Sweet Life Zero Calorie Sweetener packet, Regular Creamer (Coffee Mate), French Vanilla Creamer (Coffee Mate) | Pick any, optional, $0, quantities allowed ("2 Sugar packet") (client 2026-11-09). Made through the API; the sweeteners keep "packet" so a counter sale totals them on the front's list | Coffee |
| **Reuben Dressing** | No dressing | Pick any, optional, $0 | Reuben Sandwich. Holds the thousand island; prints on the kitchen ticket |
| **Kids Main** | Chicken Strips, Grilled Cheese (Corn Dog, Hamburger off 2026-11-30; Square calls the list Main) | Pick 1, required | Kids Meal |
| **Kids Side** | Mac & Cheese, Fresh Fruit (Cinnamon Apples, Tater Tots off 2026-11-30; Square calls the list Sides) | Pick 1, required | Kids Meal |
| **Salad Protein** | Chicken salad, Tuna salad | Pick 1, required | Salad Plate |
| **Plate Protein** | Grilled chicken, Hamburger patty | Pick 1, required | Healthy Plate |
| **Dressing** | Ranch, Italian, Caesar, Honey Dijon, Strawberry Vinaigrette (named so 2026-11-30), French (Square only: left off the printed menus, already printed 2026-11-25) | Pick 1, **optional** (since 2026-10-10, client): left blank, the salad gets the dressing it's made with, so the Strawberry Chicken Salad needs no pick for its own. | Strawberry Chicken, Buffalo Chicken, Chef, Caesar (added 2026-12-07; left blank it gets caesar) and Dinner Salads, the **Tossed Salad** side, and **Lunch Special** (for a special that comes with a tossed salad, or where one is the side picked). **Not** the Taco Salad — it comes with salsa & sour cream. |
| **Hot Sandwich Side** | No Side, Classic Lays (named so 2026-12-02; Regular Chips until then), Baked Lays, BBQ Chips, Cheetos, Doritos, Cucumber Salad, Tortellini Salad, Deviled Egg Potato Salad, Cottage Cheese, Fruit Side (added 2026-11-30), $0; **Dinner Salad +$1**, **Cup of Soup +$1** | Pick 1, **required**, first on the item. **Each morning the kitchen board adds the special's own sides and the day's extra sides at the end** ($0; "Mac & Cheese"; they replaced Deli Salad of the Day, taken off the list and its item archived 2026-12-09, Mitch; since 2026-12-14 the board adds the deli salad that changes too, by name, while there is one) and takes the day before's off (`hotSideList`, Mitch 2026-12-02); leave those last few alone, and edit the rest here as usual | Every Hot Sandwich and burger (Mitch 2026-11-30: each comes with a side and went up $1 for it). The **Dressing** list is on them too, optional and **last**, for the dinner salad. The **Cheeseburger** and **Bacon Cheese Burger** have the Cheese list right after the side with **American picked already** (set on the item, so the shared list stays unpicked for Build Your Own and the Breakfast Sandwich; Mitch 2026-11-30) |
| **Breakfast Toast** | No Toast, Biscuit, Croissant, English Muffin, White, Wheat and Rye Toast (no 12 Grain since 2026-12-04), Tortilla (added 2026-11-30) | Pick 1 | Omelet (toast or a tortilla, not printed on the menus) |
| **Add (on the food)** | Ketchup, Mustard, Mayo | Pick any, optional | Every Hot and Cold Sandwich, the burgers, Build Your Own, Breakfast Sandwich. **Not the wraps** — each comes with its own dressing (ranch, sesame, caesar, dijon), so ketchup, mustard and mayo don't belong on them. A cooking instruction: prints on the kitchen ticket. |
| **Packets (in the bag)** | Ketchup packet, Mustard packet, Mayo packet | Pick any, optional | The same items (so not the wraps either), plus Kids Meal and Fried Potatoes. **Keep the word "packet" in each name**: on a counter sale the kitchen board moves any modifier named "… packet" off the kitchen ticket and onto the front page's "Add from the front" list (an online or DoorDash order keeps them on its kitchen ticket: the kitchen bags those whole). |

Juice is one item, **Bottle Juice**, with no description. The flavour is the
**Juice** modifier list on it, kept by hand in the Dashboard: the flavours are
left over from the old contract and change as they run out, so add or remove
an option there when they do. The menus deliberately don't list flavours
(2026-10-09); customers ask at the counter.

**Caesar Salad** (Full $12, Half $7, like the Chef Salad; Romaine, croutons,
parmesan cheese & caesar dressing) is in Square only for now (Mitch 2026-12-07:
not on the menu yet), so `menu.json` and `catalog-import.csv` don't have it.
It carries the Dressing list, optional on the item (left blank, it gets the
caesar), and Requests. When it goes on the menu, add it to `menu.json`'s
salads, rebuild, and take it out of `SQUARE_ONLY` in `scripts/square-check.mjs`.

**Special Side** (a side from the day's special, ordered on its own) is sold
in Square only: it's on no printed or website menu (client 2026-10-09), so
`menu.json` doesn't have it and neither does `catalog-import.csv`. Keep it in
the Dashboard; its price lives there, like the specials'. Its **Today's Side**
list is written each morning by the kitchen PC from the day's sides
(`kitchen/README.md`, "Sides in Square"), like Lunch Special's Side 1–3.

**Deli Salad of the Day** (Mitch 2026-12-14): one item in Sides, one size, its price set here, **on Square Online once by hand**. Unarchive the one from 2026-12-09 rather than making another. The kitchen board does the rest: what it is goes in its size name from the board's Specials, and it is counted in stock, at 0 (sold out) while there's none (`kitchen/README.md`, "Specials"). Don't rename the item itself: the board finds it by name.

Fountain drinks are **Pepsi products**, one variation each (sweet and
unsweet tea too), from `squareChoices` in `menu.json`. When the fountain
changes, change that list and rebuild.

Also worth setting in Square Online: an **availability schedule** so the
Breakfast category only shows until 12pm and Soup only from 11am (breakfast
runs an hour into lunch since 2026-10-09).

Modifier lists are NOT generated from `menu.json`: if a pick list changes on
the menu (a new bread, a new kids side), update this table and the list in
the Dashboard by hand.
