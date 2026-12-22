"""How sure the usual level of a place is: a number from 0 to 100 for the Trends page (used by forecast.py and trends.py).

    certainty = 100 * min(1, n_eff / 8) * (1 - min(1, MAE / 25))

n_eff: how many full days the level is made of. A day from an earlier semester, or borrowed from another period or weekday,
       is half a day.
MAE:   leave-one-out mean absolute error, in points: every day is guessed from the other days, weighted as in the level,
       and compared with what was counted, for each half hour from 08:00 to 20:00.

Under 3 days there is too little to test. The spread (largest minus smallest count of a half hour, on average) takes the
place of the MAE then, and the result is at most 40. With n_eff under 1 there is no number.
Only numbers in and out: no files, no dates.
"""
ENOUGH = 8  # full days
LOST = 25  # points: a level that is this far off says nothing
MIN_DAYS = 3
CAP = 40  # for fewer days than that
SLOTS = range(16, 40)  # the half hours of a day from 08:00 to 20:00


def certainty(days, weights, n_eff):
    """days: [{half hour of the day: pct}], weights: how much each of them counts in the level. 0 to 100, or None."""
    counts = [[(day[slot], w) for day, w in zip(days, weights) if slot in day] for slot in SLOTS]
    if n_eff < 1 or not any(counts):
        return None
    error, most = mean_error(counts) if len(days) >= MIN_DAYS else None, 100
    if error is None:
        error, most = spread(counts), CAP
    c = 100 * min(1, n_eff / ENOUGH) * (1 - min(1, error / LOST))
    return int(min(c, most) + 0.5)


def mean_error(counts):
    """The MAE, or None if no half hour was counted on two days. The level without a day is the total without its share,
    so this stays quick with hundreds of days."""
    errors = []
    for slot in counts:
        weight, total = sum(w for _, w in slot), sum(v * w for v, w in slot)
        errors += [abs(v - (total - v * w) / (weight - w)) for v, w in slot if weight - w > 1e-9 * weight]
    return sum(errors) / len(errors) if errors else None


def spread(counts):
    """The spread of the half hours counted on more than one day; 0 with a single day."""
    apart = [max(slot)[0] - min(slot)[0] for slot in counts if len(slot) > 1]
    return sum(apart) / len(apart) if apart else 0
