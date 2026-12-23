"""Record study-space occupancy and build the forecast (site/data/forecast.json). Run by fetch_live.sh every 10 minutes.

record: one line per run in site/data/.history/YYYY-MM-DD.jsonl, {"t": "HH:MM", "p": {id: pct}}, from the files
        fetch_live.sh just wrote (no extra request to ETH/UZH). The leading dot keeps it off the website (Caddyfile).
build:  for every space, weekday and half hour, a weighted average of past days (pool() says which, fade() how much they count):
        - a weekday's curve is for the next such day, today included, and for the phase that day is in (periods.txt:
          "semester", "lernphase", "exam"; the days between two periods are a phase too, "break");
        - it is made of the same weekday in the same phase, from all history: 1 for a day of this run of the phase (this
          semester), 0.5 for one of an earlier run;
        - with fewer than 4 of them (added up like that), semester days of the same weekday join, newest first, 0.5 each,
          until it is 4 (in the exam session Lernphase days first); if there still aren't enough, other weekdays of all
          these (for Sat/Sun: weekend days);
        - days of an exam session, its weekends too, only count for an exam session, never for a normal day;
        - last week counts double the week before, within each run: an earlier one doesn't fade away next to the new one;
        - days in special_days.txt (holidays, breaks) are left out, and for a closed place its days in closures.txt.
full:   when a place usually gets full (FULL % or more, as the site calls it) on each weekday, from the same days: the
        median time it first got full and the median time it had space again, if it got full on at least half of them.
Writes {"generated", "slot": 30, "spaces": {id: each of these a list, Mon..Sun; null, 0 or false for a weekday without a curve:
  "days": [48 pct|null], the curve
  "basis": "weekday" (only this weekday), "days" (other weekdays too) or "any" (only days of other phases)
  "basis_phase": the phase it is for, "mixed": true if days of a more normal phase help out (semester days, or
  Lernphase and semester days in the exam session)
  "n": past days used, "neff": the same with the half days counted as halves, "certainty": 0 to 100 or null (certainty.py)
  "full": {"by": "HH:MM"|null, "until": "HH:MM"|null, "days": n full, "of": n} or null}},
"ahead": [{"phase", "from", "to", "spaces": the same for the days of that phase}] (the phases that begin in the next AHEAD
days, so that a day in the exam session has its own curve during the Lernphase already),
"periods": [{"from", "to", "kind"}] (periods.txt, for the site's exam mode),
"today": {id: [48 pct|null]} (today's measurements so far),
"past": {"YYYY-MM-DD": {id: [48 pct|null]}}} (what was measured on the last PAST_DAYS days, holidays too). Ids: ETH roomGlobalIdentifier, "uzh:" + title for UZH.
"by"/"until" are null when it got full on fewer than half the days; "until" also when it usually stays full until closing.
"""
import datetime as dt
import json
import sys
from collections import defaultdict
from pathlib import Path
from zoneinfo import ZoneInfo

import closures
from certainty import certainty
from trends import EXAM, periods

ZH = ZoneInfo("Europe/Zurich")
DATA = Path(__file__).resolve().parent.parent / "site" / "data"
SPECIAL = Path(__file__).resolve().parent / "special_days.txt"
PERIODS = Path(__file__).resolve().parent / "periods.txt"
SLOT = 30  # minutes
HALF_LIFE = 7  # days
SEMESTER, BREAK = "semester", "break"  # normal days, and the days between two periods
HELPERS = {EXAM: ("lernphase", SEMESTER)}  # whose days help out where a phase has too few, the best first; else SEMESTER
AHEAD = dt.timedelta(weeks=6)
NEED = 4  # full days: a curve made of less gets other days too
HALF = 0.5  # what such a day counts, or one of an earlier semester
STALE = dt.timedelta(minutes=15)
PAST_DAYS = 14  # this week and the one before, shown as measured on the Trends page
FULL = 90  # % from which the site calls a place full (FULL in app.js)
MIN_SAMPLES = 12  # a day with fewer counts for a place (2 hours) says nothing about when it gets full
MIN_FULL_DAYS = 3  # "usually full by" needs at least this many days


def special_days(text):
    """Dates from lines "2026-12-24 2027-01-03 Christmas" (a range) or "2027-05-06 Ascension"; # starts a comment."""
    out = set()
    for line in text.splitlines():
        parts = line.split("#")[0].split()
        if not parts:
            continue
        a = dt.date.fromisoformat(parts[0])
        try:
            b = dt.date.fromisoformat(parts[1])
        except (IndexError, ValueError):
            b = a
        out |= {a + dt.timedelta(d) for d in range((b - a).days + 1)}
    return out


def sample(now):
    """{id: pct} of the spaces with a fresh count."""
    p = {}
    try:
        for a in json.loads((DATA / "availability.json").read_text())["data"]:
            a = a["attributes"]
            ts = a.get("timestamp")
            if a.get("status") not in (None, "unknown") and a.get("occupancyPercentage") is not None and ts \
                    and now - dt.datetime.fromisoformat(ts) < STALE:
                p[a["roomGlobalIdentifier"]] = a["occupancyPercentage"]
    except (OSError, ValueError, KeyError) as e:
        print(f"ETH occupancy unreadable: {e}", file=sys.stderr)
    try:  # places ETH's feed leaves out (fetch_eth_extra.py), unless ETH has a count of its own
        extra = json.loads((DATA / "eth_extra.json").read_text())
        if now - dt.datetime.fromisoformat(extra["generated"]) < STALE:
            p.update({k: v["pct"] for k, v in extra["places"].items() if v.get("pct") is not None and k not in p})
    except (OSError, ValueError, KeyError) as e:
        print(f"extra ETH occupancy unreadable: {e}", file=sys.stderr)
    try:
        uzh = json.loads((DATA / "uzh_spaces.json").read_text())
        if now - dt.datetime.fromisoformat(uzh["generated"]) < STALE:
            p.update({"uzh:" + s["title"]: s["pct"] for s in uzh["spaces"] if s["pct"] is not None})
    except (OSError, ValueError, KeyError) as e:
        print(f"UZH occupancy unreadable: {e}", file=sys.stderr)
    return p


def record(now, history):
    p = sample(now)
    if p:
        history.mkdir(exist_ok=True)
        with (history / f"{now:%Y-%m-%d}.jsonl").open("a") as f:
            f.write(json.dumps({"t": f"{now:%H:%M}", "p": p}) + "\n")


def read_day(f):
    """{id: {slot: mean pct}} from one day's history file ({} if there is none)."""
    sums = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    for line in f.read_text().splitlines() if f.exists() else []:
        try:
            r = json.loads(line)
            h, m = map(int, r["t"].split(":"))
        except ValueError:
            continue  # a line cut off by a crash
        for k, v in r["p"].items():
            s = sums[k][(h * 60 + m) // SLOT]
            s[0] += v
            s[1] += 1
    return {k: {slot: t / n for slot, (t, n) in slots.items()} for k, slots in sums.items()}


def full_times(f):
    """{id: (minute it first got full, minute it had space again after the last time it was full, counts)} from one
    day's history file. A lone count of FULL or more between lower ones is a blip, not full; "again" is None when it
    was still full at the last count. "first" is -1 when it was already full at the day's first count (recording
    started late, e.g. after an outage): a full day, but not when it got full."""
    seen = defaultdict(list)
    for line in f.read_text().splitlines() if f.exists() else []:
        try:
            r = json.loads(line)
            h, m = map(int, r["t"].split(":"))
        except ValueError:
            continue
        for k, v in r["p"].items():
            seen[k].append((h * 60 + m, v))
    out = {}
    for k, xs in seen.items():
        xs.sort()
        full = [i for i, (_, v) in enumerate(xs) if v >= FULL and (i + 1 == len(xs) or xs[i + 1][1] >= FULL)]
        if not full:
            out[k] = (None, None, len(xs))
            continue
        after = [t for t, v in xs[full[-1] + 1:] if v < FULL]
        out[k] = (xs[full[0]][0] if full[0] else -1, after[0] if after else None, len(xs))
    return out


def past_files(history, today, skip):
    """[(date, file)] of all days before today, special days left out. Not today: "usual" must not include the count it
    is compared with. trends.py's trim() says how long a day is kept."""
    out = []
    for f in history.glob("*.jsonl") if history.exists() else []:
        try:
            day = dt.date.fromisoformat(f.stem)
        except ValueError:
            continue
        if day < today and day not in skip:
            out.append((day, f))
    return sorted(out)


def load_full(history, today, skip, closed=lambda k, day: False):
    """{(id, date): full_times entry} for the same days as load()."""
    return {(k, day): v for day, f in past_files(history, today, skip) for k, v in full_times(f).items()
            if v[2] >= MIN_SAMPLES and not closed(k, day)}


def hhmm(minutes):
    """Minutes → "HH:MM", to 10 minutes."""
    m = int(minutes / 10 + 0.5) * 10  # half up (round() would make 16:05 → 16:00 but 9:35 → 9:40)
    return f"{m // 60:02d}:{m % 60:02d}"


def median(xs):
    xs = sorted(xs)
    return (xs[(len(xs) - 1) // 2] + xs[len(xs) // 2]) / 2


def usually_full(entries):
    """[(by, again, counts)] of the days to use → the "full" entry of one weekday, or None without days."""
    if not entries:
        return None
    full = [e for e in entries if e[0] is not None]
    res = {"by": None, "until": None, "days": len(full), "of": len(entries)}
    known = [e[0] for e in full if e[0] >= 0]
    if len(entries) >= MIN_FULL_DAYS and 2 * len(full) >= len(entries) and known:
        res["by"] = hhmm(median(known))
        back = [e[1] for e in full if e[1] is not None]
        if 2 * len(back) > len(full):  # mostly had space again before closing
            res["until"] = hhmm(median(back))
    return res


def load(history, today, skip, closed=lambda k, day: False):
    """{(id, date): {slot: mean pct}} for all past days, special days left out, and for each place the days it was
    closed (closures.py)."""
    return {(k, day): slots for day, f in past_files(history, today, skip) for k, slots in read_day(f).items()
            if not closed(k, day)}


def run_of(day, spans):
    """(phase, which one of them): the line of periods.txt a day is in, or the gap between two lines ("break")."""
    for i, (first, last, kind) in enumerate(spans):
        if first <= day <= last:
            return kind, i
    return BREAK, sum(last < day for _, last, _ in spans)


def helpers(phase):
    return HELPERS.get(phase, (SEMESTER,))


def pool(past, target, runs):
    """The days a curve for the day `target` is made of, {day: 1 or 0.5}; runs: {day: run_of()} for all of them."""
    phase = runs[target][0]
    alike = sorted((d for d in past if (d.weekday() >= 5) == (target.weekday() >= 5)), reverse=True)
    same = [d for d in alike if d.weekday() == target.weekday()]
    out = {d: 1 if runs[d] == runs[target] else HALF for d in same if runs[d][0] == phase}

    def fill(days, phases):
        for d in days:
            if sum(out.values()) >= NEED:
                return
            if runs[d][0] in phases:
                out.setdefault(d, HALF)

    for kind in helpers(phase):
        fill(same, {kind})
    fill(alike, {phase, *helpers(phase)})
    if not out:  # a new place, or the first weekend of a semester: better days of another phase than no curve, but no exam days
        fill(same + alike, {run[0] for run in runs.values()} - {EXAM})
    return out


def basis_of(days, target, runs):
    """What the days of a pool have in common with the day the curve is for: "weekday", "days" or "any"."""
    phase = runs[target][0]
    if all(runs[d][0] not in (phase, *helpers(phase)) for d in days):
        return "any"
    return "weekday" if all(d.weekday() == target.weekday() for d in days) else "days"


def fade(days, runs):
    """What each day of a pool counts in the curve: half for every week it is older than the newest day of its run."""
    newest = {runs[d]: d for d in sorted(days)}
    return {d: w * 0.5 ** ((newest[runs[d]] - d).days / HALF_LIFE) for d, w in days.items()}


def curve(past, weights):
    """The weighted average of the days, for each half hour that any of them has."""
    vals = []
    for slot in range(24 * 60 // SLOT):
        pts = [(past[d][slot], w) for d, w in weights.items() if slot in past[d]]
        vals.append(round(sum(v * w for v, w in pts) / sum(w for _, w in pts)) if pts else None)
    return vals


def one_weekday(past, target, runs, full):
    """What forecast.json says about one place on the weekday of `target`. past: {date: {slot: pct}}, full: {date: entry}."""
    days = pool(past, target, runs)
    weights, n_eff, phase = fade(days, runs), sum(days.values()), runs[target][0]
    helped = any(runs[d][0] != phase and runs[d][0] in helpers(phase) for d in days)
    return {"days": curve(past, weights), "basis": basis_of(days, target, runs) if days else None,
            "basis_phase": phase if days else None, "mixed": helped,
            "n": len(days), "neff": n_eff, "certainty": certainty([past[d] for d in days], list(weights.values()), n_eff),
            "full": usually_full([full[d] for d in days if d in full])}


def for_days(days, targets, full, spans):
    """{id: {field: [Mon..Sun]}} for the days `targets`, at most one for each weekday; null for a weekday without one."""
    by_space, fulls = defaultdict(dict), defaultdict(dict)
    for (k, day), slots in days.items():
        by_space[k][day] = slots
    for (k, day), entry in (full or {}).items():
        fulls[k][day] = entry
    runs = {d: run_of(d, spans) for d in {*targets, *(day for _, day in days)}}
    out = {}
    for k, past in by_space.items():
        of = {target.weekday(): one_weekday(past, target, runs, fulls[k]) for target in targets}
        fields = next(iter(of.values()))
        out[k] = {field: [of[wd][field] if wd in of else None for wd in range(7)] for field in fields}
    return out


def build(days, today, full=None, spans=()):
    """days: {(id, date): {slot: pct}}, full: {(id, date): full_times entry}, spans: periods() of trends.py → the "spaces"
    part of forecast.json."""
    return for_days(days, [today + dt.timedelta(i) for i in range(7)], full, spans)


def phases_from(today, spans):
    """[(phase, first day, last day)] of the periods that begin in the next AHEAD days, and of the days between two of them."""
    spans = sorted(spans)
    day = dt.timedelta(1)
    gaps = [(BREAK, last + day, first - day) for (_, last, _), (first, _, _) in zip(spans, spans[1:]) if last + day < first]
    phases = [(kind, first, last) for first, last, kind in spans] + gaps
    return sorted((p for p in phases if today < p[1] <= today + AHEAD), key=lambda p: p[1])


def build_ahead(days, today, full=None, spans=()):
    """The "ahead" part: as build(), but for the first Monday, Tuesday ... of each phase that begins soon."""
    out = []
    for phase, first, last in phases_from(today, spans):
        targets = [first + dt.timedelta(i) for i in range(min(7, (last - first).days + 1))]
        out.append({"phase": phase, "from": str(first), "to": str(last), "spaces": for_days(days, targets, full, spans)})
    return out


def measured(f):
    """{id: [48 pct|null]} of one day's history file."""
    return {k: [round(v[i]) if i in v else None for i in range(24 * 60 // SLOT)] for k, v in read_day(f).items()}


def past_days(history, today):
    """{"YYYY-MM-DD": measured()} of the last PAST_DAYS days; a day without counts is left out."""
    days = [today - dt.timedelta(i) for i in range(1, PAST_DAYS + 1)]
    return {str(d): m for d in days if (m := measured(history / f"{d}.jsonl"))}


def main():
    now = dt.datetime.now(ZH)
    history = DATA / ".history"
    record(now, history)
    skip = special_days(SPECIAL.read_text()) if SPECIAL.exists() else set()
    spans = periods(PERIODS.read_text()) if PERIODS.exists() else []
    closed = closures.load()
    days, full = load(history, now.date(), skip, closed), load_full(history, now.date(), skip, closed)
    out = {"generated": now.isoformat(), "slot": SLOT, "spaces": build(days, now.date(), full, spans),
           "ahead": build_ahead(days, now.date(), full, spans),
           "periods": [{"from": str(first), "to": str(last), "kind": kind} for first, last, kind in spans],
           "today": measured(history / f"{now.date()}.jsonl"), "past": past_days(history, now.date())}
    tmp = DATA / "forecast.json.tmp"
    tmp.write_text(json.dumps(out, separators=(",", ":")))
    tmp.replace(DATA / "forecast.json")


if __name__ == "__main__":
    main()
