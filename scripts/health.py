"""Health check, run by the GitHub workflow after the data is fetched: is every part of the data still fresh?

Writes site/data/health.json {"checked", "ok", "problems": ["…"], "since": first check with these problems or null,
"notified": last time an alert went out or null, "reminded": the last uzh_reminder that was sent, or null}; the site shows the problems
in the footer (and a warning when something is off), but not the reminder.
Exits 1 when an alert should go out: a problem that is new, or still there 24 hours after the last alert. The workflow
then fails its last step, and GitHub emails the account that started the run. One email, not one every 10 minutes.

What cannot be caught here: the outside timer (cron-job.org) stopping, since then nothing runs at all. The site covers
that: it warns when status.json, written by every run, gets old. cron-job.org can also email when its job fails.
"""
import datetime as dt
import json
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

ZH = ZoneInfo("Europe/Zurich")
DATA = Path(__file__).resolve().parent.parent / "site" / "data"
DAYTIME = range(8, 21)  # ETH and UZH counts are only checked between 8:00 and 21:00
REMIND = dt.timedelta(hours=24)
WEATHER_STALE = dt.timedelta(minutes=30)  # from then on the site doesn't show the weather any more
CLOSURES_UNREAD = dt.timedelta(days=3)  # holidays change rarely: a list that doesn't answer for a day or two is no problem
UZH_AHEAD = dt.timedelta(days=60)  # UZH's list doesn't answer, and its known days end this soon: time to read it on a PC


def age(when, now):
    return now - dt.datetime.fromisoformat(when).astimezone(ZH)


def ago(d):
    m = int(d.total_seconds() // 60)
    return f"{m} min" if m < 120 else f"{m // 60} h" if m < 48 * 60 else f"{m // 1440} days"


def closure_problems(now, state):
    """What is wrong with the lists of holidays (scripts/auto_closures.py). One that says something odd counts at once, one that
    doesn't answer after some days. The site goes on with the last good lines. UZH's silence is no problem, see uzh_reminder."""
    late = lambda day: now.date() - dt.date.fromisoformat(day) >= CLOSURES_UNREAD  # noqa: E731
    out = [f"The daily look for closures is stuck since {state['tried']}"] if late(state["tried"]) else []
    for key, s in state["sources"].items():
        if s["problem"] and (s["odd"] or (key != "uzh" and late(s["since"]))):
            out.append(f"{s['name']} (closures) is {'odd' if s['odd'] else 'not answering'} since {s['since']}, the last good lines stay: {s['problem']}")
    return out


def uzh_reminder(now, data=DATA):
    """What to run on a PC when GitHub can't read UZH's list for days and its known days end soon, or None. The same words until there
    are later days: main() sends them once"""
    try:
        uzh = json.loads((data / "closures_auto.json").read_text())["sources"]["uzh"]
    except (OSError, ValueError, KeyError):
        return None
    if not uzh["problem"] or uzh["odd"] or now.date() - dt.date.fromisoformat(uzh["since"]) < CLOSURES_UNREAD:
        return None
    last = max((line.split()[1] for line in uzh["lines"]), default=None)
    if last and dt.date.fromisoformat(last) - now.date() > UZH_AHEAD:
        return None
    return (f"UZH's holidays are {f'only known until {last}' if last else 'not known'}, and GitHub can't read UZH's page. "
            "On your PC, in the repository: git pull, then python3 scripts/auto_closures.py --uzh (it says what to do next)")


def problems(now, data=DATA):
    out = []

    def load(name):
        try:
            return json.loads((data / name).read_text())
        except (OSError, ValueError):
            out.append(f"{name} is missing or unreadable")
            return None

    day = now.weekday() < 5 and now.hour in DAYTIME
    avail = load("availability.json")
    if avail is not None:
        stamps = [a["attributes"].get("timestamp") for a in avail.get("data", []) if a.get("attributes", {}).get("timestamp")]
        if not stamps:
            out.append("ETH live occupancy has no readings")
        elif day and age(max(stamps), now) > dt.timedelta(minutes=45):
            out.append(f"ETH live occupancy is {ago(age(max(stamps), now))} old")
    uzh = load("uzh_spaces.json")
    if uzh is not None and day and age(uzh["generated"], now) > dt.timedelta(minutes=60):
        out.append(f"UZH library occupancy is {ago(age(uzh['generated'], now))} old")
    rooms = load("rooms.json")
    if rooms is not None and age(rooms["generated"], now) > dt.timedelta(hours=20):
        out.append(f"Room bookings are {ago(age(rooms['generated'], now))} old (they should update every 8 h)")
    if (data / "menus.json").exists():  # only once menus were fetched at all (scripts/fetch_menus.py)
        menus = load("menus.json")
        if menus is not None and age(menus["generated"], now) > dt.timedelta(hours=36):
            out.append(f"Mensa menus are {ago(age(menus['generated'], now))} old")
    if (data / "weather.json").exists():  # only once it was fetched at all (scripts/fetch_weather.py)
        weather = load("weather.json")
        if weather is not None and age(weather["generated"], now) > WEATHER_STALE:
            out.append(f"Weather is {ago(age(weather['generated'], now))} old")
    if (data / "closures_auto.json").exists():  # only once it ran at all
        closures = load("closures_auto.json")
        out += closure_problems(now, closures) if closures else []
    for name in ("forecast.json", "trends.json"):
        f = load(name)
        if f is not None and age(f["generated"], now) > dt.timedelta(minutes=40):
            out.append(f"{name} is {ago(age(f['generated'], now))} old")
    if day and now.hour >= 9 and not (data / ".history" / f"{now:%Y-%m-%d}.jsonl").exists():
        out.append("No occupancy saved today (the Trends tab and the forecast get no new data)")
    return out


def main(now=None, data=DATA):
    now = now or dt.datetime.now(ZH)
    try:
        old = json.loads((data / "health.json").read_text())
    except (OSError, ValueError):
        old = {}
    found = problems(now, data)
    since = notified = None
    alert = False
    if found:
        since = old.get("since") if old.get("problems") else None
        notified = old.get("notified")
        # a new kind of problem (not just a number that changed, like "40 min old" → "50 min old"), or a reminder
        kinds = lambda xs: {p.split(" is ")[0].split(" has ")[0] for p in xs}  # noqa: E731
        new = kinds(found) - kinds(old.get("problems") or [])
        if new or not notified or now - dt.datetime.fromisoformat(notified) > REMIND:
            alert, notified = True, now.isoformat()
        since = since or now.isoformat()
    reminder = uzh_reminder(now, data)
    alert = alert or bool(reminder and reminder != old.get("reminded"))
    out = {"checked": now.isoformat(), "ok": not found, "problems": found, "since": since, "notified": notified,
           "reminded": reminder or old.get("reminded")}
    (data / "health.json").write_text(json.dumps(out, ensure_ascii=False))
    for p in found + ([reminder] if reminder else []):
        print(f"::warning::{p}")
    print("all data fresh" if not found else f"{len(found)} problem(s), alert: {alert}")
    return 1 if alert else 0


if __name__ == "__main__":
    sys.exit(main())
