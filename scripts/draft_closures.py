"""Reads the lists of holidays that a script can read reliably, for auto_closures.py:

  ETH: its academic calendar, as the JSON behind ethz.ch/staffnet/en/news-and-events/academic-calendar.html
    → "entry-array": [{"content": {"title-en", "description-en": "No classes, buildings closed"},
      "date-time-indication": {"date-with-times-array": [{"date": "2027-05-01", "all-day": true}, one per day]}}]
  UZH: the table "Öffnungszeiten der universitären Gebäude an Feiertagen": Datum, Feiertag, Zentrum, Irchel, Oerlikon (Nord);
    26.3.2027 | Karfreitag | geschlossen | geschlossen | geschlossen
  ETH Library: the table "Special opening hours" of library.ethz.ch, as the JSON behind it: Closure, from, to, Closed;
    Christmas/New Year | Thu, 24.12.2026 | Sun, 03.01.2027 | All locations
    ETH Library excursion | Fri, 04.09.2026 | - | All locations except: Reading Room
  Mathematics Library: the tables "Closed" and "Reduced opening hours" of math.ethz.ch/library/opening-hours.html, the same way:
    Christmas/New Year | 23 December 2026 – 03 January 2027      22 December 2026 | 8.00 a.m. – 4.30 p.m.
  Zentralbibliothek: "Abweichende Öffnungszeiten" on zb.uzh.ch/de/ueber-uns/kontakt, a folding list of occasions. Of its places only the
    reading rooms count here ("Lesesäle P0 - P3"):
    Weihnachten 2026 | Do., 24.12.2026 | komplett geschlossen | Sa., 26.12.2026 | Lesesäle P0 - P3 | 09:00 - 19:00 | Infotheke | geschlossen
  The public holidays of the canton of Zurich, worked out from the date of Easter: no page is needed
A library's list says something about its own places only (Source.only).

It never guesses: only whole closed days, in words it knows, count. Half days and words it doesn't know become a Hint, which is only
kept for the owner to read. If a list looks different than above, reading it raises an error. What a page says is only data: words
from it never get into a line, its name comes from the lists below.
"""
import datetime as dt
import html
import json
import re
import time
import urllib.request
from html.parser import HTMLParser
from typing import Callable, NamedTuple

import closures

ETH_URL = ("https://idapps.ethz.ch/pcm-pub-services/v2/entries?rs-first=0&rs-size=9999&filters%5B0%5D.series=370,369,368"
           "&filters%5B0%5D.min-till-end=-7&filters%5B0%5D.max-till-start=999&lang=en&client-id=wcms&filters%5B0%5D.cals=2")
UZH_URL = "https://www.uzh.ch/de/explore/info/hours/holidays.html"
ARCHIVE = "https://web.archive.org/web/29991231id_/"  # and the address of a page: leads to its newest copy, as the page was
DAY = dt.timedelta(1)
LONGEST = 21  # days: a longer holiday must be a misprint
ETH_LIBRARY_URL = ("https://library.ethz.ch/en/about-us-and-locations/locations-and-opening-hours/special-opening-hours"
                   "/_jcr_content/par/table.tableComp.json")
MATH_URLS = tuple(f"https://math.ethz.ch/library/opening-hours/_jcr_content/par/{t}.tableComp.json" for t in ("table", "table_0"))

# Short English names, at most 24 characters, by how the title begins. A closure without one gets no note
ETH_NAMES = {"christmas break": "Christmas", "week after easter": "Easter", "labour day": "Labour Day", "ascension day": "Ascension",
             "whitsuntide": "Whitsun", "swiss national day": "National Day", "eth day": "ETH Day"}
UZH_NAMES = {"Weihnachten": "Christmas", "Neujahr": "New Year", "Karfreitag": "Easter", "Oster": "Easter", "Tag der Arbeit": "Labour Day",
             "Auffahrt": "Ascension", "Pfingst": "Whitsun", "Nationalfeiertag": "National Day", "Bundesfeiertag": "National Day"}

LIBRARY_NAMES = {**ETH_NAMES, "christmas": "Christmas", "easter": "Easter", "whit": "Whitsun", "swiss national": "National Day", "national": "National Day",
                 "sechseläuten": "Sechseläuten", "knabenschiessen": "Knabenschiessen", "renovation": "Renovation", "construction": "Construction work",
                 "maintenance": "Maintenance", "dies academicus": "ETH Day", "eth library excursion": "Staff excursion"}
HOLIDAYS = {*ETH_NAMES.values(), *UZH_NAMES.values(), "Sechseläuten", "Knabenschiessen"} - {"ETH Day"}
WORKS = {"Renovation", "Construction work", "Maintenance", "Building maintenance"}
ZB_URL = "https://www.zb.uzh.ch/de/ueber-uns/kontakt"
ZB_NAMES = {**UZH_NAMES, "Jahreswechsel": "New Year", "Sechseläuten": "Sechseläuten", "Knabenschiessen": "Knabenschiessen", "Sommermonate": "Summer",
            "Gebäuderevision": "Building maintenance"}
ZB_ROOMS, ZB_ID = "Lesesäle P0 - P3", "uzh:Zentralbibliothek"
WEEK = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]
# The study places of the libraries, by the names their pages give them
ETH_LIBRARIES = {"Reading Room": "HGH30.1", "Architecture and Civil Engineering Library": "HILE2.1", "GESS Library": "IFWB35.1", "Green Library": "CHNH43"}
MATH_LIBRARY = "uzh:MathBib"


class Shut(NamedTuple):  # a closed day
    who: str
    name: str
    day: dt.date
    open: str = ""  # an exception from it: "yes" or its hours, "10:00-16:00"


class Hint(NamedTuple):  # a day with something to say about, but no line
    day: dt.date
    who: str
    words: str


def tidy(text):
    return " ".join(str(text or "").split())


def runs(days):
    """[[neighbouring days], ...]"""
    out = []
    for d in sorted(days):
        if out and d - out[-1][-1] == DAY:
            out[-1].append(d)
        else:
            out.append([d])
    return out


def name_of(title, names):
    return next((n for begin, n in names.items() if title.lower().startswith(begin.lower())), "")


HOURS = r"(\d\d?)[.:](\d\d)(?: ?(?:h|Uhr))? ?(?:-|–|to|bis) ?(\d\d?)[.:](\d\d)(?: ?(?:h|Uhr))?"
PART = re.compile(rf"\s*(?:{HOURS}|([A-Z][A-Z0-9]{{1,3}})\b|,|and\b|und\b|&|open\b|offen\b|\(|\))")


def exceptions(text):
    """{building: "10:00-16:00", or "yes" without hours} of "HG and CAB 10:00 to 16:00, HCI", or None if anything else is in it.
    Hours count for the buildings in front of them."""
    out, waiting, at, known = {}, [], 0, closures.buildings()
    while at < len(text.rstrip()):
        m = PART.match(text, at)
        if not m or (m[5] and m[5] not in known):
            return None
        if m[5]:
            waiting.append(m[5])
        elif m[1]:
            hours = f"{int(m[1]):02d}:{m[2]}-{int(m[3]):02d}:{m[4]}"
            if not waiting or not closures.is_hours(hours):
                return None
            out.update(dict.fromkeys(waiting, hours))
            waiting = []
        at = m.end()
    out.update(dict.fromkeys(waiting, "yes"))
    return out or None


def closed_except(words):
    """What stays open, of "Buildings closed except HG 10:00-16:00" or "geschlossen (ausser KOL)"; None for anything else"""
    m = re.fullmatch(r"(?:(?:no classes, )?buildings closed|geschlossen),? \(?(?:except|ausser) (?:for |in )?(.+?)[ .!]*", words, re.I)
    return m and exceptions(m[1])


def eth_closed(words, days):
    """(who, the closed days) for neighbouring days of an entry that ETH describes in these words, or None if they aren't known or
    don't go with the days. Half days are never in it."""
    words = words.lower().rstrip(" .!")
    if words in ("buildings closed", "no classes, buildings closed"):
        return "ETH", days
    if words == "thursday no classes, buildings closed; friday: classes" and [d.weekday() for d in days] == [3]:
        return "ETH", days
    if words == "main building hg closed, sport center polyterrasse mm open":
        return "HG", days
    start = re.fullmatch(r"buildings closed throughout starting (\w+, \w+ \d+)(, 12(:00)? pm)?", words)
    if start and start[1] == f"{days[0]:%A, %B} {days[0].day}".lower():
        return "ETH", days[1:] if start[2] else days
    # the days are those of the week without classes, from Good Friday to the Sunday after Easter
    if (re.fullmatch(r"no classes up to and including .{5,30} \| buildings closed over easter from good friday until easter monday", words)
            and len(days) == 10 and days[0].weekday() == 4):
        return "ETH", days[:4]
    return None


def eth(feed):
    """([Shut], [Hint]) from ETH's calendar. Any other shape raises an error."""
    shut, hints = [], []
    if not feed["entry-array"]:
        raise ValueError("the calendar is empty")
    for e in feed["entry-array"]:
        title, words = (tidy(e["content"].get(k)) for k in ("title-en", "description-en"))
        dates = e["date-time-indication"]["date-with-times-array"]
        days, whole = [dt.date.fromisoformat(d["date"]) for d in dates], all(d["all-day"] is True for d in dates)
        if not re.search(r"\bclos", f"{title} {words}", re.I):
            continue
        name, stay = name_of(title, ETH_NAMES), closed_except(words) or {}
        for run in runs(set(days)):
            who, closed = whole and (("ETH", run) if stay else eth_closed(words, run)) or ("ETH", [])
            shut += [Shut(who, name, d) for d in closed] + [Shut(b, name, d, hours) for b, hours in stay.items() for d in closed]
            if not closed or closed[0] != run[0]:  # not understood, or the first day is only half closed
                hints.append(Hint(run[0], "ETH", f"{title}: {words}"))
    return shut, hints


class Tables(HTMLParser):
    """The tables of a page: [[the texts of a row's cells], ...] each"""
    def __init__(self):
        super().__init__()
        self.tables, self.cell = [], None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.tables.append([])
        elif tag == "tr" and self.tables:
            self.tables[-1].append([])
        elif tag in ("td", "th") and self.tables and self.tables[-1]:
            if {"colspan", "rowspan"} & {k for k, _ in attrs}:
                self.tables[-1][-1].append("")  # one cell for several columns: too many now, so nobody reads it as something else
            self.cell = []
        elif tag == "br" and self.cell is not None:
            self.cell.append(" ")

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.tables[-1][-1].append(tidy("".join(self.cell)))
            self.cell = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)


def uzh_days(text):
    """"24.12.2026 – 3.1.2027", "26.3.2027" or "21.5.2027 (Freitag)" → [days]"""
    m = re.fullmatch(r"(\d+)\.(\d+)\.(\d{4})(?: ?[–-] ?(\d+)\.(\d+)\.(\d{4}))?(?: ?\((\w+)\))?", text)
    if not m:
        raise ValueError(f"not a date: {text[:40]}")
    first = dt.date(int(m[3]), int(m[2]), int(m[1]))
    last = dt.date(int(m[6]), int(m[5]), int(m[4])) if m[4] else first
    week = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]
    if not 0 <= (last - first).days < LONGEST or (m[7] and m[7] != week[first.weekday()]):
        raise ValueError(f"a date that makes no sense: {text[:40]}")
    return [first + i * DAY for i in range((last - first).days + 1)]


def uzh(text):
    """([Shut], [Hint]) from UZH's table. Any other shape raises an error."""
    page = Tables()
    page.feed(text)
    found = [t for t in page.tables if t and t[0] == ["Datum", "Feiertag", "Zentrum", "Irchel", "Oerlikon (Nord)"]]
    if len(found) != 1:
        raise ValueError("the table isn't there, or its columns are others")
    shut, hints = [], []
    for row in found[0][1:]:
        if len(row) != 5:
            raise ValueError(f"a row with {len(row)} columns: {' | '.join(row)[:60]}")
        date, title, *cells = row
        days, name, stay = uzh_days(date), name_of(title, UZH_NAMES), [closed_except(c) for c in cells]
        if all(c == "geschlossen" or x for c, x in zip(cells, stay)):
            shut += [Shut("UZH", name, d) for d in days]
            shut += [Shut(b, name, d, hours) for x in stay if x for b, hours in x.items() for d in days]
        elif set(cells) != {"normale Öffnungszeiten"}:
            words = cells[0] if len(set(cells)) == 1 else f"Zentrum {cells[0]}, Irchel {cells[1]}, Oerlikon {cells[2]}"
            hints.append(Hint(days[0], "UZH", f"{title}: {words}"))
    return shut, hints


def table_rows(text, *head):
    """The rows of one of ETH's tables (tableComp.json), as plain texts; a <br> is a line break. Other columns raise an error."""
    table = json.loads(text)

    def rows(part):
        return [["\n".join(filter(None, (tidy(html.unescape(re.sub(r"<[^>]*>", " ", x))) for x in re.split(r"<br */?>", c["content"])))) for c in r["cells"]]
                for r in table[part]["rows"]]

    if rows("thead") != [list(head)] or any(len(r) != len(head) for r in rows("tbody")):
        raise ValueError("the table has other columns")
    return rows("tbody")


def library_day(text):
    """(day, is it closed all day) of "Thu, 24.12.2026" or "Mon, 20.04.2026 from 12.00"; None if the day of the week is another one"""
    m = re.fullmatch(r"(\w{3})\w*, (\d+)\.(\d+)\.(\d{4})(\sfrom \d+\.\d\d)?", text)
    if not m:
        raise ValueError(f"not a date: {tidy(text)[:40]}")
    day = dt.date(int(m[4]), int(m[3]), int(m[2]))
    return (day, not m[5]) if f"{day:%a}" == m[1] else None


def libraries_in(text):
    """({closed places}, {places that stay open}) of "All locations", "All locations except:" and names, or names. None if it says
    anything else about all of them."""
    first, *more = [x.rstrip(": ") for x in text.split("\n")]
    named = {ETH_LIBRARIES[x] for x in (first, *more) if x in ETH_LIBRARIES}
    if first == "All locations except":
        return {*ETH_LIBRARIES.values()} - named, named
    if first == "All locations":
        return None if more else ({*ETH_LIBRARIES.values()}, set())
    return named, set()


def eth_library(text):
    """([Shut], [Hint]) from the ETH Library's table"""
    shut, hints = [], []
    for title, start, end, where in table_rows(text, "Closure", "from", "to", "Closed"):
        first, last = library_day(start), None if end == "-" else library_day(end)
        places, words = libraries_in(where), f"{title}: {start} to {end}, {where}"
        if not first or (end != "-" and (not last or last[0] < first[0])) or places is None:
            day = re.search(r"(\d+)\.(\d+)\.(\d{4})", start)
            hints.append(Hint(dt.date(int(day[3]), int(day[2]), int(day[1])), "ETH Library", words))
            continue
        days = [first[0] + i * DAY for i in range(((last or first)[0] - first[0]).days + 1)]
        if not first[1]:  # closed from noon on: not the whole first day
            hints += [Hint(first[0], "ETH Library", words)] if places[0] else []
            days = days[1:]
        name = name_of(title, LIBRARY_NAMES)
        shut += [Shut(who, name, d) for who in sorted(places[0]) for d in days] + [Shut(who, name, d, "yes") for who in sorted(places[1]) for d in days]
    return shut, hints


def english_days(text):
    """"23 December 2026 – 03 January 2027", "26 March – 29 March 2027" or "01 May 2027" → [days]"""
    first, _, last = (tidy(x) for x in text.partition("–"))
    end = dt.datetime.strptime(last or first, "%d %B %Y").date()
    if not last:
        return [end]
    if re.search(r"\d{4}$", first):
        begin = dt.datetime.strptime(first, "%d %B %Y").date()
    else:
        begin = dt.datetime.strptime(f"{first} {end.year}", "%d %B %Y").date()
        begin = begin if begin <= end else begin.replace(year=end.year - 1)
    if not 0 <= (end - begin).days < 100:
        raise ValueError(f"a date that makes no sense: {tidy(text)[:40]}")
    return [begin + i * DAY for i in range((end - begin).days + 1)]


def english_hours(text):
    """08:00-16:30 of 8.00 a.m. – 4.30 p.m."""
    m = re.fullmatch(r"(\d+)\.(\d\d) ([ap])\.m\. ?[–-] ?(\d+)\.(\d\d) ([ap])\.m\.", tidy(text))
    hours = m and "-".join(f"{int(h) % 12 + 12 * (half == 'p'):02d}:{minute}" for h, minute, half in (m.groups()[:3], m.groups()[3:]))
    if not hours or not closures.is_hours(hours):
        raise ValueError(f"not a time: {tidy(text)[:40]}")
    return hours


def math_library(closed, reduced):
    """([Shut], []) from the Mathematics Library's two tables: closed days, and days with other hours"""
    shut = [Shut(MATH_LIBRARY, name_of(title, LIBRARY_NAMES), d) for title, date in table_rows(closed, "Public holiday", "Date") for d in english_days(date)]
    return shut + [Shut(MATH_LIBRARY, "", d, english_hours(time)) for date, time in table_rows(reduced, "Date", "Time") for d in english_days(date)], []


def zb_items(text):
    """[[title, line, …]] of the occasions in the ZB's list of special hours, as plain texts"""
    _, found, part = text.partition('<div class="specialhourlist">')
    out = []
    for item in re.split(r'<div class="accordion-item">', part)[1:]:
        plain = re.sub(r"<[^>]*>", " ", re.sub(r"<br */?>|</(?:span|p|h\d|div)>", "\n", item))
        lines = [tidy(html.unescape(x)) for x in plain.split("\n")]
        out.append([x for x in lines if x])
    if not found or not any(ZB_ROOMS in item for item in out):
        raise ValueError("the list of special hours isn't there, or without the reading rooms")
    return out


def zb_day(text):
    """"Do., 24.12.2026" or "Mo, 23.11.26" → its day. None for anything else, also if the day of the week is another one"""
    m = re.fullmatch(r"(\w\w)\.?, (\d+)\.(\d+)\.(\d{4}|\d\d)", text)
    if not m:
        return None
    day = dt.date(int(m[4]) + 2000 * (len(m[4]) == 2), int(m[3]), int(m[2]))
    return day if WEEK[day.weekday()].startswith(m[1]) else None


def zb_rows(lines):
    """What the reading rooms do, of the lines after a date: [(weekdays, "geschlossen" or "09:00 - 19:00")]"""
    if lines[:1] == ["komplett geschlossen"]:
        return [(range(7), "geschlossen")]
    if ZB_ROOMS not in lines:
        return []
    rest, out = lines[lines.index(ZB_ROOMS) + 1:], []
    while len(rest) > 1 and rest[0].split(" - ")[0] in WEEK:  # over some weeks: a line for each group of weekdays
        first, last = (WEEK.index(x) for x in (rest[0].split(" - ") * 2)[:2])
        out.append((range(first, last + 1), rest[1]))
        rest = rest[2:]
    return out or [(range(7), rest[0] if rest else "")]


def zentralbibliothek(text):
    """([Shut], [Hint]) from the ZB's special hours. The longer hours of the exam months aren't taken over, they last for weeks"""
    shut, hints = [], []
    for title, *lines in zb_items(text):
        if title.startswith("ZB, "):  # another library of the ZB
            continue
        starts = [i for i, line in enumerate(lines) if re.match(r"\w\w\.?, \d+\.\d+\.\d\d", line)]
        for i, end in zip(starts, [*starts[1:], len(lines)]):
            first, _, last = lines[i].partition(" bis ")
            a, b, rows = zb_day(first), zb_day(last or first), zb_rows(lines[i + 1:end])
            if not a or not b or not 0 <= (b - a).days < 200 or not rows:
                date = re.search(r"(\d+)\.(\d+)\.(\d+)", lines[i])
                day = dt.date(int(date[3]) % 100 + 2000, int(date[2]), int(date[1]))
                hints.append(Hint(day, "Zentralbibliothek", " ".join([title, *lines[i:end]])))
                continue
            for day in (a + n * DAY for n in range((b - a).days + 1)):
                hours = next((h for weekdays, h in rows if day.weekday() in weekdays), "").replace(" ", "")
                if hours == "geschlossen":
                    shut.append(Shut(ZB_ID, name_of(title, ZB_NAMES), day))
                elif not last and closures.is_hours(hours):
                    shut.append(Shut(ZB_ID, name_of(title, ZB_NAMES), day, hours))
    return shut, hints


def easter(year):
    """Easter Sunday (Gauss, in the form of Meeus, Jones and Butcher)"""
    a, b, c = year % 19, year // 100, year % 100
    h = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    k = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    m = h + k - 7 * ((a + 11 * h + 22 * k) // 451) + 114
    return dt.date(year, m // 31, m % 31 + 1)


def public_holidays(year):
    """[(day, name)]: the public holidays of the canton of Zurich that aren't always a Sunday (Ruhetags- und Ladenöffnungsgesetz, § 1),
    with the names the lists of ETH and UZH get here"""
    e = easter(year)
    return [(dt.date(year, 1, 1), "New Year"), (e - 2 * DAY, "Easter"), (e + DAY, "Easter"), (dt.date(year, 5, 1), "Labour Day"),
            (e + 39 * DAY, "Ascension"), (e + 50 * DAY, "Whitsun"), (dt.date(year, 8, 1), "National Day"),
            (dt.date(year, 12, 25), "Christmas"), (dt.date(year, 12, 26), "Christmas")]


def public(now):
    """([Shut], []): they close both universities, and the Zentralbibliothek, which no line for a university closes. Its own list counts
    before that: a line for a place names it more closely than one for its building"""
    days = [x for year in (now.year, now.year + 1, now.year + 2) for x in public_holidays(year)]
    return [Shut(who, name, day) for day, name in days for who in ("ALL", "ZB")], []


class Source(NamedTuple):
    name: str  # for the log, the alert and the end of its lines
    urls: tuple  # empty if no page is needed
    read: Callable  # (today, the text of each page) → ([Shut], [Hint])
    only: frozenset = frozenset()  # a library: the only places it can say something about


SOURCES = {
    "eth": Source("ETH's academic calendar", (ETH_URL,), lambda now, text: eth(json.loads(text))),
    "uzh": Source("UZH's list of holidays", (UZH_URL,), lambda now, text: uzh(text)),
    "public": Source("Public holidays in the canton of Zurich", (), public),
    "ethlib": Source("ETH Library, special opening hours", (ETH_LIBRARY_URL,), lambda now, text: eth_library(text), frozenset(ETH_LIBRARIES.values())),
    "mathlib": Source("Mathematics Library, opening hours", MATH_URLS, lambda now, closed, reduced: math_library(closed, reduced), frozenset({MATH_LIBRARY})),
    "zb": Source("Zentralbibliothek, special opening hours", (ZB_URL,), lambda now, text: zentralbibliothek(text), frozenset({ZB_ID})),
}


def lines_of(shut):
    """The lines for closed days, neighbouring days of the same place and name together"""
    out = []
    for who, name, hours in sorted({(s.who, s.name, s.open) for s in shut}):
        uni = f" uni={closures.GENERAL[who]}" if who in closures.GENERAL else ""
        reason = "holiday" if uni or name in HOLIDAYS else "renovation" if name in WORKS else "other"
        for run in runs({s.day for s in shut if (s.who, s.name, s.open) == (who, name, hours)}):
            why = f" reason={reason}" if name or not hours else ""
            fields = f"{uni}{why}{f' open={hours}' if hours else ''} src={closures.AUTO}"
            out.append(f"{run[0]} {run[-1]} {who.replace(' ', '_')}{fields} {name}".strip())
    return sorted(out)


def fetch(url, wait=5):
    """The text of a page. A server that has a problem of its own (5xx, or it hangs up) is asked once more, after some seconds"""
    req = urllib.request.Request(url, headers={"User-Agent": "eth-room-finder"})
    try:
        return urllib.request.urlopen(req, timeout=30).read(5_000_000).decode("utf-8")
    except OSError as e:
        if not wait or getattr(e, "code", 500) < 500:
            raise
    time.sleep(wait)
    return fetch(url, 0)


def archived(url):
    """(the day it was taken, the text) of the newest copy of a page in the Internet Archive"""
    req = urllib.request.Request(ARCHIVE + url, headers={"User-Agent": "eth-room-finder"})
    with urllib.request.urlopen(req, timeout=40) as answer:
        taken = re.search(r"/web/(\d{4})(\d\d)(\d\d)\d{6}id_/", answer.geturl())
        if not taken:
            raise ValueError("no copy with a date")
        return dt.date(*map(int, taken.groups())), answer.read(5_000_000).decode("utf-8")
