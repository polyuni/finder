"""This week's and next week's mensa menus, with a photo per dish, to site/data/menus.json. Run by fetch_live.sh
a few times a day.

ETH: ETH's own menu service, as used by ethz.ch's mensa pages and the open-source MensaZH app
(github.com/fflopsi/mensa-zh, ETHMensaProvider.kt):
  GET https://idapps.ethz.ch/cookpit-pub-services/v1/weeklyrotas?client-id=ethz-wcms&lang=de&rs-first=0&rs-size=150
      &valid-after=<monday>
  → "weekly-rota-array": [{"facility-id", "valid-from", "valid-to", "day-of-week-array": [{"day-of-week-code" (1 = Mon),
    "opening-hour-array": [{"meal-time-array": [{"name" (Mittag / Abend), "line-array": [{"name" (the counter),
    "meal": {"name", "description", "meal-price-array": [{"price", "customer-group-desc", "customer-group-position"}],
    "meal-class-array": [{"desc"}], "image-url"}}]}]}]}]}]
  A photo is "image-url" plus ?client-id=ethz-wcms.
UZH: its mensas (ZFV) publish menus only through an API that needs a private key, so UZH is not in here (yet).

Writes {"generated", "weeks": [monday, …], "mensas": {id: {"name", "campus", "building", "meal", "hours", "link"}},
"dishes": [{"m": mensa id, "date", "meal": "lunch"|"dinner", "line", "name", "desc", "p": [student, staff, external]
(CHF, null where not sold to that group), "per": "100 g" for a buffet priced by weight | null, "veg": 0 | 1 vegetarian
| 2 vegan, "img": url|null, "key": dish key}]}. Sold-out and closed lines are left out.
and keeps site/data/menu_history.json {key: [[date, mensa id, name], …]} (the last 400 days): how often a dish comes
back, and the names it came under.

The dish key recognises a dish that comes back under a slightly different name: the main line's words, lower case,
without accents, filler words and plurals, with a few German/English pairs made one word, sorted. The site compares
keys word by word (mensa.js sameDish) for near matches.
"""
import datetime as dt
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

ZH = ZoneInfo("Europe/Zurich")
DATA = Path(__file__).resolve().parent.parent / "site" / "data"
API = ("https://idapps.ethz.ch/cookpit-pub-services/v1/weeklyrotas?client-id=ethz-wcms&lang=de&rs-first=0&rs-size=150"
       "&valid-after={monday}")
HISTORY_DAYS = 400
HISTORY_VERSION = 2  # raise when dish_key changes
FORMAT = 2  # menus.json's "v": raise when the output changes, and fetch_live.sh's check with it, to fetch again at once
ETH_PAGE = "https://ethz.ch/de/campus/erleben/gastronomie-und-einkaufen/gastronomie/restaurants-und-cafeterias/"

# (facility id, meal) → name, campus, building for distances (the building it is in or next to), opening times, page.
# From MensaZH's eth/locations.json.
ETH = {
    (8, "lunch"): ("Archimedes", "Zentrum", "CAB", "11:00–14:00", "zentrum/archimedes"),
    (3, "lunch"): ("Clausiusbar", "Zentrum", "CAB", "11:00–14:00", "zentrum/clausiusbar"),
    (5, "lunch"): ("Dozentenfoyer", "Zentrum", "HG", "11:30–13:30", "zentrum/dozentenfoyer"),
    (7, "lunch"): ("food&lab", "Zentrum", "CAB", "11:30–13:30", "zentrum/food-lab"),
    (9, "lunch"): ("Polyterrasse", "Zentrum", "HG", "11:15–13:30", "zentrum/mensa-polyterrasse"),
    (9, "dinner"): ("Polyterrasse", "Zentrum", "HG", "17:30–19:30", "zentrum/mensa-polyterrasse"),
    (10, "lunch"): ("Polysnack", "Zentrum", "HG", "11:00–13:30", "zentrum/polysnack"),
    (11, "lunch"): ("Tannenbar", "Zentrum", "CHN", "11:30–13:30", "zentrum/tannenbar"),
    (14, "lunch"): ("Alumni quattro Lounge", "Hönggerberg", "HIL", "11:00–16:00", "hoenggerberg/alumni-quattro-lounge"),
    (14, "dinner"): ("Alumni quattro Lounge", "Hönggerberg", "HIL", "16:00–20:00", "hoenggerberg/alumni-quattro-lounge"),
    (16, "lunch"): ("Mendokoro", "Hönggerberg", "HPH", "11:15–14:00", "hoenggerberg/mendokoro"),
    (19, "lunch"): ("food market", "Hönggerberg", "HPH", "11:15–13:45", "hoenggerberg/food-market-pizza-pasta"),
    (20, "lunch"): ("FUSION meal", "Hönggerberg", "HPH", "11:00–14:00", "hoenggerberg/fusion-meal"),
    (22, "lunch"): ("Rice Up!", "Hönggerberg", "HPH", "10:30–14:30", "hoenggerberg/rice-up"),
    (23, "lunch"): ("Octavo", "Oerlikon", None, "11:30–13:30", "oerlikon/octavo"),
}

STOP = set("""mit und an auf dazu oder vom von der die das den dem des im in ein eine einem einer nach art aus zum zur
with and on of the a an in from style served or et au aux la le les de du con al alla all""".split())
SAME = {"poulet": "chicken", "huhn": "chicken", "hahn": "chicken", "hahnchen": "chicken", "pouletbrust": "chicken",
        "reis": "rice", "basmatireis": "rice", "jasminreis": "rice", "kartoffeln": "kartoffel", "potatoes": "kartoffel",
        "nudeln": "pasta", "teigwaren": "pasta", "rind": "beef", "rindfleisch": "beef", "schwein": "pork",
        "schweinefleisch": "pork", "fisch": "fish", "gemuse": "vegetable", "vegetables": "vegetable", "tofu": "tofu"}


def meal_of(name):
    n = (name or "").lower()
    if any(w in n for w in ("mittag", "lunch", "pranzo")):
        return "lunch"
    if any(w in n for w in ("abend", "dinner", "cena")):
        return "dinner"
    return None


def words(name):
    """The words a dish name is compared by (see the module docstring)."""
    s = unicodedata.normalize("NFKD", (name or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    out = []
    for w in re.findall(r"[a-z]+", s):
        if w in STOP or len(w) < 3:
            continue
        w = SAME.get(w, w)
        if len(w) > 4 and w.endswith("en") and w not in SAME.values():
            w = w[:-1]  # plural-ish: "spatzlen"/"spatzle", "tomaten"/"tomate"
        if w not in out:
            out.append(w)
    return out


def dish_key(name, veg=0):
    """veg 1/2 adds "vegi"/"vegan": the meat and the vegetarian dish often share a name (Kara Ninniku Ramen with
    Poulet or with Planted), and must not share a rating."""
    w = words(name)
    tag = {1: "vegi", 2: "vegan"}.get(veg)
    if tag and not ({"vegi", "vegan", "vegetarisch"} & set(w)):
        w.append(tag)
    return " ".join(sorted(w))


def prices(arr):
    """meal-price-array → [student, staff, external], by the group's name, else by its position."""
    out = [None, None, None]
    rest = []
    for p in sorted(arr or [], key=lambda p: p.get("customer-group-position", 99)):
        d = (p.get("customer-group-desc") or "").lower()
        i = 0 if "stud" in d else 1 if any(w in d for w in ("mitarb", "staff", "intern", "angest", "doz")) \
            else 2 if any(w in d for w in ("extern", "gäst", "gast", "guest")) else None
        if i is None or out[i] is not None:
            rest.append(p.get("price"))
        else:
            out[i] = p.get("price")
    for v in rest:  # unnamed groups fill the gaps in order
        if None in out:
            out[out.index(None)] = v
    return [round(v, 2) if isinstance(v, (int, float)) else None for v in out]


def per_weight(meal, counter):
    """"100 g" for a buffet sold by weight (its price is per 100 g, not a plate), else None."""
    unit = f"{meal.get('price-unit-desc') or ''} {meal.get('price-unit-desc-short') or ''}"
    if re.search(r"100\s*g|gramm", unit, re.I) or re.search(r"100\s*g", counter or "", re.I) \
            or re.search(r"buffet", meal.get("name") or "", re.I):
        return "100 g"
    return None


def veg(classes):
    d = " ".join((c.get("desc") or "").lower() for c in classes or [])
    return 2 if "vegan" in d else 1 if "vegetari" in d else 0


def parse_eth(root, monday):
    """One week's answer → [dish]. Days of rotas that don't cover this week, unknown mensas, and "closed" lines are skipped."""
    out = []
    for rota in root.get("weekly-rota-array") or []:
        try:
            if not dt.date.fromisoformat(rota["valid-from"]) <= monday <= dt.date.fromisoformat(rota["valid-to"]):
                continue
        except (KeyError, ValueError):
            continue
        fid = rota.get("facility-id")
        for day in rota.get("day-of-week-array") or []:
            code = day.get("day-of-week-code")
            if not isinstance(code, int) or not 1 <= code <= 7:
                continue
            date = (monday + dt.timedelta(code - 1)).isoformat()
            for oh in day.get("opening-hour-array") or []:
                for mt in oh.get("meal-time-array") or []:
                    meal = meal_of(mt.get("name"))
                    if (fid, meal) not in ETH:
                        continue
                    for line in mt.get("line-array") or []:
                        m = line.get("meal")
                        if not m or not (m.get("name") or "").strip():
                            continue
                        name = re.sub(r"\s+", " ", m["name"]).strip()
                        if re.search(r"geschlossen|closed|kein angebot|ausverkauft|sold out", name, re.I):
                            continue
                        img = m.get("image-url")
                        out.append({
                            "m": f"eth:{fid}:{meal}", "date": date, "meal": meal, "line": (line.get("name") or "").strip(),
                            "name": name, "desc": re.sub(r"\s+", " ", m.get("description") or "").strip(),
                            "p": prices(m.get("meal-price-array")), "veg": veg(m.get("meal-class-array")),
                            "img": f"{img}{'&' if '?' in img else '?'}client-id=ethz-wcms" if img else None,
                            "per": per_weight(m, line.get("name")),
                            "key": dish_key(name, veg(m.get("meal-class-array"))),
                        })
    return out


def mondays(today):
    mon = today - dt.timedelta(today.weekday())
    return [mon, mon + dt.timedelta(7)]


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "eth-room-finder", "Accept": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=30))


def update_history(history, dishes, today):
    """Add today's and earlier dishes of the fetched weeks (not future ones: they may still change), drop old ones."""
    for d in dishes:
        if d["date"] > today.isoformat() or not d["key"]:
            continue
        seen = history.setdefault(d["key"], [])
        entry = [d["date"], d["m"], d["name"]]
        if entry not in seen:
            seen.append(entry)
    cut = (today - dt.timedelta(HISTORY_DAYS)).isoformat()
    for k in list(history):
        history[k] = sorted(e for e in history[k] if e[0] >= cut)
        if not history[k]:
            del history[k]
    return history


def main():
    today = dt.datetime.now(ZH).date()
    weeks, dishes = mondays(today), []
    for mon in weeks:
        try:
            dishes += parse_eth(fetch(API.format(monday=mon)), mon)
        except Exception as e:  # one week or source failing keeps the rest
            print(f"ETH menus for the week of {mon}: {e}", file=sys.stderr)
    if not dishes:
        sys.exit("no menus answered, keeping the previous file")
    mensas = {f"eth:{fid}:{meal}": {"name": n, "campus": c, "building": b, "meal": meal, "hours": h, "link": ETH_PAGE + slug,
                                    "uni": "eth"}
              for (fid, meal), (n, c, b, h, slug) in ETH.items()}
    out = {"v": FORMAT, "generated": dt.datetime.now(ZH).isoformat(), "weeks": [m.isoformat() for m in weeks], "mensas": mensas,
           "dishes": sorted(dishes, key=lambda d: (d["date"], d["m"], d["line"]))}
    tmp = DATA / "menus.json.tmp"
    tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    tmp.replace(DATA / "menus.json")
    hist_file = DATA / "menu_history.json"
    try:
        history = json.loads(hist_file.read_text())
    except (OSError, ValueError):
        history = {}
    if history.get("_v") != HISTORY_VERSION:  # keys made another way: start again (this week's past days come back now)
        history = {}
    history.pop("_v", None)
    tmp = DATA / "menu_history.json.tmp"
    tmp.write_text(json.dumps({"_v": HISTORY_VERSION, **update_history(history, dishes, today)}, ensure_ascii=False, separators=(",", ":")))
    tmp.replace(hist_file)
    print(f"menus: {len(dishes)} dishes, {sum(1 for d in dishes if d['img'])} with a photo")


if __name__ == "__main__":
    main()
