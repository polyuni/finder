"""python3 scripts/test_closures.py: closed places (scripts/closures.py) and what they do to the forecast and the trends."""
import datetime as dt
import io
import json
import os
import subprocess
import sys
import tempfile
from contextlib import redirect_stderr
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

# What is wrong is said, with the number of the line, and the rest still counts
text = "# note\n2027-02-01 2027-02-05 HG reson=exam src=radio uni=eth uni=uzh reopen=8-20 Party\nbad\n2027-02-30 HG\n"
lines, wrong = closures.read(text)
assert [(c.who, c.uni, c.src, c.note) for c in lines] == [("HG", "eth", "", "Party")], lines
assert [w.split(":")[0] for w in wrong] == ["line 2"] * 4 + ["line 3", "line 4"], wrong
assert "reson=" in wrong[0] and "src=radio" in wrong[1] and "uni= is there twice" in wrong[2] and "reopen=8-20" in wrong[3], wrong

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
