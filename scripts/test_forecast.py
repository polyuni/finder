"""python3 scripts/test_forecast.py: the occupancy forecast in scripts/forecast.py."""

import datetime as dt
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from forecast import build, build_ahead, fade, full_times, load, load_full, past_days, phases_from, pool, read_day, run_of, special_days, usually_full  # noqa: E402
from trends import periods  # noqa: E402

D = dt.date
assert special_days("2026-12-24 2026-12-26 Xmas\n# note\n2027-05-17  Whit Monday\n") == \
    {D(2026, 12, 24), D(2026, 12, 25), D(2026, 12, 26), D(2027, 5, 17)}

today = D(2026, 11, 13)  # a Friday
mon = [D(2026, 11, 9), D(2026, 11, 2), D(2026, 10, 26)]  # last three Mondays
slot = 20  # 10:00

# Too few Mondays: a Monday comes from the other weekdays too, for half, last week weighing double the week before.
days = {("A", mon[0]): {slot: 80}, ("A", D(2026, 11, 3)): {slot: 20}, ("A", D(2026, 11, 7)): {slot: 99}}  # 7th: Sat
f = build(days, today)["A"]
assert f["basis"][0] == "days" and f["n"][0] == 2, f
w1, w2 = 0.5 ** (4 / 7), 0.5 ** (10 / 7)
assert f["days"][0][slot] == round((80 * w1 + 20 * w2 / 2) / (w1 + w2 / 2)), f["days"][0][slot]
assert f["days"][5][slot] == f["days"][6][slot] == 99 and f["basis"][5:] == ["weekday", "days"]  # weekend days only
assert f["days"][0][0] is None  # no data at midnight

# Four Mondays: Mondays only, the Tuesday no longer counts for Monday. With three it still does.
days = {**{("A", d): {slot: 50} for d in [*mon, D(2026, 10, 19)]}, ("A", D(2026, 11, 10)): {slot: 0}}
f = build(days, today)["A"]
assert f["basis"][0] == "weekday" and f["days"][0][slot] == 50 and f["n"][0] == f["neff"][0] == 4, f
assert f["basis"][1] == "days" and f["days"][1][slot] < 50  # Tuesday: still the weekday mix
del days["A", D(2026, 10, 19)]
f = build(days, today)["A"]
assert f["basis"][0] == "days" and f["days"][0][slot] < 50 and (f["n"][0], f["neff"][0]) == (4, 3.5), f

# The phases of periods.txt: one line is one run, and so is a gap between two lines
spans = periods("""2026-09-14 2026-12-18 semester
2027-01-04 2027-01-22 lernphase
2027-01-25 2027-02-19 exam
2027-02-22 2027-06-04 semester
2027-06-07 2027-08-06 lernphase
2027-08-09 2027-09-03 exam""")
runs = {D(2026, 9, 1) + dt.timedelta(i): run_of(D(2026, 9, 1) + dt.timedelta(i), spans) for i in range(400)}
assert [runs[D(*d)] for d in [(2026, 9, 1), (2026, 12, 18), (2026, 12, 19), (2027, 1, 3), (2027, 1, 9), (2027, 1, 23), (2027, 1, 30), (2027, 2, 20), (2027, 3, 1), (2027, 9, 20)]] == \
    [("break", 0), ("semester", 0), ("break", 1), ("break", 1), ("lernphase", 1), ("break", 2), ("exam", 2), ("break", 3), ("semester", 3), ("break", 6)]
assert run_of(D(2026, 9, 1), []) == run_of(D(2027, 9, 1), []) == ("break", 0)  # no periods at all: every day is like the others


def used(target, days):
    """The pool for a day, {"12-14": 0.5}, from the days given as text."""
    return {f"{d:%m-%d}": w for d, w in pool([D.fromisoformat(x) for x in days.split()], D.fromisoformat(target), runs).items()}


def mondays(first, n):
    return " ".join(str(D.fromisoformat(first) + dt.timedelta(7 * i)) for i in range(n))


# The first day of the Lernphase, with a history from December only: the semester Monday, then the other semester days.
# The days before Christmas are neither.
assert used("2027-01-04", "2026-12-11 2026-12-12 2026-12-14 2026-12-15 2026-12-18 2026-12-21 2026-12-22") == \
    {"12-14": 0.5, "12-18": 0.5, "12-15": 0.5, "12-11": 0.5}
# Enough semester Mondays: only them, the newest, half each until it is 4 days
assert used("2027-01-04", mondays("2026-09-14", 14) + " 2026-12-18") == dict.fromkeys(["12-14", "12-07", "11-30", "11-23", "11-16", "11-09", "11-02", "10-26"], 0.5)
# With each Monday of the Lernphase two of them go; from four on it stands on its own
assert used("2027-01-18", mondays("2026-09-14", 14) + " 2027-01-04 2027-01-11 2027-01-12") == {"01-11": 1, "01-04": 1, "12-14": 0.5, "12-07": 0.5, "11-30": 0.5, "11-23": 0.5}
assert used("2027-07-05", mondays("2027-02-22", 15) + " " + mondays("2027-06-07", 4)) == dict.fromkeys(["06-28", "06-21", "06-14", "06-07"], 1)
# The summer Lernphase: last winter's Mondays count half, semester Mondays make it 4. The exam days of last winter stay out
assert used("2027-06-07", mondays("2027-01-04", 7) + " " + mondays("2027-02-22", 15)) == dict.fromkeys(["01-18", "01-11", "01-04", "05-31", "05-24", "05-17", "05-10", "05-03"], 0.5)
# The exam session: its own days, then the Lernphase's, then the semester's, half each; then the other weekdays of all three
assert used("2027-02-01", mondays("2026-09-14", 14) + " " + mondays("2027-01-04", 4)) == {"01-25": 1, **dict.fromkeys(["01-18", "01-11", "01-04", "12-14", "12-07", "11-30"], 0.5)}
assert used("2027-01-26", "2026-12-14 2026-12-15 2026-12-22 2027-01-12 2027-01-19 2027-01-21 2027-01-22 2027-01-25") == \
    {"01-19": 0.5, "01-12": 0.5, "12-15": 0.5, "01-25": 0.5, "01-22": 0.5, "01-21": 0.5, "12-14": 0.5}
# Its weekends too, and last winter's for half in the next one
assert used("2027-02-06", "2026-12-12 2027-01-09 2027-01-16 2027-01-23 2027-01-30 2027-01-31") == {"01-30": 1, "01-16": 0.5, "01-09": 0.5, "12-12": 0.5, "01-31": 0.5}
assert used("2027-08-14", "2027-01-30 2027-02-06 2027-02-13 2027-07-31 2027-08-07") == {**dict.fromkeys(["02-13", "02-06", "01-30", "07-31"], 0.5)}
# The semester: this one's days, last semester's for half, then other weekdays. The Lernphase and the exam session stay out
assert used("2027-03-01", "2026-12-07 2026-12-14 2027-01-04 2027-02-19 2027-02-22 2027-02-23 2027-02-27") == {"02-22": 1, "12-14": 0.5, "12-07": 0.5, "02-23": 0.5}
# Nothing but days of another phase, as on the first weekend of a semester (trim() deletes older weekends): better than no curve,
# but exam days never count for a normal one
assert used("2027-02-27", "2027-01-16 2027-02-13 2027-02-14 2027-02-19 2027-02-20") == {"02-20": 0.5, "01-16": 0.5}
assert used("2027-02-27", "2027-02-13 2027-02-14") == used("2027-02-20", "2027-02-13 2027-02-14") == used("2027-06-12", "2027-02-13") == {}
assert used("2027-02-27", "2027-02-26") == {}  # a Friday says nothing about a Saturday

# Last week counts double the week before, within each run: last semester starts at its own newest day
day = {x: D.fromisoformat(x) for x in ["2027-03-08", "2027-03-01", "2026-12-14", "2026-12-07"]}
assert fade(dict(zip(day.values(), [1, 1, 0.5, 0.5])), runs) == dict(zip(day.values(), [1, 0.5, 0.5, 0.25]))

# What forecast.json says about them. Each weekday is for the next such day: on a Wednesday, Monday is next week's
week = [D(2026, 12, d) for d in (7, 8, 9, 10, 11, 14, 15)]
f = build({("A", d): {slot: 40, slot + 1: 40} for d in week}, D(2026, 12, 16), None, spans)["A"]
assert f["basis_phase"] == ["break", "break", "semester", "semester", "semester", None, None], f
assert f["mixed"] == [True, True, False, False, False, False, False] and f["n"] == [7, 7, 7, 7, 7, 0, 0], f
assert f["neff"][:3] == [3.5, 3.5, 4] and f["basis"] == ["days"] * 5 + [None] * 2, f  # Wednesday: the 9th counts in full
assert f["certainty"] == [44, 44, 50, 50, 50, None, None], f["certainty"]  # every day the same: only their number counts
f = build({("A", d): {slot: 40} for d in [D(2027, 1, 16), D(2027, 1, 17)]}, D(2027, 2, 24), None, spans)["A"]
assert f["basis"][5:] == ["any", "any"] and f["basis_phase"][5] == "semester" and f["mixed"][5] is False and f["n"][5] == 2, f
f = build({("A", D(2026, 12, 14)): {slot: 40}}, D(2027, 1, 4), None, spans)["A"]
assert (f["days"][0][slot], f["neff"][0], f["certainty"][0]) == (40, 0.5, None), f  # half a day: a curve, but no number
f = build({("A", d): {slot: 40} for d in [D(2027, 1, 18), D(2027, 1, 19), D(2027, 1, 25)]}, D(2027, 1, 26), None, spans)["A"]
assert f["mixed"][:2] == [True, True] and f["basis"][:2] == ["days", "days"] and f["basis_phase"][:2] == ["exam", "exam"], f  # Lernphase days help out

# The phases that begin in the next six weeks have their curves already: a day in the exam session, seen from Christmas week
assert [(k, str(a), str(b)) for k, a, b in phases_from(D(2026, 12, 22), spans)] == \
    [("lernphase", "2027-01-04", "2027-01-22"), ("break", "2027-01-23", "2027-01-24"), ("exam", "2027-01-25", "2027-02-19")]
assert [k for k, _, _ in phases_from(D(2027, 1, 25), spans)] == ["break", "semester"]  # not the one we are in
assert [phases_from(D(2027, 1, d), spans)[-1][0] for d in (10, 11)] == ["break", "semester"]  # six weeks to the day: 22 Feb
assert phases_from(D(2027, 9, 1), spans) == phases_from(D(2026, 12, 22), []) == []
level = {D(2026, 12, 14): 20, D(2026, 12, 21): 80, D(2027, 1, 4): 50, D(2027, 1, 9): 10}
ahead = build_ahead({("A", d): {slot: v} for d, v in level.items()}, D(2027, 1, 11), None, spans)
assert [(p["phase"], p["from"], p["to"]) for p in ahead] == \
    [("break", "2027-01-23", "2027-01-24"), ("exam", "2027-01-25", "2027-02-19"), ("break", "2027-02-20", "2027-02-21"), ("semester", "2027-02-22", "2027-06-04")]
weekend, exam, _, semester = (p["spaces"]["A"] for p in ahead)
assert exam["days"][0][slot] == 35 and exam["mixed"][0] and exam["basis_phase"][0] == "exam", exam  # the Lernphase and the semester Monday
assert semester["days"][0][slot] == 20 and not semester["mixed"][0], semester
assert weekend["days"][:5] == [None] * 5 and weekend["days"][5][slot] == 10 and weekend["basis"][5] == "any", weekend

# load: slots are averaged, special days and broken lines skipped.
with tempfile.TemporaryDirectory() as tmp:
    h = Path(tmp)
    (h / "2026-11-09.jsonl").write_text("\n".join(json.dumps(r) for r in [
        {"t": "10:00", "p": {"A": 40}}, {"t": "10:20", "p": {"A": 60, "B": 5}}]) + '\n{"t": "10:4')
    (h / "2026-11-10.jsonl").write_text(json.dumps({"t": "10:00", "p": {"A": 100}}) + "\n")
    got = load(h, today, {D(2026, 11, 10)})
    assert got == {("A", D(2026, 11, 9)): {slot: 50}, ("B", D(2026, 11, 9)): {slot: 5}}, got
    assert read_day(h / "2026-11-09.jsonl") == {"A": {slot: 50}, "B": {slot: 5}} and read_day(h / "none.jsonl") == {}

# When it usually gets full: first time it stayed full (a lone blip doesn't count), and when it had space again.
with tempfile.TemporaryDirectory() as d:
    f = Path(d) / "day.jsonl"
    rows = [("08:00", 40), ("08:10", 95), ("08:20", 60), ("09:30", 88), ("09:40", 91), ("09:50", 96), ("12:00", 100),
            ("15:50", 92), ("16:00", 85), ("16:10", 95), ("16:20", 70)]
    f.write_text("\n".join(json.dumps({"t": t, "p": {"A": v, "B": 50}}) for t, v in rows) + "\n")
    ft = full_times(f)
    assert ft["A"] == (9 * 60 + 40, 16 * 60, len(rows)), ft["A"]  # 16:10 alone is a blip
    assert ft["B"] == (None, None, len(rows))
    f.write_text(json.dumps({"t": "19:50", "p": {"A": 50}}) + "\n" + json.dumps({"t": "20:00", "p": {"A": 92}}) + "\n")
    assert full_times(f)["A"] == (20 * 60, None, 2)  # full at the last count: no "again"
    f.write_text(json.dumps({"t": "11:50", "p": {"A": 95}}) + "\n" + json.dumps({"t": "12:00", "p": {"A": 92}}) + "\n")
    assert full_times(f)["A"] == (-1, None, 2)  # full from the first count: a full day, time unknown
with tempfile.TemporaryDirectory() as tmp:  # past days as measured: no gaps filled, not today, not older than 14 days
    h = Path(tmp)
    for d, pct in [("2026-11-12", 41), ("2026-11-13", 99), ("2026-10-29", 7)]:
        (h / f"{d}.jsonl").write_text(json.dumps({"t": "10:00", "p": {"A": pct}}) + "\n")
    p = past_days(h, today)
    assert list(p) == ["2026-11-12"] and p["2026-11-12"]["A"][slot] == 41 and p["2026-11-12"]["A"][slot + 1] is None, p
assert usually_full([]) is None
assert usually_full([(580, 960, 50), (600, 980, 50), (None, None, 50)]) == {"by": "09:50", "until": "16:10", "days": 2, "of": 3}
assert usually_full([(580, None, 50), (600, None, 50), (620, 900, 50)]) == {"by": "10:00", "until": None, "days": 3, "of": 3}
assert usually_full([(580, 960, 50), (None, None, 50), (None, None, 50)]) == {"by": None, "until": None, "days": 1, "of": 3}
assert usually_full([(580, 960, 50), (600, 960, 50)])["by"] is None  # 2 days: too few to say "usually"
assert usually_full([(-1, 960, 50), (600, 960, 50), (620, 980, 50)])["by"] == "10:10"  # time from the days that have one
f = build({("A", d): {slot: 95} for d in mon}, today, {("A", d): (575, 965, 50) for d in mon})["A"]["full"]
assert f[0] == {"by": "09:40", "until": "16:10", "days": 3, "of": 3}, f[0]  # 9:35 → 9:40, 16:05 → 16:10
assert f[1] == f[0] and f[5] is None  # too few Tuesdays: from the recent weekdays, like the forecast; none for Saturday

print("forecast ok")
