"""The food trucks on campus this week, to site/data/foodtrucks.json. Run by fetch_live.sh every 3 hours.

Source: foodtrucks-schweiz.ch's public location pages (the plans ETH and UZH sponsor; the data is Craftplaces'):
  GET https://www.foodtrucks-schweiz.ch/trucks/location/<zuerich-polyterrasse|zuerich-hoenggerberg|zuerich-uni-irchel>
  → <div class="tourData"> the next 7 days, one entry per visit:
      <div class="foodtruckLogo"><img src="logo"></div>
      <div class="foodtruckInfo"><span class="date"><strong>Montag 11:00 bis 14:00 Uhr</strong></span>
        <span class="truck"><strong>Name</strong>, what it serves</span>
        <span class="location">14.12.2026 - Magistrale Eingang zum Y14 , 8057 Zürich</span></div>
    <div class="truckList"> the trucks that come often: <img alt="Logo Name">, <h3>Name</h3>, <p>about the truck</p>,
      <div class="foodtruckImages"><img src="photo">…
  Neither page nor Craftplaces publishes menus or prices: a truck is what it serves, its description and photos.

Writes {"v", "generated", "places": {id: {"name", "uni", "campus", "building", "addr", "link"}}, "trucks": {id: {"name",
"what", "about", "logo", "photos": [url]}}, "visits": [{"t": truck id, "place": place id, "date", "from", "to",
"where"}]}. A visit is put at the campus its address is on (the Polyterrasse page sometimes lists a Hönggerberg one).
A page that doesn't answer keeps its visits from the previous file; a truck keeps its description and photos once seen.
"""
import datetime as dt
import html
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

ZH = ZoneInfo("Europe/Zurich")
DATA = Path(__file__).resolve().parent.parent / "site" / "data"
FORMAT = 1  # foodtrucks.json's "v": raise when the output changes, and fetch_live.sh's check with it
UA = "Mozilla/5.0 (compatible; eth-room-finder; +https://polyuni.github.io/finder/)"
PAGE = "https://www.foodtrucks-schweiz.ch/trucks/location/{slug}"

# place id → page, name, uni, campus, building for distances (site/logic.js), address for the map link
PLACES = {
    "polyterrasse": ("zuerich-polyterrasse", "Polyterrasse", "eth", "Zentrum", "HG", "Leonhardstrasse 34, 8001 Zürich"),
    "hoenggerberg": ("zuerich-hoenggerberg", "Hönggerberg", "eth", "Hönggerberg", "HPH", "Wolfgang-Pauli-Strasse 14, 8049 Zürich"),
    "irchel": ("zuerich-uni-irchel", "Irchel Magistrale", "uzh", "Irchel", "Y14", "Winterthurerstrasse 190, 8057 Zürich"),
}
# postcode of a visit's address → the place it is really at
POSTCODE = {"8049": "hoenggerberg", "8093": "hoenggerberg", "8057": "irchel"}

VISIT = re.compile(r'<div class="foodtruckLogo"[^>]*>\s*(?:<img[^>]*src="([^"]*)"[^>]*>)?\s*</div>\s*'
                   r'<div class="foodtruckInfo">\s*<span class="date">(.*?)</span>\s*<span class="truck">(.*?)</span>\s*'
                   r'<span class="location">(.*?)</span>', re.S)
KNOWN = re.compile(r'<div class="foodtruckLogo"[^>]*>\s*(?:<img[^>]*src="([^"]*)"[^>]*>)?\s*</div>\s*'
                   r'<div class="foodtruckInfo">\s*<h3>(.*?)</h3>\s*(?:<p>(.*?)</p>)?\s*(?:<div class="foodtruckImages">(.*?)</div>\s*</div>)?', re.S)
TIME = re.compile(r"(\d{1,2})[:.](\d{2})\s*bis\s*(\d{1,2})[:.](\d{2})")
WHERE = re.compile(r"^\s*(\d{1,2})\.(\d{1,2})\.(\d{4})\s*-\s*(.*)$", re.S)


def text(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def truck_id(name):
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "truck"


def https(u):
    """Their logos and photos, over https (the http ones are mixed content on our https page)."""
    u = html.unescape(u or "").strip()
    return ("https://" + u[len("http://"):]) if u.startswith("http://") else u or None


def tidy_what(s):
    """'Braten Brot ( Bra-Bro) ,Hot Dog, Burger' → 'Braten Brot (Bra-Bro), Hot Dog, Burger'; no trailing comma"""
    s = re.sub(r"\s*,\s*", ", ", s)
    s = re.sub(r"\(\s+", "(", re.sub(r"\s+\)", ")", s))
    return s.strip(" ,;")


def tidy_where(s):
    """'Magistrale Eingang zum Y14 , 8057 Zürich' → 'Magistrale Eingang zum Y14, 8057 Zürich'"""
    s = re.sub(r"\s+,", ",", s)
    return re.sub(r"\s+", " ", s).strip(" ,")


def parse(page, place):
    """One location page → (visits, {truck id: info})."""
    visits, trucks = [], {}
    m = re.search(r'<div class="tourData">(.*?)(?:<div class="truckList">|$)', page, re.S)
    for logo, when, truck, where in VISIT.findall(m.group(1) if m else ""):
        t, w = TIME.search(text(when)), WHERE.match(text(where))
        name_m = re.search(r"<strong>(.*?)</strong>", truck, re.S)
        if not (t and w and name_m):
            continue
        name = text(name_m.group(1))
        what = tidy_what(text(truck[name_m.end():]))
        d, mo, y, addr = w.groups()
        addr = re.sub(r"-\s+", "-", tidy_where(addr))  # "Stefano- Franscini-Platz"
        pc = re.search(r"\b(\d{4})\s+\S", addr)
        tid = truck_id(name)
        visits.append({"t": tid, "place": POSTCODE.get(pc.group(1) if pc else "", place),
                       "date": f"{int(y):04d}-{int(mo):02d}-{int(d):02d}",
                       "from": f"{int(t.group(1)):02d}:{t.group(2)}", "to": f"{int(t.group(3)):02d}:{t.group(4)}",
                       "where": addr})
        info = trucks.setdefault(tid, {"name": name})
        if what:
            info["what"] = what
        if https(logo):
            info["logo"] = https(logo)
    m = re.search(r'<div class="truckList">(.*)', page, re.S)
    for logo, name, about, imgs in KNOWN.findall(m.group(1) if m else ""):
        name = text(name)
        if not name:
            continue
        info = trucks.setdefault(truck_id(name), {"name": name})
        if text(about):
            info["about"] = text(about)
        if https(logo) and "logo" not in info:
            info["logo"] = https(logo)
        photos = [https(u) for u in re.findall(r'<img[^>]*src="([^"]*)"', imgs or "")]
        if photos:
            info["photos"] = [p for p in photos if p][:6]
    return visits, trucks


def fetch_html(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html"})
    return urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")


def build(pages, previous, today, now):
    """pages: {place id: html or None (didn't answer)} → the file's content."""
    visits, trucks = [], {}
    for tid, info in (previous.get("trucks") or {}).items():  # keep what we know about a truck
        trucks[tid] = dict(info)
    for place, page in pages.items():
        if page is None:
            visits += [v for v in previous.get("visits") or [] if v.get("_src", v.get("place")) == place]
            continue
        vs, ts = parse(page, place)
        visits += [{**v, "_src": place} for v in vs]
        for tid, info in ts.items():
            trucks.setdefault(tid, {}).update(info)
    # the same visit listed on two pages: once
    seen, out = set(), []
    for v in sorted(visits, key=lambda v: (v["date"], v["from"], v["place"], v["t"])):
        k = (v["t"], v["date"], v["from"])
        if k in seen or v["date"] < today.isoformat():
            continue
        seen.add(k)
        out.append(v)
    used = {v["t"] for v in out}
    keep = (today - dt.timedelta(120)).isoformat()  # trucks not seen for 4 months drop out
    for v in out:
        trucks[v["t"]]["seen"] = max(trucks[v["t"]].get("seen", ""), v["date"])
    trucks = {k: t for k, t in trucks.items() if k in used or t.get("seen", "") >= keep}
    places = {pid: {"name": n, "uni": u, "campus": c, "building": b, "addr": a, "link": PAGE.format(slug=slug)}
              for pid, (slug, n, u, c, b, a) in PLACES.items()}
    return {"v": FORMAT, "generated": now.isoformat(), "places": places, "trucks": trucks, "visits": out}


def main():
    now = dt.datetime.now(ZH)
    pages = {}
    for place, (slug, *_rest) in PLACES.items():
        try:
            pages[place] = fetch_html(PAGE.format(slug=slug))
        except Exception as e:  # one page failing keeps the rest
            print(f"food trucks {place}: {e}", file=sys.stderr)
            pages[place] = None
    if all(p is None for p in pages.values()):
        sys.exit("no food truck page answered, keeping the previous file")
    try:
        previous = json.loads((DATA / "foodtrucks.json").read_text())
    except (OSError, ValueError):
        previous = {}
    out = build(pages, previous, now.date(), now)
    DATA.mkdir(parents=True, exist_ok=True)
    tmp = DATA / "foodtrucks.json.tmp"
    tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    tmp.replace(DATA / "foodtrucks.json")
    print(f"food trucks: {len(out['visits'])} visits of {len(out['trucks'])} trucks")


if __name__ == "__main__":
    main()
