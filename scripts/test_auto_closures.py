"""python3 scripts/test_auto_closures.py: closures that come by themselves (scripts/auto_closures.py): what is taken over, what keeps the
last good lines, that lines by hand win, that the lists are asked for once a day at most, and what happens when UZH doesn't answer."""
import datetime as dt
import io
import json
import sys
import tempfile
import urllib.error
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auto_closures as auto  # noqa: E402
import closures  # noqa: E402
import draft_closures as lists  # noqa: E402
import health  # noqa: E402

real_file = auto.kept_uzh()
auto.UZH_FILE = Path("no such file")  # scripts/uzh_holidays.txt has tests of its own below


def no_copy(url):
    raise TimeoutError("timed out")


lists.archived = no_copy  # nor does the Internet Archive answer, unless a test says so
D, NOW = dt.date, dt.date(2026, 12, 23)
KNOWN = closures.Names({"HG", "CAB", "ZB", "RAI"}, {"HGH30.1", "HILE2.1", "IFWB35.1", "CHNH43", "uzh:MathBib", "uzh:Zentralbibliothek", "uzh:UB Law"})


def feed(**days):
    """ETH's calendar: Labour_day=["2027-05-01"]"""
    return json.dumps({"entry-array": [{"content": {"title-en": title.replace("_", " "), "description-en": "Buildings closed"},
                                        "date-time-indication": {"date-with-times-array": [{"date": str(d), "all-day": True} for d in ds]}} for title, ds in days.items()]})


def table(*rows):
    head = ("Datum", "Feiertag", "Zentrum", "Irchel", "Oerlikon (Nord)")
    return "<table>" + "".join(f"<tr>{''.join(f'<td>{c}</td>' for c in r)}</tr>" for r in (head, *((*r, *["geschlossen"] * 3) for r in rows))) + "</table>"


def span(first, last):
    a, b = D.fromisoformat(first), D.fromisoformat(last)
    return [a + dt.timedelta(i) for i in range((b - a).days + 1)]


ETH = feed(Christmas_break=span("2026-12-25", "2027-01-03"), Labour_day=["2026-05-01", "2027-05-01"], Ascension_day=["2027-05-06"], Swiss_national_day=["2027-08-01"])
UZH = table(("24.12.2026 – 3.1.2027", "Weihnachten"), ("1.5.2027", "Tag der Arbeit"), ("6.5.2027", "Auffahrt"))


def plate(head, *rows):
    row = lambda cells: {"cells": [{"content": c} for c in cells]}  # noqa: E731
    return json.dumps({"thead": {"rows": [row(head)]}, "tbody": {"rows": [row(r) for r in rows]}})


LIBRARY = plate(["Closure", "from", "to", "Closed"], ["Christmas/New Year", "Thu, 24.12.2026", "Sun, 03.01.2027", "All locations"])
CLOSED, REDUCED = plate(["Public holiday", "Date"], ["Sechseläuten", "19 April 2027"]), plate(["Date", "Time"], ["25 March 2027", "8.00 a.m. – 4.30 p.m."])


ZB = ('<div class="specialhourlist"><div class="accordion-item"><span>Weihnachten 2026</span><h4>Do., 24.12.2026</h4><p>komplett geschlossen</p>'
      '<h4>Sa., 26.12.2026</h4><p>Lesesäle P0 - P3</p><p>09:00 - 19:00</p></div></div>')


def pages(eth=ETH, uzh=UZH, library=LIBRARY, math=CLOSED, hours=REDUCED, zb=ZB):
    def get(url):
        answer = {lists.ETH_URL: eth, lists.UZH_URL: uzh, lists.ETH_LIBRARY_URL: library, lists.MATH_URLS[0]: math, lists.MATH_URLS[1]: hours, lists.ZB_URL: zb}[url]
        if isinstance(answer, Exception):
            raise answer
        return answer
    return get


def after(state, now=NOW, **kw):
    with redirect_stdout(io.StringIO()):
        return auto.update(state, now, KNOWN, pages(**kw))


# A first reading: the lines of every list for the days ahead, nothing that is over, each with its list behind it
first = after({})
E_LINES = ["2026-12-25 2027-01-03 ETH uni=eth reason=holiday src=auto Christmas", "2027-05-01 2027-05-01 ETH uni=eth reason=holiday src=auto Labour Day",
           "2027-05-06 2027-05-06 ETH uni=eth reason=holiday src=auto Ascension", "2027-08-01 2027-08-01 ETH uni=eth reason=holiday src=auto National Day"]
U_LINES = ["2026-12-24 2027-01-03 UZH uni=uzh reason=holiday src=auto Christmas", "2027-05-01 2027-05-01 UZH uni=uzh reason=holiday src=auto Labour Day",
           "2027-05-06 2027-05-06 UZH uni=uzh reason=holiday src=auto Ascension"]
S = first["sources"]
assert S["eth"]["lines"] == E_LINES and S["uzh"]["lines"] == U_LINES, S
assert [s["problem"] for s in S.values()] == [None] * 6 and {s["read"] for s in S.values()} == {"2026-12-23"} and first["tried"] == "2026-12-23"
assert "2027-03-29 2027-03-29 ALL uni=all reason=holiday src=auto Easter" in S["public"]["lines"] and "2027-03-29 2027-03-29 ZB reason=holiday src=auto Easter" in S["public"]["lines"]
text = auto.text_of(first)
assert closures.read(text)[1] == [] and f"{E_LINES[1]}  # ETH's academic calendar\n" in text and all(c.src == "auto" for c in closures.read(text)[0])

# A list that doesn't answer or looks different, or says something odd: its last good lines stay, and it is said why. The other lists
# still count. Odd: nothing ahead, a closure over 21 days, a place nobody knows, many more lines, most of them gone
many = feed(**{f"Day_{i}": [D(2027, 1, 4) + dt.timedelta(2 * i)] for i in range(45)}, Labour_day=["2027-05-01"], Ascension_day=["2027-05-06"], Swiss_national_day=["2027-08-01"],
            Christmas_break=span("2026-12-25", "2027-01-03"))
later = NOW + dt.timedelta(1)
for eth, why, odd in [(TimeoutError("timed out"), "TimeoutError: timed out", False), (OSError("HTTP Error 404: Not Found"), "404", False), ("<html>\n::error::Sorry</html>", "JSONDecodeError", True),
                      (feed(Labour_day=["2026-05-01"]), "it only has days that are over", True), (feed(Labour_day=["2025-05-01", "2026-05-01"]), "over", True),
                      (feed(Christmas_break=span("2026-12-25", "2027-02-03"), Labour_day=["2027-05-01"], Ascension_day=["2027-05-06"], Swiss_national_day=["2027-08-01"]), "ETH would be closed for 41 days from 2026-12-25", True),
                      (many, "49 lines, last time 4", True), (feed(Labour_day=["2027-05-01"]), "12 of 13 closed days are gone", True)]:
    state = after(first, now=later, eth=eth)
    e = state["sources"]["eth"]
    assert e["lines"] == E_LINES and why in e["problem"] and "\n" not in e["problem"] and e["odd"] is odd, (why, e)
    assert e["read"] == "2026-12-23" and e["since"] == "2026-12-24" and state["sources"]["uzh"]["problem"] is None and state["tried"] == "2026-12-24", e
    # still so the next day: since the first time. Then it is right again
    state = after(state, now=NOW + dt.timedelta(2), eth=eth)
    assert state["sources"]["eth"]["since"] == "2026-12-24" and state["sources"]["eth"]["lines"] == E_LINES, state["sources"]["eth"]
    state = after(state, now=NOW + dt.timedelta(3))
    assert state["sources"]["eth"]["problem"] is None and state["sources"]["eth"]["since"] is None and state["sources"]["eth"]["read"] == "2026-12-26"

# odd on the first reading: what can be right counts, too many lines don't
e = after({}, eth=feed(Christmas_break=span("2026-12-25", "2027-02-03"), Labour_day=["2027-05-01"]))["sources"]["eth"]
assert e["lines"] == [E_LINES[1]] and e["odd"] and e["read"] is None, e
assert after({}, eth=many)["sources"]["eth"]["lines"] == []
odd, fine = auto.odd_in([lists.Shut("HGX", "", D(2027, 2, 1)), lists.Shut("uzh:UB Law", "", D(2027, 2, 1)), lists.Shut("uzh:UB Lore", "", D(2027, 2, 1))], [], KNOWN)
assert odd == ["there is no place HGX", "there is no place uzh:UB Lore"] and [s.who for s in fine] == ["uzh:UB Law"], (odd, fine)

# A library's page closes only that library, never a building or a university, whatever it says. Its other hours are lines too
assert S["ethlib"]["lines"] == [f"2026-12-24 2027-01-03 {who} reason=holiday src=auto Christmas" for who in ("CHNH43", "HGH30.1", "HILE2.1", "IFWB35.1")], S["ethlib"]
assert S["mathlib"]["lines"] == ["2027-03-25 2027-03-25 uzh:MathBib open=08:00-16:30 src=auto", "2027-04-19 2027-04-19 uzh:MathBib reason=holiday src=auto Sechseläuten"], S["mathlib"]
assert S["zb"]["lines"] == ["2026-12-24 2026-12-24 uzh:Zentralbibliothek reason=holiday src=auto Christmas", "2026-12-26 2026-12-26 uzh:Zentralbibliothek reason=holiday open=09:00-19:00 src=auto Christmas"], S["zb"]
assert all(s.only for k, s in lists.SOURCES.items() if k.endswith("lib") or k == "zb") and not any(who in closures.GENERAL or who in closures.buildings() for s in lists.SOURCES.values() for who in s.only)
strict = lists.SOURCES["mathlib"]._replace(read=lambda now, *pages: ([lists.Shut(who, "Easter", D(2027, 3, 26)) for who in ("HG", "ETH", "uzh:MathBib")], []))
e = auto.reading(strict, {}, NOW, KNOWN, pages())[0]
assert e["lines"] == ["2027-03-26 2027-03-26 uzh:MathBib reason=holiday src=auto Easter"] and e["problem"] == "it can't close HG; it can't close ETH", e
# in January, before the new list is out, a library's list may have nothing ahead: no problem. A list that lost its closures is one
empty = plate(["Closure", "from", "to", "Closed"], ["Easter", "Fri, 03.04.2026", "-", "All locations"])
assert after(first, now=D(2027, 1, 5), library=empty)["sources"]["ethlib"]["problem"] is None and after(first, now=later, library=empty)["sources"]["ethlib"]["odd"]

# A changed list: a day less, a day more, another end
new = after(first, now=later, eth=feed(Christmas_break=span("2026-12-25", "2027-01-05"), Labour_day=["2027-05-01"], Ascension_day=["2027-05-06"], ETH_Day=["2027-11-20"]))["sources"]["eth"]
assert new["problem"] is None and new["lines"] == [E_LINES[0].replace("01-03", "01-05"), E_LINES[1], E_LINES[2], "2027-11-20 2027-11-20 ETH uni=eth reason=holiday src=auto ETH Day"], new

# Days that are over stay for the averages, for 400 days, also when the list doesn't have them any more
state = after(first, now=D(2026, 12, 28), eth=feed(Christmas_break=span("2026-12-28", "2027-01-03"), Labour_day=["2027-05-01"], Ascension_day=["2027-05-06"], Swiss_national_day=["2027-08-01"]))
assert state["sources"]["eth"]["lines"] == E_LINES, state["sources"]["eth"]
state = after(state, now=D(2027, 6, 1), eth=feed(Swiss_national_day=["2027-08-01"], ETH_Day=["2027-11-20"]), uzh=table(("1.8.2027", "Nationalfeiertag")))
assert state["sources"]["eth"]["lines"][:3] == E_LINES[:3] and state["sources"]["uzh"]["lines"][:2] == U_LINES[:2] and len(state["sources"]["uzh"]["lines"]) == 4, state["sources"]
state = after(state, now=D(2028, 2, 1), eth=feed(Labour_day=["2028-05-01"]), uzh=table(("1.5.2028", "Tag der Arbeit")))
assert state["sources"]["eth"]["lines"][0] == "2026-12-28 2027-01-03 ETH uni=eth reason=holiday src=auto Christmas", state["sources"]["eth"]

# health.py: odd at once, silent only after three days, and once more when nothing runs. It is one kind of problem, however it is worded
clock = lambda day: dt.datetime.combine(day, dt.time(12), tzinfo=health.ZH)  # noqa: E731
assert health.closure_problems(clock(NOW), first) == []
silent = after(first, now=later, eth=TimeoutError("timed out"))
assert health.closure_problems(clock(later), silent) == [] and health.closure_problems(clock(D(2026, 12, 26)), {**silent, "tried": "2026-12-26"}) == []
said = health.closure_problems(clock(D(2026, 12, 27)), {**silent, "tried": "2026-12-27"})
assert said == ["ETH's academic calendar (closures) is not answering since 2026-12-24, the last good lines stay: TimeoutError: timed out"], said
said = health.closure_problems(clock(later), after(first, now=later, uzh="<table></table>"))
assert len(said) == 1 and said[0].startswith("UZH's list of holidays (closures) is odd since 2026-12-24"), said
assert health.closure_problems(clock(D(2026, 12, 30)), first) == ["The daily look for closures is stuck since 2026-12-23"]

# UZH doesn't answer: the site still gets all its days, from scripts/uzh_holidays.txt
SIX = ["2026-12-24 2027-01-03 UZH uni=uzh reason=holiday src=auto Christmas", "2027-03-26 2027-03-29 UZH uni=uzh reason=holiday src=auto Easter",
       "2027-05-01 2027-05-01 UZH uni=uzh reason=holiday src=auto Labour Day", "2027-05-06 2027-05-06 UZH uni=uzh reason=holiday src=auto Ascension",
       "2027-05-16 2027-05-17 UZH uni=uzh reason=holiday src=auto Whitsun", "2027-08-01 2027-08-01 UZH uni=uzh reason=holiday src=auto National Day"]
ROWS = [("24.12.2026 – 3.1.2027", "Weihnachten"), ("26.3.2027", "Karfreitag"), ("27.3.2027", "Ostersamstag"), ("28.3.2027", "Ostersonntag"), ("29.3.2027", "Ostermontag"),
        ("1.5.2027", "Tag der Arbeit"), ("6.5.2027", "Auffahrt"), ("16.5.2027", "Pfingstsonntag"), ("17.5.2027", "Pfingstmontag"), ("1.8.2027", "Nationalfeiertag")]
SILENT = urllib.error.URLError(TimeoutError("timed out"))
assert after({}, uzh=SILENT)["sources"]["uzh"]["lines"] == []  # without the file there was nothing
with tempfile.TemporaryDirectory() as tmp:
    auto.UZH_FILE = Path(tmp) / "uzh_holidays.txt"
    auto.UZH_FILE.write_text("# a comment\n# read 2026-12-23\n" + "\n".join(SIX) + "\n")
    state = after({}, uzh=SILENT)
    u = state["sources"]["uzh"]
    assert u["lines"] == SIX and u["problem"] == "URLError: <urlopen error timed out>" and not u["odd"] and u["read"] == "2026-12-23", u
    assert all(f"{x}  # UZH's list of holidays\n" in auto.text_of(state) for x in SIX) and auto.is_silent(u)
    # the page answers: it counts, also with a day more or less. What it said stays when it is silent again, the older file doesn't come back
    live = after(state, now=later, uzh=table(*ROWS[:-1], ("2.8.2027", "Nationalfeiertag")))
    assert live["sources"]["uzh"]["lines"] == [*SIX[:-1], SIX[-1].replace("08-01", "08-02")] and live["sources"]["uzh"]["read"] == str(later) and not auto.is_silent(live["sources"]["uzh"])
    gone = after(live, now=D(2026, 12, 25), uzh=SILENT)
    assert gone["sources"]["uzh"]["lines"] == live["sources"]["uzh"]["lines"], gone["sources"]["uzh"]
    # a page that says something odd doesn't count, the file does
    assert after({}, uzh=table(ROWS[5]))["sources"]["uzh"]["lines"] == SIX and after({}, uzh="<table></table>")["sources"]["uzh"]["lines"] == SIX
    # the file was read again on a PC, later than the last answer: its days ahead count, those that are over stay
    NEXT = "2027-12-24 2028-01-02 UZH uni=uzh reason=holiday src=auto Christmas"
    auto.UZH_FILE.write_text(f"# read 2027-06-01\n{SIX[-1]}\n{NEXT}\n")
    assert after(live, now=D(2027, 6, 2), uzh=SILENT)["sources"]["uzh"]["lines"] == [*SIX, NEXT]
    # the Internet Archive's copy of the page: only when UZH doesn't answer, and only if it is newer than what is known
    asked_copy = []
    lists.archived = lambda url: asked_copy.append(url) or copy
    auto.UZH_FILE.write_text("# read 2026-12-23\n" + "\n".join(SIX[:-1]) + "\n")
    copy = (D(2026, 12, 23), table(*ROWS))
    assert after({}, uzh=SILENT)["sources"]["uzh"]["lines"] == SIX[:-1] and asked_copy == [lists.UZH_URL]
    copy = (D(2027, 1, 14), table(*ROWS))
    u = after(state, now=D(2027, 1, 20), uzh=SILENT)["sources"]["uzh"]
    assert u["lines"] == SIX and u["read"] == "2027-01-14" and u["problem"] is None, u
    again = after({"sources": {"uzh": u}}, now=D(2027, 1, 21), uzh=SILENT)["sources"]["uzh"]  # the same copy the next day: silent again
    assert again["lines"] == SIX and auto.is_silent(again) and again["since"] == "2027-01-21"
    for useless in ("<table></table>", table(ROWS[5]), table(("1.5.2026", "Tag der Arbeit"))):  # as if there was none
        copy = (D(2027, 1, 14), useless)
        assert after(state, now=D(2027, 1, 20), uzh=SILENT)["sources"]["uzh"]["lines"] == SIX and len(asked_copy) > 2
    asked_copy.clear()
    after({}), after({}, uzh="<table></table>"), after({}, eth=SILENT), auto.ask_uzh_again(state, NOW, KNOWN, pages(uzh=SILENT))
    assert asked_copy == []  # UZH answers, or it isn't the first look of the day
    auto.UZH_FILE.unlink()
    copy = (D(2026, 9, 6), table(*ROWS))
    assert after({}, uzh=SILENT)["sources"]["uzh"]["lines"] == SIX  # without the file: the copy alone
    lists.archived = no_copy

    # asked again: only UZH. Its half days are added to the notes of the others
    again = auto.ask_uzh_again(state, NOW, KNOWN, pages(eth=ValueError("not asked for"), uzh=table(*ROWS).replace("</table>", "<tr><td>25.3.2027</td><td>Gründonnerstag</td>" + "<td>ab 16.30</td>" * 3 + "</tr></table>")))
    assert again["sources"]["uzh"]["lines"] == SIX and again["sources"]["uzh"]["problem"] is None and again["sources"]["eth"] == state["sources"]["eth"]
    assert list(again["sources"]) == list(state["sources"]) and again["notes"] == [*state["notes"], "25 Mar 2027, UZH: Gründonnerstag: ab 16.30"], again["notes"]

    # --uzh on a PC: writes the file and says what changed. A page that can't be read or says nothing new leaves it alone
    def refresh(now, uzh):
        with redirect_stdout(io.StringIO()) as out:
            auto.refresh(now, KNOWN, pages(uzh=uzh))
        return out.getvalue()

    auto.UZH_FILE.write_text("# a comment\n# read 2026-11-02\n" + "\n".join(SIX[:-1]) + "\n")
    said = refresh(NOW, table(*ROWS))
    assert auto.UZH_FILE.read_text() == "# a comment\n# read 2026-12-23\n" + "\n".join(SIX) + "\n" and auto.kept_uzh() == {"read": "2026-12-23", "lines": SIX}
    assert f"  + {SIX[-1]}\n" in said and "  - " not in said and "until 1 Aug 2027" in said and "git push" in said, said
    before = auto.UZH_FILE.read_text()
    assert refresh(later, table(*ROWS)).startswith("Nothing new") and auto.UZH_FILE.read_text() == before
    for bad in (SILENT, "<table></table>", table(ROWS[5])):
        try:
            refresh(later, bad)
        except SystemExit as e:
            assert str(e).startswith("UZH's list can't be used, nothing was changed") and auto.UZH_FILE.read_text() == before
            continue
        raise AssertionError(bad)
    auto.UZH_FILE.unlink()
    refresh(NOW, table(*ROWS))
    assert auto.kept_uzh() == {"read": "2026-12-23", "lines": SIX}

    # health.py: UZH's silence is no problem while its days reach far enough. 60 days before the last one a single reminder, whatever follows
    data = Path(tmp)
    health.problems, real_problems = lambda now, data: list(others), health.problems

    def checked(day, state, hour=12):
        (data / "closures_auto.json").write_text(json.dumps(state))
        with redirect_stdout(io.StringIO()):
            alert = health.main(clock(day).replace(hour=hour), data)
        return alert, json.loads((data / "health.json").read_text())

    others, silent = [], after({}, uzh=SILENT)
    assert health.closure_problems(clock(D(2027, 5, 1)), {**silent, "tried": "2027-05-01"}) == []
    assert checked(D(2027, 6, 1), silent)[0] == 0
    alert, said = checked(D(2027, 6, 2), silent)
    assert alert == 1 and "until 2027-08-01" in said["reminded"] and "python3 scripts/auto_closures.py --uzh" in said["reminded"] and said["ok"] and said["problems"] == []
    assert [checked(D(2027, *day), silent, hour)[0] for day, hour in (((6, 2), 13), ((6, 4), 12), ((8, 1), 12), ((9, 1), 12))] == [0] * 4
    # it was silent for less than three days, or answers: no reminder. Then other days are known, and it begins anew
    (data / "health.json").unlink()
    short = {**silent, "sources": {**silent["sources"], "uzh": {**silent["sources"]["uzh"], "since": "2027-06-30"}}}
    assert checked(D(2027, 7, 1), short)[0] == 0 and checked(D(2027, 7, 1), after({}, uzh=table(*ROWS)))[0] == 0
    assert checked(D(2027, 7, 3), short)[0] == 1
    longer = {**short, "sources": {**short["sources"], "uzh": {**short["sources"]["uzh"], "lines": [*SIX, NEXT]}}}
    assert checked(D(2027, 7, 4), longer)[0] == 0 and [checked(D(2027, 11, day), longer)[0] for day in (3, 4, 5)] == [1, 0, 0]
    # the other alerts are as before: at once, and once more after a day
    others = ["Weather is 40 min old"]
    assert [checked(D(2027, 11, day), longer, hour)[0] for day, hour in ((6, 12), (6, 13), (7, 11), (7, 13))] == [1, 0, 0, 1]
    health.problems = real_problems
auto.UZH_FILE = Path("no such file")

# The real file: every line can be used and is about UZH as a whole
assert real_file["lines"] and closures.read("\n".join(real_file["lines"]))[1] == [] and D.fromisoformat(real_file["read"])
assert all((c.who, c.src) == ("UZH", "auto") for c in closures.read("\n".join(real_file["lines"]))[0])

# The whole script: it reads once a day, writes both files, and says which mensas stay open and why
MENUS = {"mensas": {"eth:9:lunch": {"name": "Polyterrasse", "building": "MM", "uni": "eth", "meal": "lunch", "days": {"2026-12-25": "11:15–13:30"}, "official": ["2026-12-22", "2026-12-23", "2026-12-25"]},
                    "uzh:mensa:lunch": {"name": "Mensa Irchel", "building": "Y21", "uni": "uzh", "meal": "lunch", "days": {}, "official": ["2026-12-24"]}, "eth:7:lunch": {"name": "food&lab", "building": "CAB", "uni": "eth", "meal": "lunch", "days": {}}},
         "dishes": [{"m": "uzh:mensa:lunch", "date": "2026-12-24"}, {"m": "eth:9:lunch", "date": "2026-12-23"}]}
asked, real = [], (auto.update, closures.read_files, sys.argv)
auto.update = lambda state, now, known, get=None: asked.append(now) or real[0](state, now, KNOWN, pages())
hand = {"closures.txt": "2026-12-24 2027-01-03 UZH reason=holiday Christmas\n", "special_days.txt": "2026-12-24 2027-01-03 ETH reason=holiday Christmas\n2027-04-19 pm Afternoon off\n", "exam_hours.txt": ""}
closures.read_files = lambda: hand
sys.argv = ["auto_closures.py"]


def run(data, now):
    with redirect_stdout(io.StringIO()) as out, redirect_stderr(io.StringIO()):
        auto.main(data, lambda: now)
    return [x.removeprefix("closures, open anyway: ") for x in out.getvalue().splitlines() if "open anyway" in x]


with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    (tmp / "menus.json").write_text(json.dumps(MENUS))
    stay = ["Polyterrasse, lunch on 25 Dec 2026: official hours 11:15–13:30, no menu (ETH closed, Christmas)", "Mensa Irchel, lunch on 24 Dec 2026: 1 dish published (UZH closed, Christmas)"]
    assert run(tmp, NOW) == stay and asked == [NOW]
    assert run(tmp, NOW) == [] and asked == [NOW]  # ten minutes later: nothing is asked for, nothing said twice
    kept = json.loads((tmp / "closures_auto.json").read_text())
    assert kept["open_anyway"] == stay and (tmp / "closures_auto.txt").read_text() == text and not list(tmp.glob("*.tmp"))
    assert closures.automatic(tmp) == text
    # a line by hand for its building closes the mensa, one that opens the university is no exception any more
    hand["closures.txt"] = "2026-12-24 2027-01-03 MM Christmas\n2026-12-24 UZH open=yes\n"
    assert run(tmp, NOW) == [] and json.loads((tmp / "closures_auto.json").read_text())["open_anyway"] == []
    run(tmp, later)
    assert asked == [NOW, later]
    (tmp / "closures_auto.json").write_text("{broken")  # begins again, the lines come back
    run(tmp, later)
    assert asked == [NOW, later, later] and (tmp / "closures_auto.txt").read_text().startswith(E_LINES[0])

    # UZH didn't answer: it alone is asked again, once an hour, until it does
    hours, real_again = [], auto.ask_uzh_again
    answers = {15: SILENT, 16: UZH}
    auto.update = lambda state, now, known, get=None: asked.append(now) or real[0](state, now, KNOWN, pages(uzh=SILENT))
    auto.ask_uzh_again = lambda state, now, known: hours.append(hour) or real_again(state, now, KNOWN, pages(uzh=answers[hour]))
    third = NOW + dt.timedelta(2)
    for hour in (14, 14, 15, 15, 16, 16, 17):
        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            auto.main(tmp, lambda: third, lambda: hour)
    kept = json.loads((tmp / "closures_auto.json").read_text())
    assert asked == [NOW, later, later, third] and hours == [15, 16] and kept["sources"]["uzh"]["problem"] is None and kept["open_anyway"] == [], (asked, hours)
    auto.ask_uzh_again = real_again
auto.update, closures.read_files, sys.argv = real

print("auto closures ok")
