"""python3 scripts/test_certainty.py: how sure the usual level is (scripts/certainty.py), against numbers worked out by hand."""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from certainty import SLOTS, certainty  # noqa: E402

TEN = 20  # the half hour from 10:00


def at_ten(*pcts):
    return [{TEN: p} for p in pcts]


# Less than one full day: no number. One day: an eighth of the way, nothing contradicts it
assert certainty([], [], 0) is None
assert certainty(at_ten(50), [0.5], 0.5) is None
assert certainty(at_ten(50), [1], 1) == 13  # 100 * 1/8 = 12.5

# Two days: the spread, 10 points at 10:00 and 20 at 10:30, so 15. 100 * 2/8 * (1 - 15/25) = 10
two = [{TEN: 40, TEN + 1: 50}, {TEN: 50, TEN + 1: 70}]
assert certainty(two, [1, 1], 2) == 10
assert certainty([{**two[0], TEN + 2: 99}, two[1]], [1, 1], 2) == 10  # a half hour of only one day has no spread
assert certainty(at_ten(50, 50), [1, 1], 2) == 25
assert certainty(at_ten(50, 50), [4, 4], 8) == 40  # never more than 40 with two days

# Three days: 50 from the others is 65 (15 off), 60 is 60, 70 is 55 (15 off): MAE 10. 100 * 3/8 * (1 - 10/25) = 22.5
assert certainty(at_ten(50, 60, 70), [1, 1, 1], 3) == 23
# With weights: 40 is guessed as (60/2 + 80/2) / 1 = 70, 60 as (40 + 80/2) / 1.5 = 53.3, 80 as (40 + 60/2) / 1.5 = 46.7:
# 30, 6.7 and 33.3 off, MAE 23.3. 100 * 2/8 * (1 - 23.3/25) = 1.7
assert certainty(at_ten(40, 60, 80), [1, 0.5, 0.5], 2) == 2
# Three days that were never counted at the same time can't be compared: at most 40
assert certainty([{20: 10}, {21: 50}, {22: 90}], [1, 1, 1], 8) == 40

# 8 days are enough, more add nothing; 25 points off is no certainty at all
assert certainty(at_ten(*[60] * 8), [1] * 8, 8) == certainty(at_ten(*[60] * 20), [1] * 20, 20) == 100
assert certainty(at_ten(*[60] * 4), [1] * 4, 4) == 50
assert certainty(at_ten(*[0, 100] * 4), [1] * 8, 8) == 0

# Only 08:00 to 20:00 counts: the night before and the evening after change nothing, and alone they say nothing
assert (SLOTS[0], SLOTS[-1]) == (16, 39)  # 08:00 and 19:30
night = [{15: 100 * (i % 2), 40: 100 * (i % 2)} for i in range(8)]
assert certainty([{**d, TEN: 60} for d in night], [1] * 8, 8) == 100
assert certainty(night, [1] * 8, 8) is None

# The quick way gives the same as guessing every day from the others one by one
rnd = random.Random(1)
days = [{s: rnd.randint(30, 70) for s in SLOTS if rnd.random() < 0.8} for _ in range(12)]
weights = [0.5 ** (i % 6) for i in range(12)]
off = []
for i, day in enumerate(days):
    for s, v in day.items():
        others = [(d[s], w) for j, (d, w) in enumerate(zip(days, weights)) if j != i and s in d]
        off.append(abs(v - sum(x * w for x, w in others) / sum(w for _, w in others)))
assert certainty(days, weights, 7) == int(100 * 7 / 8 * (1 - sum(off) / len(off) / 25) + 0.5)
# A day so old that its weight is lost in the sum is no reason to fail
assert certainty(at_ten(50, 60, 70), [1, 1e-18, 1e-18], 3) is not None

print("certainty ok")
