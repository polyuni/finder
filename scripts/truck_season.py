"""When food trucks are at ETH and at Irchel, for fetch_foodtrucks.py: Craftplaces' plan goes on through the holidays, but the trucks
don't come then.

ETH (Zentrum and Hönggerberg): ETH's page on street food has the first and the last day per campus in its headings
("ETH Zurich, Zentrum: 14 September - 18 December 2026") and under each a table with the vendors, loaded from a JSON file of its own:
    {"tbody": {"rows": [{"cells": [{"content": "<b>Monday</b>"}, {"content": "<a …>Mate`sCoffee</a>"}, {offer}, {location}]}]}}
The coffee trucks and the bakery (Äss-Bar) are in these tables, so the dates count for them too. One that isn't: not confirmed.
If the page can't be read: the dates of the last run, else SPANS below.

Irchel: UZH publishes no dates. Its page on eating says that some trucks are away between Christmas and New Year and in January
(mensa.uzh.ch, "Standorte und Verpflegung", December 2026). So outside the lecture period they are not confirmed.

Zentralbibliothek: neither season counts there, only its own holidays.
"""
import datetime as dt
import html
import re
import sys
import unicodedata
from urllib.parse import urljoin

from closures import Place, closure_on
from fetch_menus import UZH_LECTURES as LECTURES  # the same weeks at ETH

PAGE = "https://ethz.ch/en/campus/getting-to-know/cafes-restaurants-shops/gastronomy/street-food.html"
# The last dates known, read on 23 December 2026
SPANS = {"Zentrum": [["2026-09-14", "2026-12-18"]], "Hönggerberg": [["2026-08-03", "2026-12-18"]]}

FIXED = {"link": PAGE, "src": "fixed", "checked": None, "spans": SPANS, "vendors": []}

CAMPUS = {"polyterrasse": "Zentrum", "eth-zentrum": "Zentrum", "hoenggerberg": "Hönggerberg"}  # ETH's places
MONTHS = {name: n for n, names in enumerate((
    "january januar", "february februar", "march märz", "april", "may mai", "june juni", "july juli", "august", "september",
    "october oktober", "november", "december dezember"), 1) for name in names.split()}
DAY = r"(\d{1,2})\.?\s+([^\W\d]+)"
SPAN = re.compile(DAY + r"(?:\s+(\d{4}))?\s*(?:-|–|—|to|until|bis)\s*(?:zum\s+)?" + DAY + r"\s+(\d{4})")
COFFEE = re.compile(r"kaffee|coffee|caff|espresso|bäcker|bakery", re.I)


def text(s):
    s = re.sub(r'<span class="eth-link__label">.*?</span>', " ", s or "", flags=re.S)  # "external page"
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def norm(s):
    return re.sub(r"[^a-z0-9]+", "", unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower())


def read_span(match):
    """'14 September - 18 December 2026' → ['2026-09-14', '2026-12-18'], or None if it can't be one season"""
    d1, m1, y1, d2, m2, y2 = match.groups()
    try:
        last = dt.date(int(y2), MONTHS[m2.lower()], int(d2))
        first = dt.date(int(y1 or y2), MONTHS[m1.lower()], int(d1))
        if first > last and not y1:  # "2 November - 5 February 2027"
            first = first.replace(year=first.year - 1)
    except (KeyError, ValueError):
        return None
    return [first.isoformat(), last.isoformat()] if 0 <= (last - first).days <= 300 else None


def read_page(page):
    """ETH's page → ({campus: [[first day, last day]]}, [addresses of the tables])"""
    spans = {}
    for heading in re.findall(r"<h[2-4][^>]*>(.*?)</h[2-4]>", page, re.S):
        heading = text(heading)
        campus = next((c for c in SPANS if c in heading), None)
        found = [s for s in map(read_span, SPAN.finditer(heading)) if s]
        if campus and found:
            spans.setdefault(campus, []).extend(found)
    tables = [urljoin(PAGE, html.unescape(u)) for u in re.findall(r'data-json-url="([^"]+)"', page)]
    return spans, [u for u in tables if u.startswith("https://ethz.ch/")]


def read_vendors(table):
    """One table → the names in its second column"""
    rows = (table.get("tbody") or {}).get("rows") or []
    names = [text(r["cells"][1].get("content")) for r in rows if len(r.get("cells") or []) > 1]
    return [n for n in names if n]


def merged(old, new):
    """The season on the page, and earlier ones it no longer names: the page can show the next season before this one is over"""
    keep = [s for s in old if not any(s[0] <= n[1] and n[0] <= s[1] for n in new)]
    return sorted(keep + new)[-4:]


def season(previous, today, get_page, get_table):
    """{"link", "src": "page" | "kept" | "fixed", "checked", "spans": {campus: [[first, last]]}, "vendors": [names]}"""
    old = previous if (previous or {}).get("spans") else FIXED
    kept = {**old, "src": "fixed" if old["src"] == "fixed" else "kept"}
    try:
        spans, tables = read_page(get_page(PAGE))
    except Exception as e:  # the network, or an answer that isn't a page
        print(f"food truck season: {e}, keeping the last dates", file=sys.stderr)
        return kept
    if not spans:
        print("food truck season: no dates on ETH's page, keeping the last ones", file=sys.stderr)
        return kept
    vendors = []
    for url in tables[:6]:
        try:
            vendors += read_vendors(get_table(url))
        except Exception as e:
            print(f"food truck vendors: {e}", file=sys.stderr)
    return {"link": PAGE, "src": "page", "checked": today.isoformat(), "vendors": sorted(set(vendors)) or old["vendors"],
            "spans": {c: merged(old["spans"].get(c, []), spans.get(c, [])) for c in SPANS}}


def listed(name, vendors):
    """Is this truck in ETH's tables? "Miró Coffee" there is the plan's "Miró Coffee Truck" """
    a = norm(name)
    return any(len(b) > 4 and (a.startswith(b) or b.startswith(a)) for b in map(norm, vendors))


def in_lectures(day):
    return any(a <= day <= b for a, b in LECTURES)


def outside(day, truck, campus, now):
    """An ETH truck on a day outside of the season: surely away, or not confirmed?"""
    if COFFEE.search(f"{truck.get('name', '')} {truck.get('what', '')}") and not listed(truck.get("name"), now["vendors"]):
        return {"unsure": "coffee"}
    ended = max((last for _, last in now["spans"].get(campus, [])), default="")
    if any(ended < first <= day <= last for first, last in LECTURES):  # a new semester, and ETH's page still has the old dates
        return {"unsure": "season"}
    return {"off": "season"}


def doubts(visit, truck, place, now, closures=()):
    """What speaks against a visit of the plan: {} nothing, {"off": "holiday" | "season"} it won't be there,
    {"unsure": "coffee" | "season" | "lectures"} not confirmed. place: {"uni", "building"}"""
    day, pid = visit["date"], visit["place"]
    where = Place(pid, "ZB" if pid == "zb" else place.get("building") or "", "uzh" if place["uni"] == "both" else place["uni"])
    if closure_on(closures, dt.date.fromisoformat(day), where):
        return {"off": "holiday"}
    campus = CAMPUS.get(pid)
    if campus:
        spans = now["spans"].get(campus, [])
        return {} if any(a <= day <= b for a, b in spans) else outside(day, truck, campus, now)
    if place["uni"] == "uzh" and not in_lectures(day):
        return {"unsure": "lectures"}
    return {}
