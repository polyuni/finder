"""Velo parking and fountains around the campuses: site/data/outdoor.json, for "Outside" on the map (site/js/outdoor/).

    python3 scripts/fetch_outdoor.py           run by fetch_live.sh with every update; it asks the sources once a week
    python3 scripts/fetch_outdoor.py --pc      on a PC: reads them now, says what is in them, and keeps it in scripts/outdoor.json
    python3 scripts/fetch_outdoor.py --show    the same, but changes nothing (the workflow "Read the outdoor data now")

The city's servers never took a connection from GitHub's machines so far, overpass-api.de does on some days only. So for each source the
list that was read last counts: by the update, or on a PC (scripts/outdoor.json).

Sources:
1. City of Zurich, open data, GeoJSON in WGS84:
     https://www.stadt-zuerich.ch/geodaten/download/Zweiradparkierung?format=geojson_link
     https://www.stadt-zuerich.ch/geodaten/download/Brunnen?format=geojson_link
   If a download doesn't answer: the same data as WFS, https://www.ogd.stadt-zuerich.ch/wfs/geoportal/<name>, which can be in
   Swiss coordinates (LV95). Both are turned into latitude and longitude.
2. OpenStreetMap through overpass-api.de: velo parking on university ground, and fountains and water taps, that the city doesn't list.

Which column says what is found by its name and its values (COLUMNS below), so that a renamed one doesn't go unnoticed: without
the type of a parking space nobody could tell velo from motorbike, and the script stops instead of guessing.

Writes {"v", "generated", "tried", "src": {"parking", "osm", "fountains", "osmFountains": the day each was read, or null},
"parking": [{"pos": [lat, lon], "n"?: places, "roof"?, "fee"?: true or false, "moto"?: true (motorbikes too), "osm"?: true}] or null,
"fountains": [{"pos", "water"?: true (the data says drinking water) or false (it says that it isn't), "name"?, "osm"?: true}] or null}.
What isn't known is left out. Only points up to NEAR metres from a building of the site. A source that doesn't answer or looks different
keeps its last list; null means that it was never read. A source that isn't in "src" yet is new: it is asked with the next update.
"retried": the day a list of OpenStreetMap that was never read was last tried once more; the others wait for their week ("tried").
"""
import datetime as dt
import json
import math
import re
import subprocess
import sys
import urllib.parse
from collections import Counter
from pathlib import Path
from zoneinfo import ZoneInfo

ZH = ZoneInfo("Europe/Zurich")
SITE = Path(__file__).resolve().parent.parent / "site"
OUT = SITE / "data" / "outdoor.json"
KEPT = Path(__file__).resolve().parent / "outdoor.json"  # as a PC read it last
AGAIN = dt.timedelta(days=7)  # not asked more often, also after a failure
FORMAT = 1  # outdoor.json's "v": raise when the output changes
DOWNLOAD = "https://www.stadt-zuerich.ch/geodaten/download/{name}?format=geojson_link"
WFS = "https://www.ogd.stadt-zuerich.ch/wfs/geoportal/{name}"
OVERPASS = "https://overpass-api.de/api/interpreter"

NEAR = 400  # metres to the closest building of the site
SAME = 25  # metres: a place in OpenStreetMap this close to one of the city's is the same one
SAME_FOUNTAIN = 10  # metres: OpenStreetMap often has a basin and the tap on it
BESIDE = 25  # metres around university ground in OpenStreetMap: racks stand in front of the building, not in it

# What a column is called (any part of its name)
COLUMNS = {
    "places": r"anz|kapaz|stellpl|capacity",
    "fee": r"geb(ue|ü)hr|kosten",
    "roof": r"dach|gedeckt",
    "water": r"wasser",
    "kind": r"brunnenart|^art|typ",
    "name": r"^name|bezeichnung|standort",
}
VELO, MOTO = re.compile(r"velo|fahrrad|beid|zweir", re.I), re.compile(r"motor|moto\b|beid|zweir", re.I)
YES, NO = re.compile(r"^(ja|j|yes|true|1|gedeckt|überdacht|ueberdacht|geb(ü|ue)hrenpflichtig)$", re.I), re.compile(r"^(nein|n|no|false|0|ungedeckt|offen|keine|kostenlos|gratis)$", re.I)


def buildings():
    """The buildings the site knows, from site/logic.js: the one list of them"""
    text = (SITE / "logic.js").read_text(encoding="utf-8")
    found = [(float(a), float(b)) for a, b in re.findall(r"\b[A-Z][A-Z0-9]{1,3}: \[(4\d\.\d+), (8\.\d+)\]", text)]
    if len(found) < 50:
        raise ValueError(f"only {len(found)} buildings in site/logic.js")
    return found


def metres(a, b):
    k = math.pi / 180
    return math.hypot((a[0] - b[0]) * k, (a[1] - b[1]) * k * math.cos(a[0] * k)) * 6371000


def near(pos, houses):
    return any(metres(pos, h) <= NEAR for h in houses)


def wgs84(east, north):
    """Latitude and longitude of Swiss coordinates (LV95), swisstopo's short formulas"""
    y, x = (east - 2600000) / 1e6, (north - 1200000) / 1e6
    lon = 2.6779094 + 4.728982 * y + .791484 * y * x + .1306 * y * x * x - .0436 * y ** 3
    lat = 16.9023892 + 3.238272 * x - .270978 * y * y - .002528 * x * x - .0447 * y * y * x - .0140 * x ** 3
    return lat * 100 / 36, lon * 100 / 36


def corners(coordinates):
    """All points of a geometry, however deep they are nested"""
    if coordinates and isinstance(coordinates[0], (int, float)):
        return [coordinates[:2]]
    return [p for part in coordinates or [] for p in corners(part)]


def position(feature):
    """[lat, lon] of the middle of a feature, or None if it isn't in Zurich"""
    points = corners((feature.get("geometry") or {}).get("coordinates"))
    if not points or not all(len(p) == 2 for p in points):
        return None
    a, b = (sum(p[i] for p in points) / len(points) for i in (0, 1))
    lat, lon = wgs84(a, b) if a > 1e6 else (b, a)
    return [round(lat, 5), round(lon, 5)] if 47.3 < lat < 47.5 and 8.4 < lon < 8.7 else None


def column(features, what, fits=lambda text: True):
    """The name of a column by COLUMNS, whose values make sense, or None"""
    names = dict.fromkeys(k for f in features for k in f.get("properties") or {})
    for name in names:
        values = [f["properties"][name] for f in features if (f.get("properties") or {}).get(name) not in (None, "")]
        if re.search(COLUMNS.get(what, ""), name, re.I) and values and sum(bool(fits(str(v))) for v in values) >= len(values) * .8:
            return name
    return None


def number(value):
    try:
        n = int(float(value))
    except (TypeError, ValueError):
        return None
    return n if 0 < n < 5000 else None


def yes(value):
    """True, False, or None if the text doesn't say"""
    text = str(value).strip()
    return True if YES.match(text) else False if NO.match(text) else None


def known(entry):
    return {k: v for k, v in entry.items() if v is not None and v != ""}


def features_of(text, what):
    data = json.loads(text)
    features = data.get("features") if isinstance(data, dict) else None
    if not features:
        raise ValueError(f"{what}: no features")
    return [f for f in features if isinstance(f, dict)]


def read_parking(text, houses):
    """The city's Zweiradparkierung, without the spaces that are only for motorbikes"""
    features = features_of(text, "velo parking")
    kind = column(features, "any", lambda v: VELO.search(v) or MOTO.search(v))
    if not kind:
        raise ValueError("velo parking: no column says whether a space is for velos or motorbikes")
    places = column(features, "places", number)
    fee, roof = (column(features, c, lambda v: yes(v) is not None) for c in ("fee", "roof"))
    out = []
    for f in features:
        p, pos = f.get("properties") or {}, position(f)
        text = str(p.get(kind) or "")
        if not pos or not VELO.search(text) or not near(pos, houses):
            continue
        out.append(known({"pos": pos, "n": number(p.get(places)), "roof": yes(p.get(roof)), "fee": yes(p.get(fee)),
                          "moto": True if MOTO.search(text) else None}))
    return unique(out)


def read_fountains(text, houses):
    """The city's Brunnen. "water" only where the data says drinking water, never guessed from the type of supply"""
    features = features_of(text, "fountains")
    water, kind, name = (column(features, c) for c in ("water", "kind", "name"))
    out = []
    for f in features:
        p, pos = f.get("properties") or {}, position(f)
        says = f"{p.get(water) or ''} {p.get(kind) or ''}".lower()
        if not pos or not near(pos, houses) or "privat" in says:
            continue
        drink = "trinkwasser" in says and not re.search(r"kein\w* trinkwasser", says)
        out.append(known({"pos": pos, "water": True if drink else None, "name": str(p.get(name) or "").strip()}))
    return unique(out)


def unique(points):
    """Each place once: the same one listed twice has the same position"""
    return list({tuple(p["pos"]): p for p in reversed(points)}.values())[::-1]


def overpass_box(houses):
    """How every question to Overpass begins: around all buildings"""
    lats, lons = [h[0] for h in houses], [h[1] for h in houses]
    return f"[out:json][timeout:60][bbox:{min(lats) - .004:.4f},{min(lons) - .006:.4f},{max(lats) + .004:.4f},{max(lons) + .006:.4f}];"


def overpass_query(houses):
    """Velo parking on, or right beside, what OpenStreetMap calls a university"""
    return (f'{overpass_box(houses)}wr["amenity"="university"]->.u;.u map_to_area->.a;'
            f'(nwr["amenity"="bicycle_parking"](area.a);nwr["amenity"="bicycle_parking"](around.u:{BESIDE}););out center tags;')


def fountain_query(houses):
    return (f'{overpass_box(houses)}(nwr["amenity"~"^(drinking_water|fountain)$"];'
            f'nwr["man_made"="water_tap"]["drinking_water"="yes"];);out center tags;')


def osm_places(text, houses):
    """[position, tags] of what OpenStreetMap answered, without private places and those too far away"""
    data = json.loads(text)
    if not isinstance(data.get("elements"), list) or "remark" in data:  # "remark": it ran into an error or out of time
        raise ValueError(f"OpenStreetMap: {data.get('remark') or 'no elements'}")
    for e in data["elements"]:
        tags, at = e.get("tags") or {}, e.get("center") or e
        if "lat" not in at or "lon" not in at or tags.get("access") in ("private", "no"):
            continue
        pos = [round(at["lat"], 5), round(at["lon"], 5)]
        if near(pos, houses):
            yield pos, tags


def not_in(city, points):
    """The points of OpenStreetMap that the city's list doesn't have"""
    return [p for p in points if all(metres(p["pos"], c["pos"]) > SAME for c in city)]


def read_osm(text, houses, city):
    """Velo parking that OpenStreetMap has and the city doesn't"""
    return not_in(city, unique([known({"pos": pos, "n": number(tags.get("capacity")), "roof": yes(tags.get("covered", "")),
                                       "fee": yes(tags.get("fee", "")), "osm": True}) for pos, tags in osm_places(text, houses)]))


def drinkable(tags):
    """True or False only where OpenStreetMap says so, else None"""
    if tags.get("drinking_water") == "no":
        return False
    return True if tags.get("amenity") == "drinking_water" or tags.get("drinking_water") == "yes" else None


def read_osm_fountains(text, houses, city):
    """Fountains and taps that OpenStreetMap has and the city doesn't"""
    found = [known({"pos": pos, "water": drinkable(tags), "name": str(tags.get("name") or "").strip(), "osm": True})
             for pos, tags in osm_places(text, houses) if tags.get("man_made") != "water_tap" or drinkable(tags)]
    return not_in(city, each_fountain_once(found))


def each_fountain_once(points):
    """A basin and the tap on it are one fountain, and the one that says whether its water can be drunk stands for both. Not one that
    can be drunk and one that can't: those are two"""
    out = []
    for p in sorted(points, key=lambda p: "water" not in p):
        same = next((q for q in out if metres(p["pos"], q["pos"]) <= SAME_FOUNTAIN and p.get("water") in (None, q.get("water"))), None)
        if same is None:
            out.append(dict(p))
        elif "name" in p:
            same.setdefault("name", p["name"])
    return out


def curl(url, *more):
    """An answer as text. A server that doesn't even take the call is given up after 10 seconds: the data update waits for this"""
    limits = ["--connect-timeout", "10", "--max-time", "60"]
    done = subprocess.run(["curl", "-fsSL", *limits, "-A", "eth-room-finder", *more, url], capture_output=True, check=True)
    return done.stdout.decode("utf-8-sig")


def overpass(query):
    """An answer of OpenStreetMap. It is asked again when the server is busy or refuses, which it often does"""
    return curl(OVERPASS, "--retry", "2", "--retry-connrefused", "--retry-delay", "10", "--data-urlencode", f"data={query}")


def city(name, read, houses):
    """A dataset of the city: the download, else the WFS"""
    try:
        return read(curl(DOWNLOAD.format(name=name)), houses)
    except (ValueError, subprocess.CalledProcessError) as e:
        print(f"outdoor: {name}, download: {reason(e)}; trying the WFS", file=sys.stderr)
    base = WFS.format(name=name) + "?service=WFS&version=1.1.0&request="
    layer = re.search(r"<(?:wfs:)?FeatureType\b.*?<(?:wfs:)?Name>([^<]+)</", curl(base + "GetCapabilities"), re.S)
    if not layer:
        raise ValueError(f"{name}: the WFS lists no layer")
    return read(curl(f"{base}GetFeature&outputFormat=GeoJSON&typename={urllib.parse.quote(layer[1])}"), houses)


def campus(pos):
    """As campusOf in site/logic.js"""
    return ("Hönggerberg" if pos[1] < 8.52 else "Oerlikon") if pos[0] > 47.405 else "Irchel" if pos[0] > 47.39 else "Zentrum"


def describe(text):
    """The columns of a dataset with their most common values, and one entry as it came"""
    features = features_of(text, "dataset")
    print(f"  {len(features)} entries, geometry {json.dumps(features[0].get('geometry'))[:120]}")
    for name in dict.fromkeys(k for f in features for k in f.get("properties") or {}):
        values = Counter(str((f.get("properties") or {}).get(name))[:40] for f in features)
        print(f"  {name}: {len(values)} different, {', '.join(f'{v} ({n})' for v, n in values.most_common(8))}")


def sources_of(houses, told=lambda read: read):
    return {
        "parking": lambda: city("Zweiradparkierung", told(read_parking), houses),
        "fountains": lambda: city("Brunnen", told(read_fountains), houses),
        "osm": lambda parking: read_osm(overpass(overpass_query(houses)), houses, parking),
        "osmFountains": lambda fountains: read_osm_fountains(overpass(fountain_query(houses)), houses, fountains),
    }


def look(keep):
    """Reads the sources now and says what is in them. keep: also into scripts/outdoor.json"""
    def told(read):
        return lambda text, houses: (describe(text), read(text, houses))[1]

    data, problems = update(load(KEPT), sources_of(buildings(), told), dt.date.today().isoformat())
    for key, points in lists_of(data).items():
        n = Counter(campus(p["pos"]) for p in points)
        print(f"{key}, read {data['src'][key] or 'never'}: {', '.join(f'{c} {n[c]}' for c in ('Zentrum', 'Hönggerberg', 'Irchel', 'Oerlikon'))}")
        print(f"  for example {json.dumps(points[:3], ensure_ascii=False)}")
    for p in problems:
        print(f"not read, {p}")
    if keep and len(problems) < len(SOURCES):
        KEPT.write_text(as_text(data).replace('{"pos"', '\n{"pos"') + "\n", encoding="utf-8")
        print(f"\nscripts/{KEPT.name} is written. To put it on the site:\n  git add scripts/{KEPT.name}\n  git commit -m \"Outside: velo parking and fountains, read on a PC\"\n  git push")


def reason(e):
    return (e.stderr or b"").decode(errors="replace").strip() or str(e) if isinstance(e, subprocess.CalledProcessError) else str(e)


SOURCES = ("parking", "osm", "fountains", "osmFountains")  # in this order: OpenStreetMap leaves out what the city has
CITY = {"osm": "parking", "osmFountains": "fountains"}  # OpenStreetMap's list → the city's


def lists_of(data):
    """{source: its list}, with OpenStreetMap's places apart from the city's"""
    lists = {}
    for osm, name in CITY.items():
        points = data.get(name) or []
        lists[name], lists[osm] = [p for p in points if not p.get("osm")], [p for p in points if p.get("osm")]
    return lists


def packed(lists, src, tried):
    """outdoor.json from the lists and the days they were read (src). null for what was never read"""
    read = [d for d in src.values() if d]
    # again without what the city has: OpenStreetMap's list can be from before the city's was read
    both = {name: lists[name] + not_in(lists[name], lists[osm]) if src[name] or src[osm] else None for osm, name in CITY.items()}
    return {"v": FORMAT, "generated": min(read) if read else None, "tried": tried, "src": src, **both}


def newest(old, kept):
    """For each source the list that was read last, by the update or on a PC"""
    lists, src = {}, {}
    for key in SOURCES:
        best = max((old, kept), key=lambda d: (d.get("src") or {}).get(key) or "")
        lists[key], src[key] = lists_of(best)[key], (best.get("src") or {}).get(key)
    return packed(lists, src, old.get("tried"))


def update(old, sources, today, asked=SOURCES):
    """The new outdoor.json from the last one. sources: {"parking", "fountains": () → list, "osm", "osmFountains": (the city's list) → list};
    one that raises keeps its last list. asked: only these"""
    lists, src, problems = lists_of(old), {k: (old.get("src") or {}).get(k) for k in SOURCES}, []
    for key in asked:
        try:
            lists[key] = sources[key](lists[CITY[key]]) if key in CITY else sources[key]()
            src[key] = today
        except (OSError, ValueError, KeyError, TypeError, AttributeError, subprocess.CalledProcessError) as e:
            problems.append(f"{key}: {reason(e)}")
    return packed(lists, src, today), problems


def load(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if data.get("v") == FORMAT else {}
    except (OSError, ValueError, AttributeError):
        return {}


def as_text(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def main(today=None, out=OUT, kept=KEPT, sources=None):
    today = today or dt.datetime.now(ZH).date()
    old, problems = load(out), []
    data = newest(old, load(kept))
    # OpenStreetMap answers GitHub on some days only: a list of it that was never read is tried again every day until it is there
    missing = [key for key in CITY if not data["src"][key]]
    is_new = any(key not in (old.get("src") or {}) for key in SOURCES)  # a source that was never asked doesn't wait for a week
    if is_new or not old.get("tried") or today - dt.date.fromisoformat(old["tried"]) >= AGAIN:
        data, problems = update(data, sources or sources_of(buildings()), today.isoformat())
    elif missing and (old.get("retried") or old["tried"]) < today.isoformat():
        data, problems = update(data, sources or sources_of(buildings()), today.isoformat(), missing)
        data["tried"], data["retried"] = old["tried"], today.isoformat()  # the others keep their week
    elif "retried" in old:
        data["retried"] = old["retried"]
    if problems or data["src"] != old.get("src"):
        print(f"outdoor: {len(data['parking'] or [])} velo parkings, {len(data['fountains'] or [])} fountains")
    if data != old:
        out.parent.mkdir(parents=True, exist_ok=True)
        tmp = out.with_suffix(".json.tmp")
        tmp.write_text(as_text(data), encoding="utf-8")
        tmp.replace(out)
    return problems


if __name__ == "__main__":
    if sys.argv[1:] in (["--show"], ["--pc"]):
        sys.exit(look(keep=sys.argv[1] == "--pc"))
    try:
        failed = main()
    except (OSError, ValueError) as e:
        failed = [str(e)]
    if failed:
        sys.exit("outdoor, the last good list stays: " + "; ".join(failed))
