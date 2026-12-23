"""python3 scripts/test_draft_closures.py: what is read out of ETH's and UZH's lists of holidays (scripts/draft_closures.py), and the
public holidays. The texts are cut from the real answers of 22 Dec 2026. What becomes of it: test_auto_closures.py."""
import datetime as dt
import io
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import closures  # noqa: E402
import draft_closures as drafts  # noqa: E402

D = dt.date


def entry(title, words, *days):
    """An entry of ETH's calendar; a pair of days is everything from the one to the other."""
    dates = []
    for d in days:
        first, last = (D.fromisoformat(x) for x in (d if isinstance(d, tuple) else (d, d)))
        dates += [str(first + dt.timedelta(i)) for i in range((last - first).days + 1)]
    return {"id": 1, "content": {"title": "…", "title-en": title, **({"description-en": words} if words else {})},
            "date-time-indication": {"date-with-times-array": [{"date": d, "all-day": True} for d in dates]}}


ETH = {"entry-array": [
    entry("Doctoral awards ceremony", None, "2027-01-22", "2027-04-23"),
    entry("Start of Spring semester", "Classes begin; duration of the semester (classes) calendar weeks 8-22", "2027-02-22"),
    entry("Sechseläuten (Local Spring festival/holday in Zurich): no classes from 12.00 h", "No classes from 12.00 h, buildings closed from 12.00 h!", "2026-04-20", "2027-04-19"),
    entry("Labour day (no classes)", "No classes, buildings closed", "2026-05-01", "2027-05-01", "2028-05-01"),
    entry("Ascension day (no classes)", "Thursday no classes, buildings closed; Friday: classes", "2026-05-14", "2027-05-06"),
    entry("Whitsuntide (Monday no classes)", "no classes, buildings closed", ("2026-05-24", "2026-05-25"), ("2027-05-16", "2027-05-17")),
    entry("Swiss national day", "Buildings closed", "2027-08-01"),
    entry("ETH Day (Dies Academicus)", "Main building HG closed, Sport Center Polyterrasse MM open", "2026-11-21", "2027-11-20"),
    entry("Polyball (annual student prom)", "Buildings HG and MM closed starting Saturday, 17:00 h and Sunday ", "2027-11-27"),
    entry("Christmas break", "Buildings closed throughout starting Thursday, December 24, 12 pm", ("2026-12-24", "2027-01-03")),
    entry(" Week after Easter (no classes)", "No classes up to and including Sunday, 04.04.2027 | Buildings closed over Easter from Good Friday until Easter Monday!", ("2027-03-26", "2027-04-04")),
    entry(" Knabenschiessen (local public holiday in Zurich)", "Buildings open! => FROM 2027: If there is an overlap with the start of the semester: lessons will go ahead as normal! ", "2027-09-13"),
]}
ROW = "<tr>\n\t<td>%s</td>\n\t<td>%s</td>\n\t<td>%s</td>\n\t<td>%s</td>\n\t<td>%s</td>\n</tr>\n"
HEAD = "<thead><tr>" + "".join(f'<th style="width:22%">\n<p>{x}</p>\n</th>' for x in ("Datum", "Feiertag", "Zentrum", "Irchel", "Oerlikon (Nord)")) + "</tr></thead>"
shut = ("geschlossen",) * 3


def page(*rows, head=HEAD):
    return f"<h1>Öffnungszeiten</h1><table class=\"size-wide\">{head}<tbody>{''.join(ROW % r for r in rows)}</tbody></table><p>Footer</p>"


UZH = page(
    ("24.12.2026&nbsp;&ndash; 3.1.2027", "Weihnachten/Neujahr", *shut), ("25.3.2027", "Gr&uuml;ndonnerstag", *("ab 16.30 geschlossen",) * 3),
    ("26.3.2027", "Karfreitag", *shut), ("\n<p>27.3.2027</p>\n", "Ostersamstag", *shut), ("28.3.2027", "Ostern", *shut), ("29.3.2027", "Ostermontag", *shut),
    ("19.4.2027", "Sechsel&auml;uten", "ab 18.00 geschlossen", "ab 19.00 geschlossen", "ab 19.00 geschlossen"), ("1.5.2027", "Tag der Arbeit", *shut),
    ("21.5.2027<br />\n(Freitag)", "Dies academicus", *("normale &Ouml;ffnungszeiten",) * 3), ("6.5.2027", "Auffahrt", *shut),
    ("31.7.2027", "&nbsp;", *("normale &Ouml;ffnungszeiten",) * 3), ("1.8.2027", "Nationalfeiertag", *shut))


def lines(eth=ETH, uzh=UZH, year="2027"):
    """The lines of both lists together, of one year and the Christmas before it"""
    found = drafts.lines_of(drafts.eth(eth)[0] + drafts.uzh(uzh)[0])
    return [x for x in found if x.split()[1] >= f"{int(year) - 1}-12" and x.split()[0] <= f"{year}-12-23"]


# Both lists: whole closed days only, neighbours of one name in one line, every line fine for the site
ALL = ["2026-12-24 2027-01-03 UZH uni=uzh reason=holiday src=auto Christmas", "2026-12-25 2027-01-03 ETH uni=eth reason=holiday src=auto Christmas",
       "2027-03-26 2027-03-29 ETH uni=eth reason=holiday src=auto Easter", "2027-03-26 2027-03-29 UZH uni=uzh reason=holiday src=auto Easter",
       "2027-05-01 2027-05-01 ETH uni=eth reason=holiday src=auto Labour Day", "2027-05-01 2027-05-01 UZH uni=uzh reason=holiday src=auto Labour Day",
       "2027-05-06 2027-05-06 ETH uni=eth reason=holiday src=auto Ascension", "2027-05-06 2027-05-06 UZH uni=uzh reason=holiday src=auto Ascension",
       "2027-05-16 2027-05-17 ETH uni=eth reason=holiday src=auto Whitsun", "2027-08-01 2027-08-01 ETH uni=eth reason=holiday src=auto National Day",
       "2027-08-01 2027-08-01 UZH uni=uzh reason=holiday src=auto National Day", "2027-11-20 2027-11-20 HG reason=other src=auto ETH Day"]
assert lines() == ALL, lines()
found, wrong = closures.read("\n".join(ALL))
assert len(found) == len(ALL) and not wrong, wrong
assert all(len(c.note) <= 24 and c.src == closures.AUTO for c in found)

# Half days get no line, a hint says why; so does the day a closure begins at noon
hints = [(str(h.day), h.who, h.words) for h in drafts.eth(ETH)[1] + drafts.uzh(UZH)[1] if h.day.year > 2026 or h.day.month == 12]
assert [h[:2] for h in hints] == [("2027-04-19", "ETH"), ("2027-11-27", "ETH"), ("2026-12-24", "ETH"), ("2027-03-25", "UZH"), ("2027-04-19", "UZH")], hints
assert hints[3][2] == "Gründonnerstag: ab 16.30 geschlossen" and "Zentrum ab 18.00 geschlossen, Irchel ab 19.00" in hints[4][2], hints

# "Closed except": the listed buildings stay open, with their hours if there are any. Anything else in the words: only a hint
for words, want in [("HG 10:00-16:00", {"HG": "10:00-16:00"}), ("HG and CAB 8.00 to 16.00 h, HCI", {"HG": "08:00-16:00", "CAB": "08:00-16:00", "HCI": "yes"}), ("the library", None),
                    ("HGX", None), ("HG from 10:00", None), ("10:00-16:00", None), ("HG 16:00-10:00", None), ("", None)]:
    assert drafts.exceptions(words) == want, (words, drafts.exceptions(words))
some = {"entry-array": [entry("Christmas break", "Buildings closed except HG 10:00-16:00", ("2027-12-27", "2027-12-28")), entry("Labour day", "Buildings closed except the library", "2027-05-01")]}
rows = page(("26.3.2027", "Karfreitag", "geschlossen (ausser KOL 10.00-16.00 Uhr)", "geschlossen", "geschlossen"), ("1.5.2027", "Tag der Arbeit", "geschlossen ausser Lichthof", "geschlossen", "geschlossen"))
got = drafts.lines_of(drafts.eth(some)[0] + drafts.uzh(rows)[0])
assert got == ["2027-03-26 2027-03-26 KOL reason=holiday open=10:00-16:00 src=auto Easter", "2027-03-26 2027-03-26 UZH uni=uzh reason=holiday src=auto Easter",
               "2027-12-27 2027-12-28 ETH uni=eth reason=holiday src=auto Christmas", "2027-12-27 2027-12-28 HG reason=holiday open=10:00-16:00 src=auto Christmas"], got
day, read = D(2027, 3, 26), closures.read("\n".join(got))[0]
assert closures.closure_on(read, day, closures.Place("uzh:UB Law", "RAI", "uzh")) and not closures.closure_on(read, day, closures.Place("uzh:UB Economics", "KOL", "uzh"))
assert [h.day.month for h in drafts.eth(some)[1] + drafts.uzh(rows)[1]] == [5, 5]

# The public holidays: Easter over the years, and that they close everything, the Zentralbibliothek too
assert [str(drafts.easter(y)) for y in (2024, 2025, 2026, 2027, 2028, 2038)] == ["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2038-04-25"]
assert [f"{d:%m-%d} {n}" for d, n in drafts.public_holidays(2027)] == ["01-01 New Year", "03-26 Easter", "03-29 Easter", "05-01 Labour Day", "05-06 Ascension", "05-17 Whitsun",
                                                                      "08-01 National Day", "12-25 Christmas", "12-26 Christmas"]
got = drafts.lines_of([s for s in drafts.public(D(2027, 6, 1))[0] if s.day.year == 2027 and s.day.month == 12])
assert got == ["2027-12-25 2027-12-26 ALL uni=all reason=holiday src=auto Christmas", "2027-12-25 2027-12-26 ZB reason=holiday src=auto Christmas"], got
for place in (("CABF31", "CAB", "eth"), ("uzh:UB Law", "RAI", "uzh"), ("uzh:Zentralbibliothek", "ZB", "uzh")):
    assert closures.closure_on(closures.read("\n".join(got))[0], D(2027, 12, 26), closures.Place(*place)), place

# The libraries' tables: ETH's JSON of a table, with links and <br> in its cells
def plate(head, *rows):
    row = lambda cells: {"cells": [{"content": c} for c in cells]}  # noqa: E731
    return json.dumps({"thead": {"rows": [row(head)]}, "tbody": {"rows": [row(r) for r in rows]}})


def link(*names):
    return "<br>".join(f'<a href="/en/{n[:3]}.html" class="eth-link">{n}</a>' for n in names)


LIB, MATH = ["Closure", "from", "to", "Closed"], ["Public holiday", "Date"]
library = plate(LIB, ["<b>Easter</b>", "Fri, 26.03.2027", "Mon, 29.03.2027", link("All locations")],
                ["<b>Christmas/New Year</b>", "Thu, 24.12.2026<br>", "Sun, 03.01.2027", link("All locations") + "<br>"],
                ["<b>ETH Library excursion</b>", "Fri, 03.09.2027", "-", link("All locations") + "&nbsp;except:<br>" + link("Reading Room", "Graphische Sammlung") + "<br>"],
                ["<b>Dies Academicus (ETH-Tag)</b>", "Sat, 20.11.2027", "-", "Main building HG:<br>" + link("Reading Room", "Exhibition room extract")],
                ["<b>Renovation of CHN building</b>", "Mon, 05.07.2027", "Tue, 06.07.2027", link("Green Library")], ["<b>Party</b>", "Mon, 05.07.2027", "-", link("Exhibition room extract")],
                ["<b>Hackathon</b>", "Fri, 08.10.2027<br>from 12.00", "Sat, 09.10.2027", link("Reading Room")], ["<b>Sechseläuten</b>", "Mon, 19.04.2027<br>from 12.00", "-", link("All locations")],
                ["<b>Misprint</b>", "Mon, 06.07.2027", "-", link("Green Library")], ["<b>Misprint</b>", "Tue, 06.07.2027", "Mon, 05.07.2027", link("Green Library")],
                ["<b>Fest</b>", "Tue, 06.07.2027", "-", "All locations, only in the morning"], ["<b>Fest</b>", "Wed, 07.07.2027", "-", link("All locations") + "<br>from noon"])
got, said = drafts.eth_library(library)
four = [*drafts.ETH_LIBRARIES.values()]
want = [f"{a} {b} {who} reason=holiday src=auto {name}" for a, b, name in (("2027-03-26", "2027-03-29", "Easter"), ("2026-12-24", "2027-01-03", "Christmas")) for who in four]
want += [f"2027-09-03 2027-09-03 {who} reason=other src=auto Staff excursion" for who in four if who != "HGH30.1"] + ["2027-09-03 2027-09-03 HGH30.1 reason=other open=yes src=auto Staff excursion"]
want += ["2027-11-20 2027-11-20 HGH30.1 reason=other src=auto ETH Day", "2027-07-05 2027-07-06 CHNH43 reason=renovation src=auto Renovation", "2027-10-09 2027-10-09 HGH30.1 reason=other src=auto"]
assert drafts.lines_of(got) == sorted(want), drafts.lines_of(got)
assert [str(h.day)[5:] for h in said] == ["10-08", "04-19", "07-06", "07-06", "07-07"], said  # half days, misprints and words nobody has checked
assert closures.read("\n".join(want))[1] == []

closed = plate(MATH, ["Christmas/New Year", "23 December 2026 \u2013 03 January 2027"], ["Easter", "26 March \u2013 29 March 2027"], ["Labour Day", "01 May 2027"], ["Christmas/New Year", "30 December \u2013 03 January 2028"], ["Construction Works", "5 July 2027"])
reduced = plate(["Date", "Time"], ["22 December 2026", "8.00 a.m. \u2013 4.30 p.m."], ["30 March \u2013 02 April 2027", "9.00 a.m. \u2013 12.30 p.m."])
got, said = drafts.math_library(closed, reduced)
assert drafts.lines_of(got) == ["2026-12-22 2026-12-22 uzh:MathBib open=08:00-16:30 src=auto", "2026-12-23 2027-01-03 uzh:MathBib reason=holiday src=auto Christmas", "2027-03-26 2027-03-29 uzh:MathBib reason=holiday src=auto Easter",
                                "2027-03-30 2027-04-02 uzh:MathBib open=09:00-12:30 src=auto", "2027-05-01 2027-05-01 uzh:MathBib reason=holiday src=auto Labour Day",
                                "2027-07-05 2027-07-05 uzh:MathBib reason=renovation src=auto Construction work", "2027-12-30 2028-01-03 uzh:MathBib reason=holiday src=auto Christmas"], drafts.lines_of(got)
assert [drafts.english_hours(x) for x in ("8.00 a.m. – 12.00 p.m.", "12.15 p.m. - 6.00 p.m.")] == ["08:00-12:00", "12:15-18:00"]

# The Zentralbibliothek's list: whole closed days, other hours of the reading rooms, a range of weeks. Its other places don't count
def occasion(title, *lines):
    body = "".join(f'<div class="row">\n <h4 class="h5">{x}</h4> </div>' for x in lines)
    return f'<div class="accordion-item"> <h3><button type="button"> <span>{title}</span> </button></h3> <div class="accordion-body">{body}</div> </div>'


def zb_page(*occasions):
    return f'<h2>Regulär</h2><p>Lesesäle P0 - P3</p><p>geschlossen</p><div class="specialhourlist"> <div class="accordion">{"".join(occasions)}</div></div>'


rooms, desk = "Lesesäle P0 - P3", "Infotheke"
exams = occasion("Prüfungsmonate 2027", "Mo., 12.04.2027 bis So., 04.07.2027<br /> <br /> Text", rooms, "Montag - Freitag", "08:00 - 22:00", "Samstag - Sonntag", "09:00 - 19:00", desk, "Sonntag", "geschlossen")
got, said = drafts.zentralbibliothek(zb_page(
    exams, occasion("Weihnachten 2026", "Do., 24.12.2026", "komplett geschlossen", "Fr., 25.12.2026", "komplett geschlossen", "Sa., 26.12.2026", desk, "geschlossen", rooms, "09:00 - 19:00", "Freihand-Magazine", "geschlossen"),
    occasion("Pfingsten 2027", "Mo., 17.05.2027", desk, "08:00 - 17:00", rooms, "geschlossen"), occasion("Gründonnerstag 2027", "Do., 25.03.2027 - ZB ab 17 Uhr geschlossen."),
    occasion("Gebäuderevision 2027", "Sa, 25.09.27 bis So, 03.10.27<br />Text", desk, "Montag - Freitag", "08:00 - 17:00", rooms, "Montag - Sonntag", "geschlossen"),
    occasion("Umbau", "Mo, 01.11.27 bis So, 07.11.27", rooms, "Montag - Freitag", "08:00 - 20:00", "Samstag - Sonntag", "geschlossen"),
    occasion("Druckfehler", "Mo., 18.05.2027", "komplett geschlossen"), occasion("Fest", "Do., 03.06.2027", desk, "geschlossen"), occasion("ZB, Bibliothek des Instituts", "Mo., 21.12.2026", "geschlossen")))
ZB = "uzh:Zentralbibliothek"
assert drafts.lines_of(got) == [f"2026-12-24 2026-12-25 {ZB} reason=holiday src=auto Christmas", f"2026-12-26 2026-12-26 {ZB} reason=holiday open=09:00-19:00 src=auto Christmas",
                                f"2027-05-17 2027-05-17 {ZB} reason=holiday src=auto Whitsun", f"2027-09-25 2027-10-03 {ZB} reason=renovation src=auto Building maintenance",
                                f"2027-11-06 2027-11-07 {ZB} reason=other src=auto"], drafts.lines_of(got)
assert [str(h.day) for h in said] == ["2027-03-25", "2027-05-18", "2027-06-03"] and "ab 17 Uhr" in said[0].words, said  # half a day, a misprint, only the desk
# its own list counts before the public holidays, which are for its building
lines = closures.read("\n".join(drafts.lines_of([*got, *drafts.public(D(2026, 12, 23))[0]])))[0]
is_shut = lambda day: bool(closures.closure_on(lines, D.fromisoformat(day), closures.Place(ZB, "ZB", "uzh")))  # noqa: E731
assert [is_shut(d) for d in ("2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2027-05-06")] == [True, True, False, False, True]

# Words nobody has checked: no line, only a hint. A closure without a known name: a line without a note
new = {"entry-array": [entry("Labour day", "Buildings partly closed", "2027-05-01"), entry("Cleaning", "Buildings closed.", "2027-07-05"),
                       entry("Ascension day", "Thursday no classes, buildings closed; Friday: classes", ("2027-05-06", "2027-05-07")),
                       entry("Christmas break", "Buildings closed throughout starting Friday, December 24, 12 pm", ("2028-12-23", "2028-12-31")),
                       entry("Week after Easter", "No classes up to and including Sunday, 04.04.2027 | Buildings closed over Easter from Good Friday until Easter Monday!", ("2027-03-25", "2027-04-04"))]}
tidying = page(("2.8.2027", "Putztag", *shut), ("3.8.2027", "Fest", "geschlossen", "offen", "geschlossen"))
got, said = (a + b for a, b in zip(drafts.eth(new), drafts.uzh(tidying)))
assert drafts.lines_of(got) == ["2027-07-05 2027-07-05 ETH uni=eth reason=holiday src=auto", "2027-08-02 2027-08-02 UZH uni=uzh reason=holiday src=auto"], got
assert len(said) == 5 and "Irchel offen" in said[-1].words, said
part = json.loads(json.dumps({"entry-array": [entry("Labour day", "Buildings closed", "2027-05-01")]}).replace("true", "false"))
assert drafts.eth(part) == ([], [drafts.Hint(D(2027, 5, 1), "ETH", "Labour day: Buildings closed")]), drafts.eth(part)  # not the whole day

# A list that looks different can't be read at all: better nothing than half of it
broken_eth = ["<html>Sorry</html>", json.dumps(ETH).replace("all-day", "whole-day"), "[]", "{}", '{"entry-array": []}', '{"entry-array": {"a": 1}}', '{"entry-array": [{"content": {}}]}',
              json.dumps({"entry-array": [entry("Labour day", "Buildings closed", "2027-05-01")]}).replace("2027-05-01", "1 May 2027")]
good = ("1.5.2027", "Tag der Arbeit", *shut)
broken_uzh = ["", "<p>geschlossen</p>", page(good, head=HEAD.replace("Irchel", "Oerlikon")), page(good, head=""), page(good) + page(good),
              page(good, ("1. Mai 2027", "Fest", *shut)), page(good, ("3.1.2027 - 24.12.2026", "Fest", *shut)), page(good, ("1.5.2027 (Freitag)", "Fest", *shut)),
              page(good, ("1.3.2027 - 30.6.2027", "Fest", *shut)), page(good, ("30.2.2027", "Fest", *shut)), page(good).replace("<td>Tag", '<td colspan="2">Tag'),
              page(good).replace("<td>geschlossen</td>\n\t<td>", "<td>", 1)]
broken_table = ["<html>Sorry</html>", "{}", "[]", plate(["Closure", "from", "to"], ["Easter", "Fri, 26.03.2027", "-"]), plate(LIB, ["Easter", "Fri, 26.03.2027", "-"]), plate(LIB, ["Easter", "March 2027", "-", "All locations"])]
broken_math = broken_table[:3] + [plate(MATH, ["Easter", "Easter week"]), plate(MATH, ["Easter", "30 February 2027"]), plate(MATH, ["Easter", "29 March 2027 – 26 March 2027"])]
broken_zb = ["", "<html>Sorry</html>", zb_page(), zb_page(occasion("Ostern", "Fr., 26.03.2027", "komplett geschlossen")), zb_page(exams).replace("specialhourlist", "hours"), zb_page(exams, occasion("X", "Mo., 45.13.2027", "komplett geschlossen"))]
for key, texts in (("zb", broken_zb), ("eth", broken_eth), ("uzh", broken_uzh), ("ethlib", broken_table), ("mathlib", broken_math)):
    for text in texts:
        try:
            got = drafts.SOURCES[key].read(D(2026, 12, 23), *(text,) * len(drafts.SOURCES[key].urls))
        except (ValueError, KeyError, TypeError, AttributeError):
            continue
        raise AssertionError((key, text[-300:], got))



# The Internet Archive's copy: the day is in the address it leads to
class Answer(io.BytesIO):
    geturl = lambda self: address  # noqa: E731


real, drafts.urllib.request.urlopen = drafts.urllib.request.urlopen, lambda req, timeout: Answer(req.full_url.encode())
address = "https://web.archive.org/web/20260906053140id_/" + drafts.UZH_URL
assert drafts.archived(drafts.UZH_URL) == (D(2026, 9, 6), "https://web.archive.org/web/29991231id_/" + drafts.UZH_URL)
address = "https://web.archive.org/sorry"
try:
    drafts.archived(drafts.UZH_URL)
    raise AssertionError("a copy without a date")
except ValueError:
    pass
drafts.urllib.request.urlopen = real

print("draft closures ok")
