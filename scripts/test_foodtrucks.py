"""python3 scripts/test_foodtrucks.py: the food truck reader in scripts/fetch_foodtrucks.py, on pages shaped like
foodtrucks-schweiz.ch's location pages and ETH's street food page, and what truck_season.py says about each day."""
import datetime as dt
import json

import closures
import truck_season
from fetch_foodtrucks import HERE, add_by_hand, build, https, keys, parse, parse_api, position, read_links, read_menu

ZH = dt.timezone(dt.timedelta(hours=1))
NOW = dt.datetime(2026, 12, 14, 12, 0, tzinfo=ZH)


def visit(day, time, name, what, where, logo="http://www.food-trucks-deutschland.de/media/entry/logo/a.jpg"):
    return f"""<div class="foodtruckLogo" style="background-color:#fff"><img src="{logo}"></div>
<div class="foodtruckInfo">
<span class="date"><strong>{day} {time} Uhr</strong></span><span class="truck"><strong>{name}</strong>, {what}</span><span class="location">{where}</span>
</div>
<div class="clearfix"></div>
"""


def page(*visits, known=""):
    return f"""<div id="article"><div class="tourData"><h2>Aktuelle Tourdaten</h2><div class="wrapper">
{''.join(visits)}<div class="clearfix"></div>
</div></div>
<p>Über Mittag …</p>
<div class="truckList"><h2>Diese Foodtrucks findet ihr häufiger</h2><div class="wrapper">
{known}</div></div>"""


KNOWN = """<div class="foodtruckLogo" style="background-color:#fff"><img src="http://www.food-trucks-deutschland.de/media/unit/logo/c.png" alt="Logo Chegrill"></div>
<div class="foodtruckInfo">
<h3>Chegrill</h3>
<p>Auf unserem Holzkohlengrill bereiten wir diverse Gerichte frisch zu. Hasta el asado siempre!</p>
<div class="foodtruckImages">
<div class="imgLiquid imgLiquidFill"><img src="http://www.food-trucks-deutschland.de/media/entry/impression/1.jpg"></div>
<div class="imgLiquid imgLiquidFill"><img src="https://s3.eu-central-1.amazonaws.com/x/2.jpg"></div>
<div class="clearfix"></div>
</div>
</div>
<div class="clearfix"></div>
"""

POLY = page(
    visit("Montag", "11:00 bis 15:00", "ElTaconDeOro", "Tacos Al Pastor, Burritos, Quesadillas,", "14.12.2026 - Wolfgang-Pauli-Strasse 14, 8049 Zürich"),
    visit("Freitag", "11:00 bis 14:30", "Willis lieblingsessen", "Poke Bowls + wechselndes Menü", "18.12.2026 - Leonhardstrasse 34, 8001 Zürich"),
)
HONGG = page(visit("Montag", "11:00 bis 15:00", "ElTaconDeOro", "Tacos Al Pastor", "14.12.2026 - Wolfgang-Pauli-Strasse 14, 8049 Zürich"))
IRCHEL = page(
    visit("Freitag", "11:30 bis 14:00", "Chegrill", "Steak-Sandwich, Che-Burger, Vegi Burger", "18.12.2026 - Magistrale Eingang zum Y14 , 8057 Zürich"),
    visit("Dienstag", "11:00 bis 13:30", "Braten &amp; Brot", "Braten Brot ( Bra-Bro) ,Hot Dog", "15.12.2026 - Winterthurerstrasse , 8057 Zürich"),
    known=KNOWN)


def test_parse():
    visits, trucks = parse(IRCHEL, "irchel")
    assert visits[0] == {"t": "chegrill", "place": "irchel", "date": "2026-12-18", "from": "11:30", "to": "14:00",
                         "where": "Magistrale Eingang zum Y14, 8057 Zürich", "pos": [47.39751, 8.54932]}, visits[0]
    assert visits[1]["t"] == "braten-brot" and visits[1]["where"] == "Winterthurerstrasse, 8057 Zürich"
    assert trucks["braten-brot"]["name"] == "Braten & Brot"
    assert trucks["braten-brot"]["what"] == "Braten Brot (Bra-Bro), Hot Dog"
    c = trucks["chegrill"]
    assert c["what"] == "Steak-Sandwich, Che-Burger, Vegi Burger"
    assert c["about"].startswith("Auf unserem Holzkohlengrill")
    assert c["logo"].startswith("https://www.food-trucks-deutschland.de/"), c["logo"]  # https, not mixed content
    assert c["photos"] == ["https://www.food-trucks-deutschland.de/media/entry/impression/1.jpg",
                           "https://s3.eu-central-1.amazonaws.com/x/2.jpg"]
    _, t2 = parse(POLY, "polyterrasse")
    assert t2["eltacondeoro"]["what"] == "Tacos Al Pastor, Burritos, Quesadillas"  # no trailing comma


def api_entry(name, short, offer, start, end, addr, pos, desc="", skip=False, tags=(), pay=("pay_cash",), spot="ETH"):
    return {"name": spot, "description": desc, "skip": skip, "sold_out": False,
            "date": {"start": {"date": start}, "end": {"date": end}},
            "vendor": {"slug": short.lower(), "name": {"short": short, "long": name}, "offer": offer,
                       "tags": list(tags), "payments": list(pay)},
            "location": {"address": {"formated": addr}, "position": {"latitude": str(pos[0]), "longitude": str(pos[1])}},
            "logo": {"url": {"europe": "https://s3.eu-central-1.amazonaws.com/x/logo.png"}}}


API_POLY = {"result": [
    api_entry("Willis lieblingsessen", "Willis foodtruck", "Poke Bowls + wechselndes Menü", "2026-12-18T11:00:00+01:00",
              "2026-12-18T14:30:00+01:00", "Leonhardstrasse 34, 8001 Zürich", (47.37612, 8.54661), "direkt auf der terasse",
              tags=("asian", "vegan", "vegetarian"), pay=("pay_cash", "pay_twint")),
    # a Hönggerberg address with a Polyterrasse position: the address wins
    api_entry("ElTaconDeOro", "ElTaconDeOro", "Tacos Al Pastor,", "2026-12-14T11:00:00+01:00", "2026-12-14T15:00:00+01:00",
              "Wolfgang-Pauli-Strasse 14, 8049 Zürich", (47.37665, 8.54646), "Im Innenhof"),
    api_entry("Rhystorante Food Truck", "Rhystorante", "Ox Beef Burger", "2026-12-16T11:30:00+01:00", "2026-12-16T13:30:00+01:00",
              "Zähringerplatz 6, 8001 Zürich", (47.37387, 8.54506), "Zähringerplatz 6"),
    api_entry("Äss-Bar", "Äss-Bar", "Bäckereiprodukte", "2026-12-16T09:30:00+01:00", "2026-12-16T15:00:00+01:00",
              "Rämistrasse , 8092 Zürich", (47.37324, 8.55021)),
    api_entry("LoStivale", "LoStivale", "Pizza", "2026-12-17T11:00:00+01:00", "2026-12-17T13:15:00+01:00",
              "Leonhardstrasse 34, 8001 Zürich", (47.3761, 8.5466), skip=True),  # cancelled
    {**api_entry("Hungry Pita", "Hungry Pita", "Pitas & Bowls", "2026-12-17T11:00:00+01:00", "2026-12-17T13:15:00+01:00",
                 "Leonhardstrasse 34, 8001 Zürich", (47.3761, 8.5466)), "sold_out": True},
]}


def test_api():
    vs, ts = parse_api(API_POLY, "polyterrasse")
    by = {v["t"]: v for v in vs}
    assert by["lostivale"]["cancelled"] and "cancelled" not in by["ass-bar"]  # it stays, and says so
    assert by["hungry-pita"]["sold"] and "sold" not in by["lostivale"]
    w = by["willis-lieblingsessen"]
    assert w == {"t": "willis-lieblingsessen", "place": "polyterrasse", "date": "2026-12-18", "from": "11:00", "to": "14:30",
                 "where": "Leonhardstrasse 34, 8001 Zürich", "note": "direkt auf der terasse", "pos": [47.37612, 8.54661]}, w
    assert ts["willis-lieblingsessen"]["name"] == "Willis lieblingsessen"  # the long name, as the pages use
    assert ts["willis-lieblingsessen"]["tags"] == ["vegan", "vegetarian"]
    assert ts["willis-lieblingsessen"]["pay"] == ["cash", "TWINT"]
    t = by["eltacondeoro"]
    assert t["place"] == "hoenggerberg" and t["pos"] == [47.40781, 8.50838] and t["note"] == "Im Innenhof", t
    assert ts["eltacondeoro"]["what"] == "Tacos Al Pastor"
    assert by["rhystorante-food-truck"]["place"] == "zb" and "note" not in by["rhystorante-food-truck"]  # the note repeated the address
    a = by["ass-bar"]  # its position is halfway down the Rämistrasse, 500 m away
    assert a["place"] == "eth-zentrum" and a["where"] == "Rämistrasse, 8092 Zürich" and a["pos"] == [47.37758, 8.54683], a


def test_position():
    assert position("Rämistrasse 101, 8092 Zürich", "eth-zentrum", (47.3765, 8.5481)) == [47.3765, 8.5481]  # no square known: the plan's
    assert position("Rämistrasse 101, 8092 Zürich", "eth-zentrum", (46.9, 7.4)) == [47.3764, 8.548]  # Bern: a typo
    assert position("", "irchel") == [47.397, 8.5493]


def test_keys():
    k = "0123456789abcdef" * 4  # made up: the real keys live in the CRAFTPLACES_DIPS secret only
    assert keys({"CRAFTPLACES_DIPS": f"polyterrasse={k}, irchel={k}\nbogus=1 hoenggerberg=not-hex"}) == {"polyterrasse": k, "irchel": k}
    assert keys({}) == {}


def test_build():
    out = build({"polyterrasse": POLY, "hoenggerberg": HONGG, "irchel": IRCHEL}, {}, {}, NOW.date(), NOW)
    vs = out["visits"]
    # the Hönggerberg visit the Polyterrasse page lists too: once, on the Hönggerberg
    taco = [v for v in vs if v["t"] == "eltacondeoro"]
    assert len(taco) == 1 and taco[0]["place"] == "hoenggerberg", taco
    assert [v["date"] for v in vs] == sorted(v["date"] for v in vs)
    assert out["places"]["irchel"]["uni"] == "uzh" and out["places"]["polyterrasse"]["campus"] == "Zentrum"
    assert set(out["trucks"]) == {"eltacondeoro", "willis-lieblingsessen", "chegrill", "braten-brot"}

    # Irchel doesn't answer next time: its visits stay; past days drop out
    later = dt.datetime(2026, 12, 16, 9, 0, tzinfo=ZH)
    again = build({"polyterrasse": POLY, "hoenggerberg": HONGG, "irchel": None}, {}, out, later.date(), later)
    assert {v["t"] for v in again["visits"]} == {"willis-lieblingsessen", "chegrill"}, again["visits"]
    assert again["trucks"]["chegrill"]["about"]  # what we knew about the truck stays
    assert again["src"] == {"polyterrasse": "page", "hoenggerberg": "page", "irchel": "kept"}

    # with the API: its schedule for that point (and the page's photos), the page's for the others
    both = build({"polyterrasse": POLY, "hoenggerberg": HONGG, "irchel": IRCHEL}, {"polyterrasse": API_POLY}, {}, NOW.date(), NOW)
    assert both["src"]["polyterrasse"] == "api"
    ts = {v["t"] for v in both["visits"]}
    assert {"rhystorante-food-truck", "ass-bar", "chegrill", "lostivale"} <= ts, ts
    assert sum(v["t"] == "eltacondeoro" for v in both["visits"]) == 1  # listed by the API and the Hönggerberg page
    assert both["trucks"]["chegrill"]["photos"]  # from the Irchel page


# ---- the season

ETH_PAGE = """<h1>Street Food</h1><h2>Vendors 2026<br> </h2>
<h3>ETH Zurich, Zentrum: 14 September - 18 December 2026</h3>
<div data-init="ethTableApp"data-json-url="/en/campus/street-food/_jcr_content/par/table_1.tableComp.json"></div>
<h3>ETH Zurich, H&ouml;nggerberg: 3 August &ndash; 18 December 2026</h3>
<div data-init="ethTableApp"data-json-url="/en/campus/street-food/_jcr_content/par/table.tableComp.json"></div>
<div data-json-url="https://example.com/other.json"></div>"""
LINK = '<a href="https://x.ch"><span class="eth-link__label">external page </span>{}<span class="icon"></span></a>'
TABLE = {"tbody": {"rows": [{"cells": [{"content": c} for c in ("<b>Monday</b>", LINK.format(n), "Coffee", "CLA")]}
                            for n in ("Miró Coffee", "&Auml;ss Bar", "Bra-Bro-Gourmet")]}}
DEC = {"Zentrum": [["2026-09-14", "2026-12-18"]], "Hönggerberg": [["2026-08-03", "2026-12-18"]]}


def failing(_url):
    raise OSError("timed out")


def test_season_page():
    today = dt.date(2026, 12, 23)
    s = truck_season.season(None, today, lambda url: ETH_PAGE, lambda url: TABLE)
    assert s["spans"] == DEC and s["src"] == "page" and s["checked"] == "2026-12-23", s
    assert s["vendors"] == ["Bra-Bro-Gourmet", "Miró Coffee", "Äss Bar"], s["vendors"]
    german = ETH_PAGE.replace("14 September - 18 December", "vom 14. September - 18. Dezember").replace("3 August &ndash; 18 December", "3. August bis 18. Dezember")
    assert truck_season.read_page(german)[0] == DEC
    assert len(truck_season.read_page(ETH_PAGE)[1]) == 2  # only ETH's own tables
    over = "<h3>ETH Zurich, Zentrum: 2 November - 5 February 2027</h3>"
    assert truck_season.read_page(over)[0] == {"Zentrum": [["2026-11-02", "2027-02-05"]]}
    for odd in ("5 Foober - 7 May 2027", "30 February - 7 May 2027", "7 May 2026 - 1 May 2028"):
        assert truck_season.read_page(f"<h3>Zentrum: {odd}</h3>")[0] == {}, odd

    # the page can't be read, or has no dates: those of the last run, else the ones in the script
    for get in (failing, lambda url: "<h1>Page not found</h1>"):
        kept = truck_season.season(s, today, get, failing)
        assert kept["spans"] == DEC and kept["src"] == "kept" and kept["checked"] == "2026-12-23"
        fixed = truck_season.season(None, today, get, failing)
        assert fixed["spans"] == DEC and fixed["src"] == "fixed"
        assert truck_season.season(fixed, today, get, failing)["src"] == "fixed"
    # only the tables fail: the vendors of the last run
    assert truck_season.season(s, today, lambda url: ETH_PAGE, failing)["vendors"] == s["vendors"]

    # the next season is on the page before this one is over, and a last day that was corrected
    spring = ETH_PAGE.replace("14 September - 18 December 2026", "22 February - 4 June 2027")
    assert truck_season.season(s, today, lambda url: spring, failing)["spans"]["Zentrum"] == [["2026-09-14", "2026-12-18"], ["2027-02-22", "2027-06-04"]]
    sooner = ETH_PAGE.replace("14 September - 18 December", "14 September - 11 December")
    assert truck_season.season(s, today, lambda url: sooner, failing)["spans"]["Zentrum"] == [["2026-09-14", "2026-12-11"]]


SEASON = {**truck_season.FIXED, "src": "page", "vendors": ["Miró Coffee", "Äss Bar"]}
CLOSED = closures.read("""2026-12-24 2027-01-03 ETH reason=holiday src=manual Christmas
2026-12-24 2027-01-03 UZH uni=uzh reason=holiday src=auto Christmas
2026-10-12 2026-10-12 ETH reason=holiday src=manual A day off""")[0]
PLACES = {"hoenggerberg": {"uni": "eth", "building": "HPH"}, "polyterrasse": {"uni": "eth", "building": "HG"},
          "zb": {"uni": "both", "building": None}, "irchel": {"uni": "uzh", "building": "Y14"}}


def doubts(day, place, name="Chegrill", what="Steak", season=SEASON):
    return truck_season.doubts({"date": day, "place": place}, {"name": name, "what": what}, PLACES[place], season, CLOSED)


def test_season_days():
    assert doubts("2026-12-18", "hoenggerberg") == {}  # the last day
    assert doubts("2026-12-21", "hoenggerberg") == {"off": "season"} == doubts("2026-12-21", "polyterrasse")
    assert doubts("2026-08-10", "hoenggerberg") == {} and doubts("2026-08-10", "polyterrasse") == {"off": "season"}  # it begins later there
    # coffee and the bakery follow the season if ETH lists them as vendors, else nobody knows
    assert doubts("2026-12-21", "hoenggerberg", "Miró Coffee Truck", "Specialty coffee") == {"off": "season"}
    assert doubts("2026-12-21", "hoenggerberg", "Äss-Bar", "Bäckereiprodukte") == {"off": "season"}
    assert doubts("2026-12-21", "hoenggerberg", "Another one", "Kaffee") == {"unsure": "coffee"}
    # holidays and closures, also inside the season
    assert doubts("2026-10-12", "polyterrasse") == {"off": "holiday"} and doubts("2026-10-12", "irchel") == {}
    assert doubts("2026-12-24", "hoenggerberg") == {"off": "holiday"} == doubts("2026-12-28", "irchel")
    # a new semester, and ETH's page still has the old dates: not surely away
    assert doubts("2027-03-01", "polyterrasse") == {"unsure": "season"}
    known = {**SEASON, "spans": {"Zentrum": [["2026-09-14", "2026-12-18"], ["2027-03-08", "2027-06-04"]], "Hönggerberg": []}}
    assert doubts("2027-03-01", "polyterrasse", season=known) == {"off": "season"} and doubts("2027-03-08", "polyterrasse", season=known) == {}


def test_irchel_and_zb():
    # ETH's season doesn't count at Irchel: open in the lecture period, not confirmed outside of it
    assert doubts("2026-12-18", "irchel") == {} and doubts("2027-06-04", "irchel") == {}
    assert doubts("2026-12-21", "irchel") == {"unsure": "lectures"} == doubts("2027-01-11", "irchel")
    # the Zentralbibliothek belongs to neither: only its own holidays
    assert doubts("2026-12-21", "zb") == {} == doubts("2026-12-28", "zb")


def test_season_in_the_file():
    """The page and the API give the same marks, and a later run judges a kept visit anew"""
    now = dt.datetime(2026, 12, 14, 12, 0, tzinfo=ZH)
    short = {**SEASON, "spans": {"Zentrum": [["2026-09-14", "2026-12-16"]], "Hönggerberg": [["2026-08-03", "2026-12-16"]]}}
    pages = {"polyterrasse": POLY, "hoenggerberg": HONGG, "irchel": IRCHEL}
    for apis in ({}, {"polyterrasse": API_POLY}):
        out = build(pages, apis, {}, now.date(), now, short, CLOSED)
        by = {v["t"]: v for v in out["visits"]}
        assert by["willis-lieblingsessen"]["off"] == "season" and "off" not in by["eltacondeoro"], by
        assert "off" not in by["chegrill"] and "unsure" not in by["chegrill"]
        assert out["season"] == short and all(len(v["pos"]) == 2 for v in out["visits"])
    later = build({p: None for p in pages}, {}, out, now.date(), now, SEASON, CLOSED)  # the last day was corrected
    assert "off" not in {v["t"]: v for v in later["visits"]}["willis-lieblingsessen"]


# ---- by hand: websites, menus, photos

def test_links():
    links = read_links("# a comment\nchegrill  https://www.chegrill.ch/  https://www.chegrill.ch/menu  2026-12-23  # imprint\n"
                       "tenz https://www.tenz.ch/ - 2026-12-23\nbad javascript:alert(1) - 2026-12-23\nshort https://x.ch/ 2026-12-23\n")
    assert links == {"chegrill": {"web": "https://www.chegrill.ch/", "menuPage": "https://www.chegrill.ch/menu"},
                     "tenz": {"web": "https://www.tenz.ch/"}, "bad": {}}, links
    assert https("http://a.ch/x.jpg") == "https://a.ch/x.jpg" and https("//a.ch/x") is None and https('https://a.ch/"onload=') is None


MENU = {"source": "https://x.ch/menu", "checked": "2026-12-23", "dishes": [{"name": "Momo", "price": "15.00", "veg": "vegan"}, {"price": "3"}]}


def test_by_hand():
    assert read_menu(MENU)["dishes"] == [{"name": "Momo", "price": "15.00", "veg": "vegan"}]  # without a name: left out
    assert all(read_menu(m) is None for m in (None, {}, {**MENU, "source": "x"}, {**MENU, "checked": ""}, {**MENU, "dishes": []}))
    info = {"tags": ["vegan"], "pay": ["cash"], "photos": ["http://x.ch/1.jpg"], "photosFrom": "https://x.ch/", "menu": MENU}
    bare = {"name": "A", "tags": []}
    add_by_hand(bare, {"web": "https://x.ch/"}, info)
    assert bare["tags"] == ["vegan"] and bare["photos"] == ["https://x.ch/1.jpg"] and bare["photosFrom"] == "https://x.ch/" and bare["menu"]
    # the plan's own photos, tags and payments count first; without website, menu and photo it is just a truck
    full = {"name": "B", "tags": ["vegetarian"], "photos": ["https://y.ch/1.jpg"], "pay": ["TWINT"], "web": "https://old.ch/"}
    add_by_hand(full, {}, info)
    assert full["tags"] == ["vegetarian"] and full["photos"] == ["https://y.ch/1.jpg"] and "photosFrom" not in full and "web" not in full
    none = {"name": "C"}
    add_by_hand(none, {}, {})
    assert none == {"name": "C"}


def test_files_by_hand():
    links = read_links((HERE / "truck_links.txt").read_text())
    lines = [x for x in (HERE / "truck_links.txt").read_text().splitlines() if x and not x.startswith("#")]
    assert len(links) == len(lines) and all(x.get("web") for x in links.values()), "a line of truck_links.txt can't be read"
    for tid, info in json.loads((HERE / "truck_info.json").read_text()).items():
        assert not info.get("menu") or read_menu(info["menu"]), tid
        assert not info.get("photos") or (https(info["photosFrom"]) and all(map(https, info["photos"]))), tid
        assert set(info.get("tags", [])) <= {"vegan", "vegetarian"}, tid


if __name__ == "__main__":
    for name, test in list(globals().items()):
        if name.startswith("test_"):
            test()
    print("food truck tests passed")
