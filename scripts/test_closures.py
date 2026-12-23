"""python3 scripts/test_closures.py: closed places (scripts/closures.py) and what they do to the forecast and the trends."""
import datetime as dt
import io
import json
import os
import subprocess
import sys
import tempfile
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import closures  # noqa: E402
import forecast  # noqa: E402
import trends  # noqa: E402

D = dt.date
CASES = json.loads((HERE / "closure_cases.json").read_text())

# The lines and the rules, the same cases as in test_logic.mjs
for line, want in CASES["read"]:
    c, wrong = closures.read_line(line)
    got = c and [str(c.first), str(c.last), c.who, c.uni, c.reason, c.reopen, c.note]
    assert got == want, (line, got)
    assert c or wrong or not line.split("#")[0], line  # a line that can't be used says why
lines, wrong = closures.read("\n".join(CASES["lines"]))
assert len(lines) == len(CASES["lines"]) and not wrong, wrong
for name, day, place, line, _ in CASES["closed"]:
    c = closures.closure_on(lines, D.fromisoformat(day), closures.Place(*place))
    assert (c and c.note) == line, (name, c)

for line, want in CASES["open"]:
    assert closures.read_line(line)[0].open == want, line
opening, wrong = closures.read("\n".join(CASES["opening"]))
assert len(opening) == len(CASES["opening"]) and not wrong, wrong
for name, day, place, line, *_ in CASES["opened"]:
    c = closures.closure_on(opening, D.fromisoformat(day), closures.Place(*place))
    assert (c and c.note) == line, (name, c)

# What is wrong is said, with the number of the line, and the rest still counts
text = "# note\n2027-02-01 2027-02-05 HG reson=exam src=radio uni=eth uni=uzh reopen=8-20 Party\nbad\n2027-02-30 HG\n"
lines, wrong = closures.read(text)
assert [(c.who, c.uni, c.src, c.note) for c in lines] == [("HG", "eth", "", "Party")], lines
assert [w.split(":")[0] for w in wrong] == ["line 2"] * 4 + ["line 3", "line 4"], wrong
assert "reson=" in wrong[0] and "src=radio" in wrong[1] and "uni= is there twice" in wrong[2] and "reopen=8-20" in wrong[3], wrong

# --check, the lines written by hand: what is wrong comes with file and line number
KNOWN = closures.Names({"HG", "ZB", "RAI"}, {"HGH30.1", "uzh:UB Law", "uzh:MathBib"})


def checked(known=KNOWN, now=D(2027, 2, 10), **texts):
    return closures.check({f: texts.get(f.partition(".")[0], "") for f in closures.FILES}, known, now)


fine = {"closures": "# note\n2027-03-01 HG Party\n2027-03-01 HG uni=eth Party\n\n2027-03-01 2027-03-02 uzh:UB_Law reason=exam\n2027-03-01 HGH30.1\n2027-03-01 ALL Everyone\n",
        "special_days": "2027-04-19 pm  Afternoon off\n2027-03-26 2027-04-04  Easter break\n2027-05-17 UZH reason=holiday Whit Monday\n2027-11-20 ETH Day\n",
        "exam_hours": "# 2027 not yet\n2027-03-01 2027-03-05 HG 08:00-22:00 days=mon-fri\n2027-03-01 2027-03-05 HG 08:00-20:00 days=sat\n"}
assert checked(**fine) == ([], []), checked(**fine)
for texts, want in [
        ({"closures": "\n2027-02-30 HG"}, "closures.txt:2: no such day"), ({"closures": "2027-03-02 2027-03-01 HG"}, "closures.txt:1: the last day is before the first"),
        ({"closures": "2027-03-01 HG reopen=20:00-08:00"}, "closures.txt:1: reopen=20:00-08:00 makes no sense"), ({"closures": "2027-03-01 HG Reason=exam"}, "there is no field Reason="),
        ({"closures": "2027-03-01 HG open=8-20"}, "open=8-20 makes no sense"), ({"closures": "2027-03-01 HG src=auto"}, "src=auto is only for lines nobody wrote"),
        ({"closures": "2027-03-01 HGH30.2"}, "there is no place or building HGH30.2, maybe HGH30.1?"), ({"closures": "2027-03-01 UB_Law"}, "UB Law, maybe uzh:UB_Law?"),
        ({"closures": "2027-03-01 2027-1-3 HG"}, "there is no place or building 2027-1-3"), ({"closures": "2027-03-01 HG Party\n2027-03-01 2027-03-01 HG Paint"}, "closures.txt:2: the same as closures.txt:1"),
        ({"closures": "2027-05-17 UZH", "special_days": "2027-05-17 UZH closed"}, "special_days.txt:1: the same as closures.txt:1"),
        ({"special_days": "2027-05-17 UZH reson=holiday"}, "special_days.txt:1: there is no field reson="), ({"special_days": "2027-13-26 2027-04-04 Easter"}, "special_days.txt:1: no such day"),
        ({"special_days": "2027-03-26 2027-4-04 Easter"}, "2027-4-04 is not a day like"), ({"special_days": "Easter"}, "it needs: first last note"),
        ({"exam_hours": "2027-03-01 ETH 08:00-22:00"}, "exam_hours.txt:1: ETH is not possible here"), ({"exam_hours": "2027-03-01 HG 08:00-22:00 day=sat"}, "there is no field day= here"),
        ({"exam_hours": "2027-03-01 HG 08:00-22:00 days=sat days=sun"}, "days= is there twice"), ({"exam_hours": "2027-03-01 HGG 08:00-22:00"}, "there is no place or building HGG"),
        ({"exam_hours": "2027-03-01 HG 08:00-22:00 days=sat\n2027-03-01 HG 09:00-22:00 days=Sat"}, "exam_hours.txt:2: the same as exam_hours.txt:1")]:
    wrong, _ = checked(**texts)
    assert len(wrong) == 1 and want in wrong[0], (texts, wrong)
for line, ok in CASES["exam"]:  # as the site reads them
    x, wrong = closures.read_exam_line(line)
    assert bool(x and not wrong) == ok and bool(wrong) != ok, (line, x, wrong)
# lines that are over are only mentioned: the averages need the closures for as long as the counts of those days are kept
over = {"closures": "2027-01-01 2027-02-10 HG running\n2027-01-01 2027-02-09 HG over\n2025-12-24 2026-01-04 HG long over", "exam_hours": "2027-01-01 2027-01-31 HG 08:00-22:00"}
assert checked(**over) == ([], ["closures.txt:2: ended on 9 Feb 2027, leave it until 15 Mar 2028 for the averages", "closures.txt:3: ended on 4 Jan 2026, it can go",
                                "exam_hours.txt:1: ended on 31 Jan 2027, it can go"]), checked(**over)
# without the lists of places an id only has to look like one
assert checked(closures.Names({"HG"}, set()), closures="2027-03-01 HGH30.2\n2027-03-01 uzh:UB_Lore\n2027-03-01 MathBib\n2027-03-01 HGX")[0] == [
    "closures.txt:3: there is no place or building MathBib", "closures.txt:4: there is no place or building HGX, maybe HG?"]
with tempfile.TemporaryDirectory() as tmp:
    assert closures.names(Path(tmp)).ids == set() and {"HG", "ZB", "Y27"} <= closures.names(Path(tmp)).buildings
# every building the site knows, however logic.js is written
site = subprocess.run(["node", "--input-type=module", "-e", 'import { BUILDINGS } from "./site/logic.js"; console.log(Object.keys(BUILDINGS).join(" "))'],
                      cwd=HERE.parent, capture_output=True, text=True, check=True).stdout.split()
assert closures.buildings() == set(site) and len(site) > 50, closures.buildings() ^ set(site)
# the lines of special_days.txt that close something are the ones that fetch_live.sh copies
assert f"^{closures.CLOSED_DAY.pattern}" in (HERE / "fetch_live.sh").read_text()
# the command: 1 if something is wrong
sys.argv, real = ["closures.py", "--check"], closures.read_files
for text, want in (("2027-03-01 HG", None), ("2027-03-01 HGG", "1 thing to put right")):
    closures.read_files = lambda: {"closures.txt": text}
    with redirect_stdout(io.StringIO()) as out:
        try:
            code = closures.main()
        except SystemExit as e:
            code = e.code
    assert code == want and ("WRONG: closures.txt:1: " in out.getvalue()) == bool(want), (code, out.getvalue())
closures.read_files = real

# closures.txt and special_days.txt as they are: nothing wrong in them, and ETH's Christmas is one of the closures
assert closures.read((HERE / "closures.txt").read_text())[1] == []
merge = next(x for x in (HERE / "fetch_live.sh").read_text().splitlines() if x.startswith("{ grep"))  # the line that merges them
with tempfile.TemporaryDirectory() as tmp:
    def merged(special, single):
        (Path(tmp) / "special_days.txt").write_text(special)
        (Path(tmp) / "closures.txt").write_text(single)
        subprocess.run(["sh", "-c", merge.replace("$DIR/closures.txt", "$DIR/out.txt")], env={**os.environ, "HERE": tmp, "DIR": tmp}, check=True)
        return closures.read((Path(tmp) / "out.txt").read_text())
    lines, wrong = merged((HERE / "special_days.txt").read_text(), (HERE / "closures.txt").read_text())
    assert not wrong and any(c.who == "ETH" and c.note == "Christmas" and c.first == D(2026, 12, 24) for c in lines), (lines, wrong)
    lines, wrong = merged("2026-12-24 2027-01-03  ETH closed over Christmas\n2027-05-17 ALL reason=holiday Whit Monday\n2026-11-21 ETH Day\n"
                          "2027-04-19 pm  Afternoon off\n2027-05-06 2027-05-07  Ascension\n", "# note\n2027-02-01 2027-02-05 HG Party\n")
    assert [c.who for c in lines] == ["ETH", "ALL", "HG"] and not wrong, (lines, wrong)  # the ETH Day is no closure

# Whose place an id is: the MathBib is on UZH's list, but in ETH's main building
with tempfile.TemporaryDirectory() as tmp, redirect_stderr(io.StringIO()) as log:
    tmp = Path(tmp)
    day = D(2027, 2, 2)
    (tmp / "closures.txt").write_text("2027-02-01 2027-02-05 UZH Party\nbad line\n2027-02-01 2027-02-05 HG Party\n")
    closed = closures.load(tmp, tmp)  # no lists of places: only ids and universities are known
    assert closed("uzh:UB Law", day) and not closed("CABF31", day) and not closed("HGF30.1", day)
    assert "line 2" in log.getvalue() and "spaces.json" in log.getvalue(), log.getvalue()
    spaces = [("HGF30.1", "HG"), ("CABF31", "CAB")]
    (tmp / "spaces.json").write_text(json.dumps({"data": [{"attributes": {"roomGlobalIdentifier": k, "building": b}} for k, b in spaces]}))
    (tmp / "uzh_spaces.json").write_text(json.dumps({"spaces": [{"title": t, "building": b} for t, b in [("MathBib", "HG"), ("UB Law", "RAI"), ("Zentralbibliothek", "ZB")]]}))
    known = closures.places(tmp)
    assert known["uzh:MathBib"].uni == "eth" and known["uzh:UB Law"].uni == "uzh", known
    closed = closures.load(tmp, tmp)
    assert [k for k in ("HGF30.1", "CABF31", "uzh:MathBib", "uzh:UB Law", "uzh:Zentralbibliothek", "GONE1") if closed(k, day)] == ["HGF30.1", "uzh:MathBib", "uzh:UB Law"]
    # what auto_closures.py found counts too, unless a line by hand says it is open
    (tmp / "closures_auto.txt").write_text("2027-02-01 2027-02-03 ETH uni=eth reason=holiday src=auto Party  # a list\n")
    (tmp / "closures.txt").write_text("2027-02-02 CAB open=yes\n")
    closed = closures.load(tmp, tmp)
    assert closed("HGF30.1", day) and not closed("CABF31", day) and closed("CABF31", D(2027, 2, 3)) and not closed("uzh:UB Law", day)
    (tmp / "closures_auto.txt").unlink()
    (tmp / "closures.txt").unlink()
    assert not closures.load(tmp, tmp)("HGF30.1", day)  # no file: nothing is closed

# A closure day changes neither the forecast nor "usually full" nor the trends: the same numbers as without that day
MONDAYS = [D(2026, 11, 2), D(2026, 11, 9), D(2026, 11, 16), D(2026, 11, 23)]
today, spans = D(2026, 11, 27), [(D(2026, 9, 14), D(2026, 12, 18), "semester")]


def counts(folder, day, pct):
    rows = [{"t": f"{h:02d}:{m}0", "p": pct} for h in range(8, 12) for m in range(6)]
    (folder / f"{day}.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows))


def numbers(folder, closed):
    f = forecast.build(forecast.load(folder, today, set(), closed), today, forecast.load_full(folder, today, set(), closed))
    t = trends.build(folder, today, spans, {}, closed)
    return f, t["spaces"], t["days"]


with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
    a, b = Path(a), Path(b)  # a: HGF30.1 was empty on the third Monday, b: it has no counts for that day
    for i, d in enumerate(MONDAYS):
        counts(a, d, {"HGF30.1": 0 if i == 2 else 95, "CABF31": 40 + i})
        counts(b, d, {"CABF31": 40 + i} if i == 2 else {"HGF30.1": 95, "CABF31": 40 + i})
    known = {"HGF30.1": closures.Place("HGF30.1", "HG", "eth"), "CABF31": closures.Place("CABF31", "CAB", "eth")}
    never, plain = closures.finder([], known), numbers(b, lambda k, day: False)
    assert numbers(a, never) != plain and numbers(a, never)[0]["HGF30.1"]["full"][0]["days"] == 3
    for who in ("HGF30.1", "HG"):  # the place, or its building; the other place stays as it was
        shut = closures.finder(closures.read(f"2026-11-14 2026-11-20 {who} Party")[0], known)
        got = numbers(a, shut)
        assert got == plain, (who, got)
        assert got[0]["HGF30.1"]["full"][0] == {"by": None, "until": None, "days": 3, "of": 3} and got[0]["CABF31"]["n"][0] == 4, got[0]
        assert got[1]["HGF30.1"]["semester"]["n"][0] == 3 and got[1]["CABF31"]["semester"]["n"][0] == 4 and got[2]["semester"] == 4, got[1:]
    shut = closures.finder(closures.read("2026-11-14 2026-11-20 ALL Party")[0], known)
    assert numbers(a, shut)[2]["semester"] == 3  # nothing was open: not a day that counts
    # what was measured stays as measured
    assert forecast.past_days(a, today)[str(MONDAYS[2])]["HGF30.1"][20] == 0

print("closures ok")
