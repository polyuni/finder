"""Closed places: reads the lines of closures.txt, so that forecast.py and trends.py can leave out the days a place was
closed. closures.txt explains the lines. The site reads them by the same rules (parseClosures and closureOn in
site/logic.js): change both.

One difference: the site keeps a place open that an ETH card opens day and night while the rest of ETH is closed. Here
it counts as closed, because such a day says nothing about a normal one.
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path
from typing import NamedTuple

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "site" / "data"
LINE = re.compile(r"(\d{4}-\d\d-\d\d)\s+(?:(\d{4}-\d\d-\d\d)\s+)?(\S+)\s*(.*)", re.ASCII)
TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d", re.ASCII)
GENERAL = {"ETH": "eth", "UZH": "uzh", "ALL": "all"}
# The Zentralbibliothek belongs to neither university and keeps its own holidays: only a line that names it closes it
OWN_HOLIDAYS = {"ZB"}


class Closure(NamedTuple):
    first: dt.date
    last: dt.date
    who: str
    uni: str = ""
    reason: str = ""
    reopen: str = ""
    src: str = ""
    note: str = ""


class Place(NamedTuple):
    id: str
    building: str
    uni: str  # "eth" or "uzh"


def is_hours(text):
    a, _, b = text.partition("-")
    return bool(TIME.fullmatch(a) and TIME.fullmatch(b) and a < b)


FIELDS = {  # does a value make sense?
    "uni": lambda v: v in ("eth", "uzh", "all"),
    "reason": lambda v: v in ("holiday", "renovation", "exam", "other"),
    "reopen": is_hours,
    "src": lambda v: v in ("poster", "web", "manual"),
}


def read_line(line):
    """(Closure, or None if the line can't be used; [what is wrong with it]). A field that makes no sense is left out,
    the closure still counts. A comment or an empty line is (None, [])."""
    text = line.split("#")[0].strip()
    if not text:
        return None, []
    m = LINE.fullmatch(text)
    if not m:
        return None, ["not a closure, it needs: first last who note"]
    try:
        first, last = dt.date.fromisoformat(m[1]), dt.date.fromisoformat(m[2] or m[1])
    except ValueError as e:
        return None, [f"no such day: {e}"]
    if last < first:
        return None, ["the last day is before the first"]
    fields, note, wrong = {}, [], []
    for word in m[4].split():
        key, is_field, value = word.partition("=")
        if not is_field or not re.fullmatch(r"\w+", key, re.ASCII):
            note.append(word)
        elif key not in FIELDS:
            wrong.append(f"there is no field {key}=")
        elif key in fields:
            wrong.append(f"{key}= is there twice")
        else:
            fields[key] = value if FIELDS[key](value) else ""
            wrong += [] if fields[key] else [f"{word} makes no sense"]
    return Closure(first, last, m[3].replace("_", " "), note=" ".join(note), **fields), wrong


def read(text):
    """([Closure], ["line 3: what is wrong"]) of a whole file; lines that can't be used are skipped."""
    out, wrong = [], []
    for n, line in enumerate(text.splitlines(), 1):
        c, problems = read_line(line)
        out += [c] if c else []
        wrong += [f"line {n}: {p}" for p in problems]
    return out, wrong


def closeness(c, place):
    """How closely a closure names a place: 4 the place itself, 3 its building, 2 its university (UZH, ALL or a uni=
    field), 1 just ETH, 0 not at all."""
    if c.who == place.id:
        return 4
    if (c.uni or GENERAL.get(c.who, "all")) not in ("all", place.uni):
        return 0
    if c.who == place.building:
        return 3
    if c.who not in GENERAL or place.building in OWN_HOLIDAYS:
        return 0
    return 1 if c.who == "ETH" and not c.uni else 2


def closure_on(closures, day, place):
    """The closure that counts for a place on a day, or None: the one that names it most closely, then the one that
    ends last."""
    hits = [c for c in closures if c.first <= day <= c.last and closeness(c, place)]
    return max(hits, key=lambda c: (closeness(c, place), c.last), default=None)


def places(data=DATA):
    """{id: Place} of the study places on the site, with the ids of the occupancy history (forecast.py)."""
    def rows(name, key):
        try:
            return json.loads((data / name).read_text())[key]
        except (OSError, ValueError, KeyError) as e:
            print(f"closures: {name} unreadable: {e}", file=sys.stderr)
            return []

    out = {}
    for a in (x["attributes"] for x in rows("spaces.json", "data")):
        out[a["roomGlobalIdentifier"]] = Place(a["roomGlobalIdentifier"], a["building"], "eth")
    eth = {p.building for p in out.values()}
    for s in rows("uzh_spaces.json", "spaces"):  # also has the MathBib, in ETH's main building: an ETH place, as on the site
        out["uzh:" + s["title"]] = Place("uzh:" + s["title"], s["building"], "eth" if s["building"] in eth else "uzh")
    return out


def finder(closures, known):
    """closed(id, day): was that place closed? For an id that is on no list (any more) only the id and its university count."""
    def closed(key, day):
        place = known.get(key) or Place(key, "", "uzh" if key.startswith("uzh:") else "eth")
        return closure_on(closures, day, place) is not None
    return closed


def load(here=HERE, data=DATA):
    """closed(id, day) from closures.txt and the lists of places. Without the file nothing is closed; what is wrong in it
    goes to the log."""
    try:
        closures, wrong = read((here / "closures.txt").read_text())
    except OSError as e:
        closures, wrong = [], [str(e)]
    for w in wrong:
        print(f"closures.txt: {w}", file=sys.stderr)
    return finder(closures, places(data) if closures else {})
