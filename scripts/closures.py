"""Closed places: reads the lines of closures.txt and those that auto_closures.py found by itself, so that forecast.py and
trends.py can leave out the days a place was closed. closures.txt explains the lines. The site reads them by the same rules
(parseClosures and closureOn in site/logic.js): change both.

One difference: the site keeps a place open that an ETH card opens day and night while the rest of ETH is closed. Here
it counts as closed, because such a day says nothing about a normal one.

    python3 scripts/closures.py --check

goes through the lines written by hand (closures.txt, special_days.txt, exam_hours.txt), says what is wrong in which line
and then ends with 1. The workflow check.yml runs it, and closure-issue.yml looks at new lines by the same rules.
"""
import datetime as dt
import difflib
import json
import re
import sys
from pathlib import Path
from typing import NamedTuple
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "site" / "data"
LINE = re.compile(r"(\d{4}-\d\d-\d\d)\s+(?:(\d{4}-\d\d-\d\d)\s+)?(\S+)\s*(.*)", re.ASCII)
TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d", re.ASCII)
GENERAL = {"ETH": "eth", "UZH": "uzh", "ALL": "all"}
AUTO = "auto"  # src= of the lines nobody wrote (auto_closures.py): every line written by hand counts before them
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
    open: str = ""  # "yes" or hours: the line says that it is open on those days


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
    "src": lambda v: v in ("poster", "web", "manual", AUTO),
    "open": lambda v: v == "yes" or is_hours(v),
}


def beginning(text, needs):
    """(first day, last day, who, the words after that) of a line. A ValueError says what is wrong with it."""
    m = LINE.fullmatch(text)
    if not m:
        raise ValueError(needs)
    try:
        first, last = dt.date.fromisoformat(m[1]), dt.date.fromisoformat(m[2] or m[1])
    except ValueError as e:
        raise ValueError(f"no such day: {e}") from None
    if last < first:
        raise ValueError("the last day is before the first")
    return first, last, m[3].replace("_", " "), m[4].split()


def read_line(line):
    """(Closure, or None if the line can't be used; [what is wrong with it]). A field that makes no sense is left out,
    the closure still counts. A comment or an empty line is (None, [])."""
    text = line.split("#")[0].strip()
    if not text:
        return None, []
    try:
        first, last, who, words = beginning(text, "not a closure, it needs: first last who note")
    except ValueError as e:
        return None, [str(e)]
    fields, note, wrong = {}, [], []
    for word in words:
        key, is_field, value = word.partition("=")
        if not is_field or not re.fullmatch(r"\w+", key, re.ASCII):
            note.append(word)
        elif key not in FIELDS:
            wrong.append(f"there is no field {key}=")
        elif key in fields:
            wrong.append(f"{key}= is there twice")
        else:
            ok = FIELDS[key](value)
            fields[key] = value if ok else "yes" if key == "open" else ""  # a line that opens never becomes one that closes
            wrong += [] if ok else [f"{word} makes no sense"]
    return Closure(first, last, who, note=" ".join(note), **fields), wrong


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


def line_on(closures, day, place):
    """The line that counts for a place on a day, or None: written by hand before automatic, then the one that names it most
    closely, one that opens before one that closes, and the one that ends last."""
    hits = [c for c in closures if c.first <= day <= c.last and closeness(c, place)]
    return max(hits, key=lambda c: (c.src != AUTO, closeness(c, place), bool(c.open), c.last), default=None)


def closure_on(closures, day, place):
    """The closure that counts for a place on a day, or None if there is none or the line that counts opens it."""
    c = line_on(closures, day, place)
    return None if c is None or c.open else c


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


def automatic(data=DATA):
    """The lines that auto_closures.py found, as text; "" before its first run."""
    try:
        return (data / "closures_auto.txt").read_text()
    except OSError:
        return ""


def load(here=HERE, data=DATA):
    """closed(id, day) from closures.txt, the automatic lines and the lists of places. Without lines nothing is closed; what is
    wrong in them goes to the log."""
    try:
        closures, wrong = read((here / "closures.txt").read_text())
    except OSError as e:
        closures, wrong = [], [str(e)]
    for w in wrong:
        print(f"closures.txt: {w}", file=sys.stderr)
    closures += read(automatic(data))[0]
    return finder(closures, places(data) if closures else {})


# ---- --check: the lines written by hand ----
FILES = ("closures.txt", "special_days.txt", "exam_hours.txt")
CLOSED_DAY = re.compile(r"[0-9-]+ +([0-9-]+ +)?(ETH|UZH|ALL) +(closed|[a-z]+=)")  # these are closures: as in fetch_live.sh
ROOM = re.compile(r"[A-Z]{3,5}\d+(\.\d+)?|uzh:\S.*", re.ASCII)  # what an id looks like: HGH30.1, uzh:UB Law
WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
KEEP = dt.timedelta(days=400)  # as long as trends.py keeps the counts of a day (its DAYS)


class ExamHours(NamedTuple):
    first: dt.date
    last: dt.date
    who: str
    days: str


class Names(NamedTuple):
    buildings: set
    ids: set  # of the study places; empty if site/data isn't there


def is_weekdays(text):
    """mon-fri, sat or mon,wed: as weekdaysIn in site/logic.js"""
    for part in text.lower().split(","):
        ends = part.split("-")
        if len(ends) > 2 or not set(ends) <= set(WEEKDAYS) or WEEKDAYS.index(ends[0]) > WEEKDAYS.index(ends[-1]):
            return False
    return True


def read_exam_line(line):
    """(ExamHours or None, [what is wrong]) of a line of exam_hours.txt. The site reads them with parseExamHours."""
    text = line.split("#")[0].strip()
    if not text:
        return None, []
    needs = "not exam hours, it needs: from to who HH:MM-HH:MM"
    try:
        first, last, who, words = beginning(text, needs)
    except ValueError as e:
        return None, [str(e)]
    if not words:
        return None, [needs]
    wrong = [] if is_hours(words[0]) else [f"{words[0]} is not a time like 08:00-20:00"]
    fields = [w for w in words[1:] if re.match(r"\w+=", w, re.ASCII)]
    days = [w[5:] for w in fields if w.startswith("days=")]
    wrong += [f"there is no field {w.split('=')[0]}= here" for w in fields if not w.startswith("days=")]
    wrong += [f"days={d} makes no sense" for d in days if not is_weekdays(d)] + ["days= is there twice"] * (len(days) > 1)
    return ExamHours(first, last, who, "".join(days[:1]).lower()), wrong


def read_special_line(line):
    """The same for special_days.txt. Most of its lines close nothing, but their days must be right: the forecast stops at a
    wrong one."""
    if CLOSED_DAY.match(line):
        return read_line(line)
    text = line.split("#")[0].strip()
    try:
        word = beginning(text, "it needs: first last note")[2] if text else ""
    except ValueError as e:
        return None, [str(e)]
    return None, [f"{word} is not a day like 2027-04-04"] if re.match(r"\d+-", word) else []


def buildings(logic=HERE.parent / "site" / "logic.js"):
    """The codes in BUILDINGS and UZH_BUILDINGS of site/logic.js."""
    blocks = re.findall(r"^export const (?:UZH_)?BUILDINGS = \{\n(.*?)^\};", logic.read_text(), re.M | re.S)
    return set(re.findall(r"\b([A-Z][A-Z0-9]+): \[", "".join(blocks)))


def names(data=DATA):
    """Whom a line can be for. Without the lists of places, or with only one of them, ids can only be checked for their shape."""
    known = places(data) if all((data / f).exists() for f in ("spaces.json", "uzh_spaces.json")) else {}
    both = {k.startswith("uzh:") for k in known} == {True, False}
    return Names(buildings(), set(known) if both else set())


def who_wrong(who, known, general=True):
    """Why a line can't be for that, or "". general: a whole university is possible too."""
    if who in GENERAL:
        return "" if general else f"{who} is not possible here, only a place or a building"
    if who in known.buildings | known.ids or (not known.ids and ROOM.fullmatch(who)):
        return ""
    near = difflib.get_close_matches(who, sorted(known.buildings | known.ids), 1)
    return f"there is no place or building {who}" + (f", maybe {near[0].replace(' ', '_')}?" if near else "")


def day_text(day):
    return f"{day.day} {day:%b %Y}"


def today():
    return dt.datetime.now(ZoneInfo("Europe/Zurich")).date()


def ended(x, now):
    """What to do with a line whose days are over: the averages leave them out as long as their counts are kept."""
    until = x.last + KEEP
    keep = isinstance(x, Closure) and until >= now
    return f"ended on {day_text(x.last)}, " + (f"leave it until {day_text(until)} for the averages" if keep else "it can go")


def check(texts, known, now):
    """([what is wrong], [what is good to know]) for {"closures.txt": its text, ...}, each with file and line number."""
    wrong, notes, seen = [], [], {}
    read_one = {"special_days.txt": read_special_line, "exam_hours.txt": read_exam_line}
    for name, text in texts.items():
        for n, line in enumerate(text.splitlines(), 1):
            x, problems = read_one.get(name, read_line)(line)
            if x:
                problems.append(f"src={AUTO} is only for lines nobody wrote" if getattr(x, "src", "") == AUTO else "")
                problems.append(who_wrong(x.who, known, isinstance(x, Closure)))
                same = (type(x), *x[:4])  # the days, who, and uni= or days=
                problems.append(f"the same as {seen[same]}" if same in seen else "")
                seen.setdefault(same, f"{name}:{n}")
                notes += [f"{name}:{n}: {ended(x, now)}"] if x.last < now else []
            wrong += [f"{name}:{n}: {p}" for p in problems if p]
    return wrong, notes


def read_files(here=HERE):
    return {f: (here / f).read_text() for f in FILES}


def add(lines, here=HERE):
    """Puts lines at the end of closures.txt."""
    f = here / "closures.txt"
    f.write_text(f.read_text().rstrip("\n") + "\n" + "".join(f"{line}\n" for line in lines))


def main():
    if sys.argv[1:] != ["--check"]:
        sys.exit("usage: python3 scripts/closures.py --check")
    known, texts = names(), read_files()
    wrong, notes = check(texts, known, today())
    if not known.ids:
        notes.append("site/data isn't here: ids of places are only checked for their shape")
    print("".join(f"note: {n}\n" for n in notes) + "".join(f"WRONG: {w}\n" for w in wrong), end="")
    if wrong:
        sys.exit(f"{len(wrong)} thing{'s' * (len(wrong) > 1)} to put right")
    count = sum(bool(line.split("#")[0].strip()) for t in texts.values() for line in t.splitlines())
    print(f"{', '.join(FILES)}: {count} lines, all fine")


if __name__ == "__main__":
    main()
