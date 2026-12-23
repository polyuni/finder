"""python3 scripts/test_auto_closures.py: closures that come by themselves (scripts/auto_closures.py): what is taken over, what keeps the
last good lines, that lines by hand win, and that the lists are asked for once a day at most."""
import datetime as dt
import io
import json
import sys
import tempfile
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auto_closures as auto  # noqa: E402
import closures  # noqa: E402
import draft_closures as lists  # noqa: E402
import health  # noqa: E402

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
auto.update, closures.read_files, sys.argv = real

print("auto closures ok")
