"""Closures and holidays that come by themselves: nobody has to look at them or write a line.

    python3 scripts/auto_closures.py           what fetch_live.sh runs every time; the lists are read once a day at most
    python3 scripts/auto_closures.py --show    reads the lists now and prints what they close in the next 12 months. Changes nothing
    python3 scripts/auto_closures.py --uzh     on a PC: puts what UZH's page says now into uzh_holidays.txt, and says what changed

It reads the lists of draft_closures.py (SOURCES) and writes to site/data, which the data branch keeps:

  closures_auto.txt    the lines, in the form of closures.txt, with src=auto. fetch_live.sh puts them under the lines written by hand,
                       which count before them. Days that are over stay in it for as long as the averages need them (closures.KEEP)
  closures_auto.json   {"v", "tried": the day the lists were last asked for, "sources": {key: {"name", "read": day of the last good
                       reading, "lines", "problem": null or why the last reading didn't count, "since": first day with a problem,
                       "odd": true if the page answered but can't be right}}, "notes": [half days and new words], "hour": when UZH was last asked,
                       "open_anyway": [mensas that stay open although their university is closed, and why]}

A list that doesn't answer, looks different or says something odd (see odd_in) keeps its last good lines. health.py tells the owner.

UZH is special: its whole network doesn't answer GitHub's servers now and then, for minutes or hours. So its list is asked for again every
hour until it answers. Until then the newest of these counts: its last good lines, uzh_holidays.txt (see last_good) and the Internet
Archive's copy of the page, looked at once a day (see from_archive).
"""
import datetime as dt
import http.client
import json
import re
import sys
from zoneinfo import ZoneInfo

import closures
import draft_closures as lists

VERSION = 1
MANY = 40  # lines of one list for the days ahead (10 to 25 are usual); more are only possible if it had half as many before
AHEAD = dt.timedelta(days=400)  # further away nothing is taken over
UNREADABLE = (ValueError, KeyError, TypeError, AttributeError)  # it answered, but in another form
SILENT = (OSError, http.client.HTTPException)  # it didn't answer
UZH_FILE = closures.HERE / "uzh_holidays.txt"  # UZH's list as a PC read it last
READ = re.compile(r"^# read (\d{4}-\d\d-\d\d)$", re.M)  # in that file: the day


def tidy(text):
    """Somebody else's words for a log or a file: one short line"""
    return re.sub(r"[\x00-\x1f\x7f]", " ", lists.tidy(text))[:160]


def days_of(lines):
    """The closed days of lines, as lines_of() takes them"""
    found = closures.read("\n".join(lines))[0]
    return [lists.Shut(c.who, c.note, c.first + i * lists.DAY, c.open) for c in found for i in range((c.last - c.first).days + 1)]


def is_known(who, known):
    return who in closures.GENERAL or not closures.who_wrong(who, known)


def odd_in(ahead, before, known, only=frozenset()):
    """[what can't be right in a reading], [the closed days that still can]: both for the days ahead. before: those of the last one.
    only: the places of a library, whose list may have nothing ahead for a while (in January, before the new one is out)"""
    if not ahead and (before or not only):
        return ["it only has days that are over"], []
    odd, fine = [], []
    for key in dict.fromkeys((s.who, s.name, s.open) for s in ahead):
        mine = [s for s in ahead if (s.who, s.name, s.open) == key]
        longest = max(lists.runs({s.day for s in mine}), key=len)
        if not is_known(key[0], known):
            odd.append(f"there is no place {tidy(key[0])}")
        elif only and key[0] not in only:
            odd.append(f"it can't close {tidy(key[0])}")
        elif len(longest) > lists.LONGEST:
            odd.append(f"{key[0]} would be closed for {len(longest)} days from {longest[0]}")
        else:
            fine += mine
    new, old = lists.lines_of(ahead), lists.lines_of(before)
    if len(new) > max(MANY, 2 * len(old)):
        return [*odd, f"{len(new)} lines, last time {len(old)}"], []
    was, now = ({(s.who, s.day) for s in x} for x in (before, ahead))
    if len(was & now) * 2 < len(was):
        odd.append(f"{len(was - now)} of {len(was)} closed days are gone")
    return odd, fine


def reading(source, old, now, known, get=lists.fetch):
    """What one list says today, as its new entry in the state, and its hints. old: its last entry"""
    had = days_of(old.get("lines", []))
    over = [s for s in had if now - closures.KEEP <= s.day < now]
    before = [s for s in had if s.day >= now]
    entry = {"name": source.name, "read": old.get("read"), "lines": lists.lines_of(over + before)}

    def failed(why, odd):
        return {**entry, "problem": why, "since": old.get("since") or str(now), "odd": odd}

    try:
        shut, hints = source.read(now, *(get(url) for url in source.urls))
    except SILENT as e:
        return failed(tidy(f"{type(e).__name__}: {e}"), False), []
    except UNREADABLE as e:
        return failed(tidy(f"{type(e).__name__}: {e}"), True), []
    until = now + AHEAD
    odd, fine = odd_in([s for s in shut if now <= s.day <= until], before, known, source.only)
    if odd and before:
        return failed("; ".join(odd), True), []
    entry["lines"] = lists.lines_of(over + fine)
    if odd:  # nothing better is known: what can be right counts
        return failed("; ".join(odd), True), []
    return {**entry, "read": str(now), "problem": None, "since": None, "odd": False}, [h for h in hints if now <= h.day <= until]


def is_silent(entry):
    """Didn't this list answer the last time?"""
    return bool(entry.get("problem")) and not entry["odd"]


def kept_uzh():
    """UZH's entry as uzh_holidays.txt has it: {"read", "lines"}, or {} without that file"""
    try:
        text = UZH_FILE.read_text(encoding="utf-8")
    except OSError:
        return {}
    read = READ.search(text)
    return {"read": read[1], "lines": [x for x in text.splitlines() if x and not x.startswith("#")]} if read else {}


def last_good(key, old):
    """The last entry of a list. For UZH with the days of uzh_holidays.txt, if that was read later"""
    kept = kept_uzh() if key == "uzh" else {}
    if not kept or kept["read"] <= (old.get("read") or ""):
        return old
    over = [s for s in days_of(old.get("lines", [])) if str(s.day) < kept["read"]]
    return {**old, "read": kept["read"], "lines": lists.lines_of(over + days_of(kept["lines"]))}


def from_archive(old, now, known):
    """UZH's entry and hints from the Internet Archive's copy of its page. None if that isn't newer than the last good lines (old), or
    can't be used"""
    try:
        taken, text = lists.archived(lists.UZH_URL)
    except (*SILENT, *UNREADABLE) as e:
        return print(f"closures, the Internet Archive's copy of UZH's list: {tidy(f'{type(e).__name__}: {e}')}")
    if str(taken) <= (old.get("read") or ""):
        return None
    entry, hints = reading(lists.SOURCES["uzh"], old, now, known, lambda url: text)
    return None if entry["problem"] else ({**entry, "read": str(taken)}, hints)


def note(hint):
    return f"{closures.day_text(hint.day)}, {hint.who}: {tidy(hint.words)}"


def update(state, now, known, get=lists.fetch):
    """The state after reading every list"""
    old, sources, hints = state.get("sources") or {}, {}, []
    for key, source in lists.SOURCES.items():
        before = last_good(key, old.get(key) or {})
        found = reading(source, before, now, known, get)
        if key == "uzh" and is_silent(found[0]):
            found = from_archive(before, now, known) or found
        sources[key] = found[0]
        hints += found[1]
    return {**state, "v": VERSION, "tried": str(now), "sources": sources, "notes": [note(h) for h in sorted(set(hints))]}


def ask_uzh_again(state, now, known, get=lambda url: lists.fetch(url, 0)):
    """The state after asking only for UZH's list, once"""
    entry, hints = reading(lists.SOURCES["uzh"], last_good("uzh", state["sources"]["uzh"]), now, known, get)
    return {**state, "sources": {**state["sources"], "uzh": entry}, "notes": state["notes"] + [note(h) for h in sorted(set(hints))]}


def text_of(state):
    """closures_auto.txt: every line with the list it comes from"""
    return "".join(f"{line}  # {s['name']}\n" for s in state["sources"].values() for line in s["lines"])


def open_anyway(menus, found, now):
    """[why a mensa stays open on a day its whole university is closed]: only a menu or hours published for that very day
    ("official" in menus.json) do that. The site goes by the same list."""
    out = []
    for key, m in (menus.get("mensas") or {}).items():
        for day in m.get("official") or []:
            c = closures.closure_on(found, dt.date.fromisoformat(day), closures.Place(key, m["building"], m["uni"]))
            if day < str(now) or not c or c.who not in closures.GENERAL:
                continue
            dishes = sum(d["m"] == key and d["date"] == day for d in menus["dishes"])
            why = f"{dishes} dish{'es' * (dishes > 1)} published" if dishes else f"official hours {m['days'].get(day)}, no menu"
            out.append(f"{m['name']}, {m['meal']} on {closures.day_text(dt.date.fromisoformat(day))}: {why} ({c.who} closed, {c.note or c.reason})")
    return out


def load(name, data):
    try:
        found = json.loads((data / name).read_text())
        return found if isinstance(found, dict) else {}
    except (OSError, ValueError):
        return {}


def save(name, text, data):
    tmp = data / f"{name}.tmp"
    tmp.write_text(text)
    tmp.replace(data / name)


def every_line(state):
    """All closures: those written by hand, then the automatic ones"""
    files = closures.read_files()
    special = "\n".join(x for x in files["special_days.txt"].splitlines() if closures.CLOSED_DAY.match(x))
    return [c for text in (special, files["closures.txt"], text_of(state)) for c in closures.read(text)[0]]


def report(state):
    """What the lists said, for the log of the run"""
    for s in state["sources"].values():
        print(f"closures, {s['name']}: {len(s['lines'])} lines, last read {s['read'] or 'never'}")
        if s["problem"]:
            print(f"::warning::closures, {s['name']}, the last good lines stay: {s['problem']}", file=sys.stderr)
    for n in state["notes"]:
        print(f"closures, no line for: {n}")


def show(now, known, get=lists.fetch):
    """What the lists close in the next 12 months, and what couldn't be read"""
    state = update({}, now, known, get)
    until = now + dt.timedelta(365)
    for s in state["sources"].values():
        lines = [line for line in s["lines"] if closures.read_line(line)[0].first <= until]
        where = ""
        if s["read"] not in (None, str(now)):  # only UZH's, when it doesn't answer
            where = f". It is from {f'scripts/{UZH_FILE.name}, read' if s['problem'] else 'the Internet Archive, a copy taken'} on {s['read']}"
        print(f"\n{s['name']}: {s['problem'] or f'{len(lines)} lines'}{where}\n" + "".join(f"  {line}\n" for line in lines), end="")
    print("\nNo line for:\n" + "".join(f"  {n}\n" for n in state["notes"]), end="")


def refresh(now, known, get=lists.fetch):
    """Reads UZH's page and puts its days into uzh_holidays.txt. Says what changed and what to do next"""
    old = kept_uzh()
    new = reading(lists.SOURCES["uzh"], old, now, known, get)[0]
    if new["problem"]:
        sys.exit(f"UZH's list can't be used, nothing was changed: {new['problem']}")
    was, lines = old.get("lines", []), new["lines"]
    last = closures.day_text(max(s.day for s in days_of(lines)))
    if lines == was:
        return print(f"Nothing new: UZH's page still has the same days, the last one is {last}. Nothing was changed.")
    text = UZH_FILE.read_text(encoding="utf-8") if old else f"# UZH's holidays: python3 scripts/auto_closures.py --uzh\n# read {now}\n"
    head = [READ.sub(f"# read {now}", x) for x in text.splitlines() if x.startswith("#")]
    UZH_FILE.write_bytes("".join(f"{x}\n" for x in head + lines).encode())
    print("What changed (- gone, + new):")
    print("".join(f"  - {x}\n" for x in was if x not in lines) + "".join(f"  + {x}\n" for x in lines if x not in was))
    print(f"scripts/{UZH_FILE.name} now goes until {last}. To put it on the site:\n  git add scripts/{UZH_FILE.name}\n"
          "  git commit -m \"UZH's holidays\"\n  git push")


def this_hour():
    return dt.datetime.now(ZoneInfo("Europe/Zurich")).hour


def main(data=closures.DATA, today=closures.today, hour=this_hour):
    now = today()
    if sys.argv[1:] in (["--show"], ["--uzh"]):
        return (show if sys.argv[1] == "--show" else refresh)(now, closures.names(data))
    state = load("closures_auto.json", data)
    new = None
    if state.get("v") != VERSION or state.get("tried") != str(now):
        new = update(state if state.get("v") == VERSION else {}, now, closures.names(data))
    elif is_silent(state["sources"].get("uzh") or {}) and state.get("hour") != hour():
        new = ask_uzh_again(state, now, closures.names(data))
    if new:
        state = {**new, "hour": hour()}
        report(state)
        save("closures_auto.txt", text_of(state), data)
        save("closures_auto.json", json.dumps(state, ensure_ascii=False, indent=1), data)
    stay = open_anyway(load("menus.json", data), every_line(state), now)
    for x in stay:
        if x not in (state.get("open_anyway") or []):
            print(f"closures, open anyway: {x}")
    if stay != state.get("open_anyway"):
        save("closures_auto.json", json.dumps({**state, "open_anyway": stay}, ensure_ascii=False, indent=1), data)


if __name__ == "__main__":
    main()
