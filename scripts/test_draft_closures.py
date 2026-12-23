"""python3 scripts/test_draft_closures.py: draft lines from ETH's and UZH's lists of holidays (scripts/draft_closures.py). The texts
are cut from the real answers of 22 Dec 2026."""
import datetime as dt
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


def sources(eth=ETH, uzh=UZH):
    return lambda url: json.dumps(eth) if url == drafts.ETH_URL else uzh


def lines(known="", now=D(2026, 12, 23), until=D(2027, 12, 31), **kw):
    return drafts.new_lines(drafts.read_sources(sources(**kw))[0], closures.read(known)[0], now, until)


# Both lists: whole closed days only, neighbours of one name in one line, every line fine for the site
ALL = ["2026-12-24 2027-01-03 UZH reason=holiday src=web Christmas", "2026-12-25 2027-01-03 ETH reason=holiday src=web Christmas",
       "2027-03-26 2027-03-29 ETH reason=holiday src=web Easter", "2027-03-26 2027-03-29 UZH reason=holiday src=web Easter",
       "2027-05-01 2027-05-01 ETH reason=holiday src=web Labour Day", "2027-05-01 2027-05-01 UZH reason=holiday src=web Labour Day",
       "2027-05-06 2027-05-06 ETH reason=holiday src=web Ascension", "2027-05-06 2027-05-06 UZH reason=holiday src=web Ascension",
       "2027-05-16 2027-05-17 ETH reason=holiday src=web Whitsun", "2027-08-01 2027-08-01 ETH reason=holiday src=web National Day",
       "2027-08-01 2027-08-01 UZH reason=holiday src=web National Day", "2027-11-20 2027-11-20 HG reason=other src=web ETH Day"]
assert lines() == ALL, lines()
found, wrong = closures.read("\n".join(ALL))
assert len(found) == len(ALL) and not wrong, wrong
assert all(len(c.note) <= 24 for c in found)

# Half days get no line, the text says why; so does the day a closure begins at noon
hints = [(str(h.day), h.who, h.words) for h in drafts.read_sources(sources())[1] if h.day.year > 2026 or h.day.month == 12]
assert [h[:2] for h in hints] == [("2027-04-19", "ETH"), ("2027-11-27", "ETH"), ("2026-12-24", "ETH"), ("2027-03-25", "UZH"), ("2027-04-19", "UZH")], hints
assert hints[3][2] == "Gründonnerstag: ab 16.30 geschlossen" and "Zentrum ab 18.00 geschlossen, Irchel ab 19.00" in hints[4][2], hints

# What a line covers already is left out, for the same university or for more than it
assert lines(known="\n".join(ALL)) == []
left = lines(known="2026-12-24 2027-01-03 ETH reason=holiday Christmas\n2027-05-01 ALL Labour Day\n2027-03-26 UZH Good Friday\n2027-11-15 2027-11-21 ETH Party")
assert "2027-03-27 2027-03-29 UZH reason=holiday src=web Easter" in left and "2027-03-26 2027-03-29 ETH reason=holiday src=web Easter" in left, left
assert not [x for x in left if "Labour" in x or " HG " in x or "ETH reason=holiday src=web Christmas" in x], left
assert len(lines(known="2027-03-26 2027-03-29 HG Easter\n2027-03-26 2027-03-29 ETH uni=uzh Easter")) == len(ALL)  # not all of ETH
# over, running, and too far ahead
assert lines(now=D(2027, 1, 3))[0] == ALL[0] and lines(now=D(2027, 1, 4))[0] == ALL[2]
assert lines(until=D(2027, 3, 27)) == ALL[:4] and not [x for x in lines() if x.startswith("2028")]

# Words nobody has checked: no line, only a hint. A closure without a known name: a line without a note
new = {"entry-array": [entry("Labour day", "Buildings partly closed", "2027-05-01"), entry("Cleaning", "Buildings closed.", "2027-07-05"),
                       entry("Ascension day", "Thursday no classes, buildings closed; Friday: classes", ("2027-05-06", "2027-05-07")),
                       entry("Christmas break", "Buildings closed throughout starting Friday, December 24, 12 pm", ("2028-12-23", "2028-12-31")),
                       entry("Week after Easter", "No classes up to and including Sunday, 04.04.2027 | Buildings closed over Easter from Good Friday until Easter Monday!", ("2027-03-25", "2027-04-04"))]}
got, said, _ = drafts.read_sources(sources(eth=new, uzh=page(("2.8.2027", "Putztag", *shut), ("3.8.2027", "Fest", "geschlossen", "offen", "geschlossen"))))
assert drafts.new_lines(got, [], D(2026, 12, 23), D(2028, 12, 31)) == ["2027-07-05 2027-07-05 ETH reason=other src=web", "2027-08-02 2027-08-02 UZH reason=other src=web"], got
assert len(said) == 5 and "Irchel offen" in said[-1].words, said
part = json.loads(json.dumps({"entry-array": [entry("Labour day", "Buildings closed", "2027-05-01")]}).replace("true", "false"))
got, said, _ = drafts.read_sources(sources(eth=part, uzh=page()))
assert not got and said == [drafts.Hint(D(2027, 5, 1), "ETH", "Labour day: Buildings closed")], (got, said)  # not the whole day

# A list that looks different is skipped as a whole, the other one still counts
broken_eth = ["<html>Sorry</html>", json.dumps(ETH).replace("all-day", "whole-day"), "[]", "{}", '{"entry-array": []}', '{"entry-array": {"a": 1}}', '{"entry-array": [{"content": {}}]}',
              json.dumps({"entry-array": [entry("Labour day", "Buildings closed", "2027-05-01")]}).replace("2027-05-01", "1 May 2027")]
for text in broken_eth:
    got, _, skipped = drafts.read_sources(lambda url: text if url == drafts.ETH_URL else UZH)
    assert {s.who for s in got} == {"UZH"} and len(skipped) == 1 and skipped[0].startswith("ETH: "), (text, skipped)
good = ("1.5.2027", "Tag der Arbeit", *shut)
broken_uzh = ["", "<p>geschlossen</p>", page(good, head=HEAD.replace("Irchel", "Oerlikon")), page(good, head=""), page(good) + page(good),
              page(good, ("1. Mai 2027", "Fest", *shut)), page(good, ("3.1.2027 - 24.12.2026", "Fest", *shut)), page(good, ("1.5.2027 (Freitag)", "Fest", *shut)),
              page(good, ("1.3.2027 - 30.6.2027", "Fest", *shut)), page(good, ("30.2.2027", "Fest", *shut)), page(good).replace("<td>Tag", '<td colspan="2">Tag'),
              page(good).replace("<td>geschlossen</td>\n\t<td>", "<td>", 1)]
for text in broken_uzh:
    got, _, skipped = drafts.read_sources(sources(uzh=text))
    assert {s.who for s in got} == {"ETH", "HG"} and len(skipped) == 1 and skipped[0].startswith("UZH: "), (text[-300:], skipped)


def offline(url):
    raise TimeoutError("timed out")


assert drafts.read_sources(offline) == ([], [], ["ETH: TimeoutError: timed out", "UZH: TimeoutError: timed out"])

# The text of the pull request: its lines can be read again (a closed one's lines don't come back), foreign words stay words
text = drafts.text_of(ALL, [drafts.Hint(D(2027, 4, 19), "ETH", "a `b`\n@someone [x](y) <img>")], ["UZH: ValueError: `no` table"])
assert text.split("\n")[0] == "Closures: 12 new lines from the calendars of ETH and UZH" and text.split("\n")[1] == "", text
assert "- 19 Apr 2027, ETH, `a 'b' @someone [x](y) <img>`\n" in text and "- `UZH: ValueError: 'no' table`\n" in text and "Irchel" in text, text
again = closures.read(text)[0]
assert again == found, again
assert drafts.new_lines(drafts.read_sources(sources())[0], again, D(2026, 12, 23), D(2027, 12, 31)) == []

print("draft closures ok")
