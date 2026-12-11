"""python3 scripts/test_trends.py: the Trends tab's numbers (scripts/trends.py)."""

import datetime as dt
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from trends import build, kind_of, periods, special  # noqa: E402

D = dt.date
spans = periods("# x\n2026-09-14 2026-12-18 semester  lectures\n2027-01-04 2027-02-19 lernphase\nbad line\n")
assert spans == [(D(2026, 9, 14), D(2026, 12, 18), "semester"), (D(2027, 1, 4), D(2027, 2, 19), "lernphase")]
assert kind_of(D(2026, 12, 21), spans) is None and kind_of(D(2027, 1, 4), spans) == "lernphase"
sp = special("2026-12-24 2026-12-26 Xmas\n2027-04-19 pm Sechselaeuten\n2027-05-17 Whit Monday\n")
assert sp[D(2026, 12, 25)] == "day" and sp[D(2027, 4, 19)] == "pm" and sp[D(2027, 5, 17)] == "day"

with tempfile.TemporaryDirectory() as tmp:
    h = Path(tmp)
    def day(d, rows):
        (h / f"{d}.jsonl").write_text("".join(json.dumps({"t": t, "p": p}) + "\n" for t, p in rows))
    # two Mondays in the semester: hour means 40 and 60 -> 50, a day with 6 samples counts once
    day(D(2026, 12, 7), [("10:00", {"A": 30}), ("10:30", {"A": 50})])
    day(D(2026, 12, 14), [(f"10:{m}0", {"A": 60}) for m in range(6)] + [("15:00", {"A": 90})])
    day(D(2026, 12, 12), [("10:00", {"A": 99})])  # Saturday: left out
    day(D(2026, 12, 21), [("10:00", {"A": 99})])  # between periods: left out
    day(D(2027, 1, 11), [("10:00", {"A": 80}), ("11:00", {"B": 20})])  # Lernphase Monday
    day(D(2027, 4, 19), [("10:00", {"A": 10}), ("14:00", {"A": 99})])  # outside spans here anyway
    (h / "2027-01-12.jsonl").write_text('{"t": "10:00", "p": {"A": 70}}\n{"t": "10:')  # cut-off line ignored
    out = build(h, D(2027, 1, 15), spans, {})
    a = out["spaces"]["A"]
    assert a["semester"]["v"][0][3] == 50 and a["semester"]["n"][0] == 2, a["semester"]
    assert a["semester"]["v"][0][8] == 90  # 15:00 only on one Monday
    assert a["lernphase"]["v"][0][3] == 80 and a["lernphase"]["v"][1][3] == 70
    assert out["spaces"]["B"]["lernphase"]["v"][0][4] == 20
    assert out["days"] == {"semester": 2, "lernphase": 2} and out["since"] == "2026-12-07"
    # "pm": the morning counts, the afternoon doesn't
    spans2 = [(D(2027, 4, 1), D(2027, 4, 30), "semester")]
    out = build(h, D(2027, 4, 20), spans2, {D(2027, 4, 19): "pm"})
    v = out["spaces"]["A"]["semester"]["v"][0]
    assert v[3] == 10 and v[7] is None, v
print("trends ok")
