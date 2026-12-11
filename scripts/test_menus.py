"""python3 scripts/test_menus.py: the mensa menu reader in scripts/fetch_menus.py, on an answer shaped like ETH's."""
import datetime as dt

from fetch_menus import dish_key, parse_eth, prices, update_history, words

MON = dt.date(2026, 12, 7)


def line(counter, name, desc="", price=(6.4, 9.6, 12.5), classes=(), img="https://idapps.ethz.ch/cookpit-pub-services/v1/images/123"):
    groups = ["Studierende", "Mitarbeitende", "Externe"]
    return {"name": counter, "meal": {
        "line-id": 1, "name": name, "description": desc, "price-unit-code": 1, "price-unit-desc": "Portion",
        "price-unit-desc-short": "Port.",
        "meal-price-array": [{"price": p, "customer-group-code": i, "customer-group-position": i + 1,
                              "customer-group-desc": groups[i], "customer-group-desc-short": groups[i][:4]}
                             for i, p in enumerate(price)],
        "meal-class-array": [{"code": 1, "position": 1, "desc-short": c[:4], "desc": c} for c in classes],
        "image-url": img}}


ROOT = {"weekly-rota-array": [
    {"weekly-rota-id": 1, "facility-id": 9, "valid-from": "2026-12-07", "valid-to": "2026-12-13", "day-of-week-array": [
        {"day-of-week-code": 2, "day-of-week-desc": "Dienstag", "day-of-week-desc-short": "Di", "opening-hour-array": [
            {"time-from": "11:00", "time-to": "14:00", "meal-time-array": [
                {"name": "Mittagessen", "time-from": "11:15", "time-to": "13:30", "line-array": [
                    line("STREET", "Chicken Tikka Masala", "Basmatireis  Raita"),
                    line("GARDEN", "Rösti mit Spiegelei", "Rahmspinat", (5.9, 9.1, 12.0), ["vegetarisch"]),
                    line("HOME", "Geschlossen", img=None),
                    line("GRILL", "Ausverkauft", "Dieses Gericht ist bereits ausverkauft", (0, 0, 0)),
                    line("Hot & Cold 100g", "Hot & Cold Buffet", "Salate", (2.2, 2.6, 3.1), ["vegetarisch"]),
                    {"name": "PIZZA"},  # no meal that day
                ]},
                {"name": "Abendessen", "time-from": "17:30", "time-to": "19:30", "line-array": [
                    line("GARDEN", "Linsen-Dal mit Naan", "", (6.9, 9.9, 13.0), ["vegan"], img=None)]},
            ]}]},
        {"day-of-week-code": 6, "day-of-week-desc": "Samstag", "day-of-week-desc-short": "Sa"},  # closed: no opening hours
    ]},
    {"weekly-rota-id": 2, "facility-id": 999, "valid-from": "2026-12-07", "valid-to": "2026-12-13",  # a mensa we don't list
     "day-of-week-array": [{"day-of-week-code": 1, "opening-hour-array": [{"meal-time-array": [
         {"name": "Mittag", "line-array": [line("X", "Something")]}]}]}]},
    {"weekly-rota-id": 3, "facility-id": 10, "valid-from": "2026-11-30", "valid-to": "2026-12-06",  # last week's rota
     "day-of-week-array": [{"day-of-week-code": 1, "opening-hour-array": [{"meal-time-array": [
         {"name": "Mittag", "line-array": [line("X", "Old dish")]}]}]}]},
]}

d = parse_eth(ROOT, MON)
assert [(x["m"], x["date"], x["meal"], x["line"], x["name"]) for x in d] == [
    ("eth:9:lunch", "2026-12-08", "lunch", "STREET", "Chicken Tikka Masala"),
    ("eth:9:lunch", "2026-12-08", "lunch", "GARDEN", "Rösti mit Spiegelei"),
    ("eth:9:lunch", "2026-12-08", "lunch", "Hot & Cold 100g", "Hot & Cold Buffet"),
    ("eth:9:dinner", "2026-12-08", "dinner", "GARDEN", "Linsen-Dal mit Naan"),
], d
assert d[0]["p"] == [6.4, 9.6, 12.5] and d[0]["veg"] == 0 and d[0]["desc"] == "Basmatireis Raita"
assert d[0]["img"] == "https://idapps.ethz.ch/cookpit-pub-services/v1/images/123?client-id=ethz-wcms"
assert d[1]["veg"] == 1 and d[3]["veg"] == 2 and d[3]["img"] is None
assert d[2]["per"] == "100 g" and d[0]["per"] is None
from fetch_menus import per_weight
assert per_weight({"name": "Warmes Buffet"}, "Globetrotter") == "100 g"
assert per_weight({"name": "Pizza", "price-unit-desc": "100 Gramm"}, "X") == "100 g"
assert per_weight({"name": "Pizza", "price-unit-desc": "Portion"}, "X") is None
assert parse_eth({}, MON) == [] and parse_eth({"weekly-rota-array": None}, MON) == []

# prices: by group name, unnamed groups fill gaps, one price only
assert prices([{"price": 12.5, "customer-group-desc": "Externe", "customer-group-position": 3},
               {"price": 6.4, "customer-group-desc": "Studierende", "customer-group-position": 1}]) == [6.4, None, 12.5]
assert prices([{"price": 7, "customer-group-desc": "Alle", "customer-group-position": 1}]) == [7, None, None]
assert prices(None) == [None, None, None]

# the same dish under another name
assert dish_key("Chicken Tikka Masala") == dish_key("Poulet Tikka Masala") == dish_key("Tikka Masala mit Huhn")
assert dish_key("Rösti mit Spiegelei") == dish_key("Roesti mit Spiegelei".replace("oe", "ö"))
assert dish_key("Älplermagronen") == dish_key("Alplermagrone") == "alplermagrone"
assert words("Penne all'arrabbiata, Tomaten") == ["penne", "arrabbiata", "tomate"]
assert dish_key("Rindsgeschnetzeltes") != dish_key("Chicken Tikka Masala")
assert dish_key("Kara Ninniku Ramen", 1) != dish_key("Kara Ninniku Ramen", 0)  # Planted vs Poulet: two dishes
assert dish_key("Hörnli vegan", 2) == dish_key("Hörnli vegan")  # "vegan" in the name already
assert "vegan" in d[3]["key"].split()

# history: past days only, no duplicates, old entries dropped
h = update_history({"old": [["2025-01-01", "eth:9:lunch", "Old"]]}, d, dt.date(2026, 12, 8))
assert h[d[0]["key"]] == [["2026-12-08", "eth:9:lunch", "Chicken Tikka Masala"]] and "old" not in h
h = update_history(h, d, dt.date(2026, 12, 8))
assert len(h[d[0]["key"]]) == 1
assert update_history({}, d, dt.date(2026, 12, 7)) == {}  # all in the future
print("menus ok")
