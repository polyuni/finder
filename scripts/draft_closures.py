"""Draft lines for closures.txt from the two lists of holidays that a script can read reliably:

  ETH: its academic calendar, as the JSON behind ethz.ch/staffnet/en/news-and-events/academic-calendar.html
    → "entry-array": [{"content": {"title-en", "description-en": "No classes, buildings closed"},
      "date-time-indication": {"date-with-times-array": [{"date": "2027-05-01", "all-day": true}, one per day]}}]
  UZH: the table "Öffnungszeiten der universitären Gebäude an Feiertagen": Datum, Feiertag, Zentrum, Irchel, Oerlikon (Nord);
    26.3.2027 | Karfreitag | geschlossen | geschlossen | geschlossen

    python3 scripts/draft_closures.py                              shows what is new, changes nothing
    python3 scripts/draft_closures.py --earlier FILE --write FILE  adds the lines to closures.txt and writes the pull request's
                                                                   text; --earlier: the texts of the closed ones, a JSON list

closure-drafts.yml runs it once a day. It never guesses: only whole closed days, in words it knows, become lines. Half days and
words it doesn't know go into the text of the pull request. If a list looks different than above, it is skipped with a warning.
The libraries' own news pages can't be read reliably: the text has their addresses.
"""
import argparse
import datetime as dt
import http.client
import json
import re
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from typing import NamedTuple

import closures

ETH_URL = ("https://idapps.ethz.ch/pcm-pub-services/v2/entries?rs-first=0&rs-size=9999&filters%5B0%5D.series=370,369,368"
           "&filters%5B0%5D.min-till-end=-7&filters%5B0%5D.max-till-start=999&lang=en&client-id=wcms&filters%5B0%5D.cals=2")
UZH_URL = "https://www.uzh.ch/de/explore/info/hours/holidays.html"
DAY = dt.timedelta(1)
LONGEST = 21  # days: a longer holiday must be a misprint

# Short English names, at most 24 characters, by how the title begins. A closure without one gets no note
ETH_NAMES = {"christmas break": "Christmas", "week after easter": "Easter", "labour day": "Labour Day", "ascension day": "Ascension",
             "whitsuntide": "Whitsun", "swiss national day": "National Day", "eth day": "ETH Day"}
UZH_NAMES = {"Weihnachten": "Christmas", "Neujahr": "New Year", "Karfreitag": "Easter", "Oster": "Easter", "Tag der Arbeit": "Labour Day",
             "Auffahrt": "Ascension", "Pfingst": "Whitsun", "Nationalfeiertag": "National Day", "Bundesfeiertag": "National Day"}

HEADER = """Draft lines for `scripts/closures.txt` from [ETH's academic calendar](https://ethz.ch/staffnet/en/news-and-events/academic-calendar.html) and [UZH's hours on holidays](%s). The site shows them once you merge this.

""" % UZH_URL
CHOICE = """
You don't want one of them? Delete it under Files changed (Edit file), then merge the rest. Or close this pull request. No line is suggested twice.
"""
UZH_FIRST = """
**Look at this first**
- UZH's study centres at Irchel stay open with a card on some of these days. A `UZH` line closes them on the site too; if that is wrong, take lines for single buildings instead.
- The Zentralbibliothek has its own holidays. These lines don't close it.
"""
ELSEWHERE = """
**Look there yourself**, a script can't read these pages reliably
- ETH Library: https://library.ethz.ch
- UZH's libraries: https://www.ub.uzh.ch/de/ub-besuchen/oeffnungszeiten_schliessungen.html
- Zentralbibliothek: https://zb.uzh.ch/en/ueber-uns/kontakt
"""


class Shut(NamedTuple):  # a closed day
    who: str
    name: str
    day: dt.date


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
        for run in runs(set(days)):
            who, closed = whole and eth_closed(words, run) or ("ETH", [])
            shut += [Shut(who, name_of(title, ETH_NAMES), d) for d in closed]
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


def uzh(html):
    """([Shut], [Hint]) from UZH's table. Any other shape raises an error."""
    page = Tables()
    page.feed(html)
    found = [t for t in page.tables if t and t[0] == ["Datum", "Feiertag", "Zentrum", "Irchel", "Oerlikon (Nord)"]]
    if len(found) != 1:
        raise ValueError("the table isn't there, or its columns are others")
    shut, hints = [], []
    for row in found[0][1:]:
        if len(row) != 5:
            raise ValueError(f"a row with {len(row)} columns: {' | '.join(row)[:60]}")
        date, title, *cells = row
        days = uzh_days(date)
        if set(cells) == {"geschlossen"}:
            shut += [Shut("UZH", name_of(title, UZH_NAMES), d) for d in days]
        elif set(cells) != {"normale Öffnungszeiten"}:
            words = cells[0] if len(set(cells)) == 1 else f"Zentrum {cells[0]}, Irchel {cells[1]}, Oerlikon {cells[2]}"
            hints.append(Hint(days[0], "UZH", f"{title}: {words}"))
    return shut, hints


def is_known(who, day, known):
    """Is it closed that day already, by a line for it or for more?"""
    wider = {who, "ALL"} | ({"ETH"} if who not in closures.GENERAL else set())
    unis = ("", "all", "uzh" if who == "UZH" else "eth")
    return any(c.first <= day <= c.last and c.who in wider and c.uni in unis for c in known)


def new_lines(shut, known, now, until):
    """The lines for all closed days that no line covers yet, neighbouring days of one name together. Closures that are over or
    begin after `until` are left out."""
    out = []
    for who, name in sorted({(s.who, s.name) for s in shut}):
        days = {s.day for s in shut if (s.who, s.name) == (who, name) and not is_known(who, s.day, known)}
        for run in runs(days):
            if run[-1] >= now and run[0] <= until:
                reason = "holiday" if who in closures.GENERAL and name else "other"
                out.append(f"{run[0]} {run[-1]} {who} reason={reason} src=web {name}".strip())
    return sorted(out)


def quoted(text):
    """Somebody else's words in a pull request: as code, so that nothing in them can do anything there"""
    return "`" + re.sub(r"[`\x00-\x1f]", "'", tidy(text))[:220] + "`"


def text_of(lines, hints, skipped):
    """The text of the pull request, its title first"""
    out = [f"Closures: {len(lines)} new line{'s' * (len(lines) > 1)} from the calendars of ETH and UZH\n\n", HEADER,
           "```\n" + "\n".join(lines) + "\n```\n", CHOICE]
    out += [UZH_FIRST] if any(" UZH " in line for line in lines) else []
    if hints:
        out.append("\n**No line, because they aren't closed all day or the words are new**\n")
        out += [f"- {closures.day_text(h.day)}, {h.who}, {quoted(h.words)}\n" for h in hints]
    out += ["\n**Skipped this time**\n"] + [f"- {quoted(s)}\n" for s in skipped] if skipped else []
    return "".join(out + [ELSEWHERE])


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "eth-room-finder"})
    return urllib.request.urlopen(req, timeout=30).read(5_000_000).decode("utf-8")


def read_sources(get=fetch):
    """([Shut], [Hint], [why a source was skipped])"""
    shut, hints, skipped = [], [], []
    for who, url, read in (("ETH", ETH_URL, lambda text: eth(json.loads(text))), ("UZH", UZH_URL, uzh)):
        try:
            a, b = read(get(url))
            shut, hints = shut + a, hints + b
        except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError) as e:
            skipped.append(f"{who}: {type(e).__name__}: {tidy(e)}")
    return shut, hints, skipped


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--earlier", type=Path)
    p.add_argument("--write", type=Path)
    args = p.parse_args()
    now = closures.today()
    until = dt.date((now + dt.timedelta(183)).year, 12, 31)  # from July on the next year too: its holidays come together, not one by one
    earlier = json.loads(args.earlier.read_text()) if args.earlier else []
    files = closures.read_files()
    special = "\n".join(x for x in files["special_days.txt"].splitlines() if closures.CLOSED_DAY.match(x))
    known = [c for text in (files["closures.txt"], special, *(t or "" for t in earlier)) for c in closures.read(text)[0]]

    shut, hints, skipped = read_sources()
    lines = new_lines(shut, known, now, until)
    hints = sorted({h for h in hints if now <= h.day <= until and not is_known(h.who, h.day, known)})
    for s in skipped:
        print(f"::warning::closures, source skipped: {s}", file=sys.stderr)
    if not lines:
        print("No new lines")
    elif not args.write:
        print(text_of(lines, hints, skipped))
    else:
        closures.add(lines)
        args.write.write_text(text_of(lines, hints, skipped))
        print("\n".join(lines))


if __name__ == "__main__":
    main()
