"""Build a Square catalog import CSV from src/_data/menu.json.

    npm run square                      → square/catalog-import.csv
    python scripts/square-catalog.py [template.csv] [out.csv]

Prices and descriptions come from menu.json so nothing is retyped. The layout
— which choices are variations, which item names read better in Square — is
decided here, in one place; square/README.md explains it and lists the
modifier lists that Square's import cannot carry.

The template is Square's own blank catalog export (square/template.csv). Its
five instruction/header rows are copied through verbatim.
"""
import csv, json, io, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MENU = os.path.join(REPO, "src", "_data", "menu.json")
TEMPLATE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "square", "template.csv")
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, "square", "catalog-import.csv")

menu = json.load(open(MENU, encoding="utf-8"))
cats = {c["id"]: c for c in menu["categories"]}

def item(cat_id, name):
    for i in cats[cat_id].get("items", []):
        if i["name"] == name:
            return i
    raise KeyError((cat_id, name))

rows = []

def add(name, category, variations, description="", skip_detail=None):
    """variations: list of (variation name, price)."""
    if skip_detail is None:
        # Straight to the ticket only when there is nothing to choose.
        skip_detail = len(variations) == 1
    for vname, price in variations:
        rows.append({
            "Item Name": name,
            "Customer-facing Name": name,
            "Variation Name": vname,
            "Description": description,
            "Categories": category,
            "Reporting Category": category,
            "Item Type": "Prepared food and beverage",
            "Price": f"{price:.2f}",
            "Archived": "N",
            "Sellable": "Y",
            "Contains Alcohol": "N",
            "Stockable": "N",
            "Skip Detail Screen in POS": "Y" if skip_detail else "N",
        })

def one(name, category, price, description="", skip_detail=None):
    add(name, category, [("Regular", price)], description, skip_detail)

# ── Breakfast ──────────────────────────────────────────────
B = "Breakfast"
fillings = cats["breakfast"]["note"]  # build-your-own filling list
# The half is a `variants` row on the menus since 2026-11-17; one item, two sizes, in Square.
bg = item("breakfast", "Biscuits & Gravy")
add("Biscuit & Gravy", B, [("Full", bg["price"])] + [(v["size"], v["price"]) for v in bg["variants"]],
    "Full is two biscuits, half is one. Served until 12pm.")
i = item("breakfast", "Big Breakfast")
# Spelled out for Square rather than taken from menu.json's short line: eggs
# are cooked any style but poached (the Eggs modifier, client 2026-09-30), the
# meat is the Breakfast Meat modifier and the toast defaults to white. Square
# only — the printed menus keep "2 eggs, potatoes, meat & toast".
# The meat is priced as an add-on in Square (client 2026-10-06): the item is
# `squareBase` ($8), the Meat list adds $2 for bacon, sausage or ham and
# nothing for No Meat. The menus still say $10, the price with meat.
one("Big Breakfast", B, i.get("squareBase", i["price"]),
    "2 fresh cracked eggs your way, potatoes, white toast and your choice of 2 sausage patties, 5 slices of bacon or 4 slices of ham. Served until 11am.",
    skip_detail=False)
one("Burrito", B, item("breakfast", "Burrito")["price"],
    "Build your own: bacon, sausage, ham, cheese, onion, bell pepper, tomato, jalapeno, potato, mushroom, olives. Served with sour cream or salsa. Served until 12pm.",
    skip_detail=False)
om = item("breakfast", "Omelet")
add("Omelet", B, [(s["size"], s["price"]) for s in om["sizes"]],
    "Made with fresh cracked eggs. Build your own: bacon, sausage, ham, cheese, onion, bell pepper, tomato, jalapeno, potato, mushroom, olives. Served with sour cream or salsa and toast. Served until 12pm.")
i = item("breakfast", "Breakfast Sandwich")
# Meat is a +$1 add-on in Square (client 2026-10-06), as on the Big Breakfast.
# "Fresh cracked" is Square only, as on the Big Breakfast, Omelet and Side of
# Eggs (client 2026-11-09); the menus keep the shorter line.
# Spelled out here since the menus shortened theirs (2026-11-17).
one("Breakfast Sandwich", B, i.get("squareBase", i["price"]),
    "One fresh cracked egg, cheese & choice of bacon, sausage, ham or turkey, on a biscuit, croissant, English muffin, wheat or white bread. Served until 12pm.", skip_detail=False)

# ── Breakfast sides ────────────────────────────────────────
BS = "Breakfast Sides"
# One item; WHICH bread is the Breakfast Base modifier (square/README.md),
# the same list as the Breakfast Sandwich, so "toast" always says white,
# wheat or 12 grain. It used to be Toast / Biscuit / English Muffin
# variations, which left the toast's bread unsaid (client 2026-10-08).
# Named "Breakfast Toast" in Square; toast is two slices (client 2026-11-09).
one("Breakfast Toast", BS, item("breakfast_sides", "Toast, Biscuit or English Muffin")["price"], "Toast is two slices.")
# Fried Potatoes opens its detail screen: it carries the Add Cheese list
# (client 2026-10-11), like the Side of Eggs below.
for n, label in [("Bacon (4 slices)", "Bacon (4 slices)"), ("Sausage (2 patties)", "Sausage (2 patties)"),
                 ("Hamburger Patty", "Hamburger Patty (4oz)"),  # menus leave "(4oz)" off for room
                 ("Fried Potatoes", "Fried Potatoes"), ("Side of Gravy", "Side of Gravy")]:
    one(label, BS, item("breakfast_sides", n)["price"], skip_detail=False if n == "Fried Potatoes" else None)
# Priced per egg on the menus ("$1.75 each", client 2026-11-09); Square keeps
# the 1 / 2 / 3 Egg variations. "Fresh cracked" is Square only, as on the omelet.
eg = item("breakfast_sides", "Side of Eggs")
add("Side of Eggs", BS, [(f"{n} Egg{'s' if n > 1 else ''}", round(eg["price"] * n, 2)) for n in (1, 2, 3)],
    "Fresh cracked eggs, cooked your way.", skip_detail=False)

# ── Wraps (flat price from the category sizing line) ───────
W = "Wraps"
wrap_price = cats["wraps"]["sizing"][0]["price"]
for i in cats["wraps"]["items"]:
    desc = (i.get("description", "") + ". " if i.get("description") else "") + "On a flour (white) tortilla, or choose a spinach wrap."
    one(i["name"], W, i.get("price", wrap_price), desc, skip_detail=False)

# ── Cold sandwiches ────────────────────────────────────────
C = "Cold Sandwiches"
for i in cats["sandwiches"]["items"]:
    # No description of its own ("Curry Chicken Salad Sandwich") → the filling
    # is the name, so say it: "Curry chicken salad on white bread".
    d = i.get("description") or i["name"].removesuffix(" Sandwich").lower()
    bread = i.get("defaultBread")
    if bread and "on " + bread.lower() not in d.lower():
        d += " on " + ("white bread" if bread == "White" else bread.lower())
    d = d[0].upper() + d[1:] + ". Choice of bread."
    one(i["name"], C, i["price"], d, skip_detail=False)

# ── Build your own ─────────────────────────────────────────
BYO = cats["build_sandwich"]
# No half since 2026-11-17 (Mitch), so nothing about a half on a croissant.
add("Build Your Own Sandwich", C, [(i["name"], i["price"]) for i in BYO["items"]],
    "Pick your meats (the curry chicken, walnut tuna and egg salads count as a meat), a cheese and a bread. "
    "Served with lettuce, tomato, pickle & onion.")

# ── Hot sandwiches ─────────────────────────────────────────
H = "Hot Sandwiches"
kaiser = "On a Kaiser roll with lettuce, tomato, pickle & onion."
# Made with beef or chicken at the same price (the category note says so):
# one Square item each, with Beef / Chicken variations.
beef_or_chicken = {"Hamburger", "Cheeseburger", "Navajo Burger", "Bacon Cheese Burger",
                   "Mushroom Swiss Burger", "Cordon Bleu Sandwich", "Patty Melt"}
for i in cats["hot_sandwiches"]["items"]:
    if i["name"] in beef_or_chicken:
        d = i.get("description", "")
        if i["name"].startswith("Patty Melt"):
            d = d + "."  # already says "on rye"
        else:
            d = (d + ". " if d else "") + kaiser
        # The usual meat first: it's what the POS rings unless someone picks
        # the other, and the kitchen board flags whichever isn't first.
        meats = ["Beef", "Chicken"]
        if i.get("defaultMeat") == "Chicken":
            meats.reverse()
        add(i["name"], H, [(m, i["price"]) for m in meats], d)
    else:
        d = i.get("description", "")
        bread = i.get("defaultBread")
        if bread and bread.lower() not in d.lower():
            d = d + f" on {bread.lower()}"
        one(i["name"], H, i["price"], d + ". Choice of bread.", skip_detail=False)

# ── Salads ─────────────────────────────────────────────────
S = "Salads"
full, half = cats["salads"]["sizing"][0]["price"], cats["salads"]["sizing"][1]["price"]
for i in cats["salads"]["items"]:
    if "price" in i:
        one(i["name"], S, i["price"], i.get("description", "") + ".", skip_detail=False)
    else:
        add(i["name"], S, [("Full", full), ("Half", half)], i.get("description", "") + ".")

# ── Soup ───────────────────────────────────────────────────
add("Soup of the Day", "Soup", [(i["name"], i["price"]) for i in cats["soup"]["items"]], "Starting at 11am.")

# ── Kids ───────────────────────────────────────────────────
k = cats["kids"]
mains = ", ".join(k["picks"][0]["options"])
sides = ", ".join(k["picks"][1]["options"])
one("Kids Meal", "Kids Meals", k["sizing"][0]["price"],
    f"12 & under. One main ({mains}) and one side ({sides}).", skip_detail=False)

# ── Sides ──────────────────────────────────────────────────
SD = "Sides"
for i in cats["sides"]["items"]:
    if i["name"] == "Chips":
        add("Chips", SD, [(v.strip(), i["price"]) for v in i["description"].split(",")])
    elif i.get("choices"):
        # Deli Salads: one row on the menu, but an item per kind in Square, as
        # they were before the menu folded them together (2026-10-08), named
        # exactly as listed. A Tossed Salad carries the Dressing list, so
        # it opens its detail screen (none on the menu since 2026-11-19: Deli Salad of the Day).
        for v in i["choices"]:
            one(v, SD, i["price"], skip_detail=False if v == "Tossed Salad" else None)
    else:
        one(i["name"], SD, i["price"])

# ── Drinks ─────────────────────────────────────────────────
D = "Drinks"
for i in cats["drinks"]["items"]:
    if i["name"] == "Iced Tea / Fountain Drink":
        # A variation per drink (squareChoices), so an online or DoorDash
        # order says which one to pour (client 2026-10-13; it was just Iced
        # Tea / Fountain Drink before). Also counts which one sells.
        add("Iced Tea / Fountain Drink", D, [(v, i["price"]) for v in i["squareChoices"]],
            "Sweet or unsweet tea, or a Pepsi fountain drink.")
    elif i["name"] == "Coffee / Hot Tea":
        # Regular, Decaf and Hot Tea variations (squareChoices), so an online
        # or DoorDash order says which pot (client 2026-11-09; Hot Tea, Mitch
        # 2026-11-19). Sugar and creamer are the Sugar & Creamer modifier
        # list (square/README.md).
        add(i["name"], D, [(v, i["price"]) for v in i["squareChoices"]], "Regular or decaf coffee, or hot tea.")
    elif i["name"] == "Bottle Juice":
        # One item; the flavour is the Juice modifier list in Square (made by
        # hand, see square/README.md), as the till was set up on 2026-10-05.
        # No description: the flavours change, and the modifier list is
        # what online ordering shows anyway.
        one("Bottle Juice", D, i["price"])
    else:
        one(i["name"], D, i["price"], (i["description"] + ".") if i.get("description") else "")

# ── Desserts (sold all day) ────────────────────────────────
for i in cats["desserts"]["items"]:
    one(i["name"], "Desserts", i["price"], (i["description"] + ".") if i.get("description") else "")

# ── Write: template's five header lines verbatim, then rows ─
raw = open(TEMPLATE, encoding="utf-8", newline="").read()
lines = raw.splitlines(keepends=True)
header = next(csv.reader([lines[4]]))
# Square renamed "Skip Detail Screen in POS" to "Auto Add Item to Check"
# (seen in a library export, 2026-10-01). Same Y/N meaning: ring the item
# straight onto the ticket without opening its options. Write the value
# under whichever name this template uses.
if "Auto Add Item to Check" in header:
    for r in rows:
        r["Auto Add Item to Check"] = r.pop("Skip Detail Screen in POS")
buf = io.StringIO()
w = csv.DictWriter(buf, fieldnames=header, lineterminator="\n", extrasaction="raise")
for r in rows:
    w.writerow({h: r.get(h, "") for h in header})
with open(OUT, "w", encoding="utf-8", newline="") as f:
    f.write("".join(lines[:5]))
    if not lines[4].endswith("\n"):
        f.write("\n")
    f.write(buf.getvalue())

items = []
for r in rows:
    if r["Item Name"] not in items:
        items.append(r["Item Name"])
print(f"{len(items)} items, {len(rows)} rows -> {OUT}")
