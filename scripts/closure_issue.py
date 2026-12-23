"""The closures in a GitHub issue, as lines for closures.txt. closure-issue.yml runs it for issues of the repository's owner,
usually made with site/admin/closure.html.

    ISSUE_NUMBER=5 ISSUE_BODY="..." python3 scripts/closure_issue.py

The issue is only data here: a line has to fit LINE and all the rules of closures.py, everything else in the text is ignored.
All lines fine: they are added to closures.txt, and the text of the pull request is printed, its title first. Otherwise nothing
is changed, the answer for the issue is printed (which line, and why), and it ends with 3.
"""
import os
import re
import sys

import closures

LINE = re.compile(r"[\w &'’(),.:+!?/=–-]{1,160}")  # letters of any language, digits and simple punctuation, on one line
MOST = 5  # lines in one issue
AGAIN = "\nPut it right in the text above, then take the label `closure` off and put it on again."


def lines_in(body):
    """The lines meant for closures.txt: all of the code blocks, or without a code block those that begin with a digit."""
    lines = [line.strip() for line in body.splitlines()]
    fences = [i for i, line in enumerate(lines) if line.startswith("```")]
    blocks = [line for a, b in zip(fences[::2], fences[1::2]) for line in lines[a + 1:b]]
    return [line for line in blocks if line] or [line for line in lines if line[:1].isdigit()]


def quoted(line):
    """A line to show in the answer: short, and nothing in it can do anything there."""
    return "`" + re.sub(r"[^\w &'’(),.:+!?/=–-]", "?", line[:160]) + "`"


def problems(lines, texts, known):
    """[(line, what is wrong with it)], with the lines added to what is in closures.txt already"""
    out = [(line, "only letters, digits and simple punctuation, at most 160 characters") for line in lines if not LINE.fullmatch(line)]
    if out:
        return out
    before = texts["closures.txt"].splitlines()
    now = {**texts, "closures.txt": "\n".join(before + lines)}
    for problem in closures.check(now, known, closures.today())[0]:
        where, _, what = problem.partition(": ")
        name, _, n = where.partition(":")
        new = int(n) - len(before) - 1
        if name == "closures.txt" and new >= 0:
            out.append((lines[new], what))
        elif "the same as closures.txt" in what:  # one of the new lines, seen from the other file
            out.append((lines[int(what.rpartition(":")[2]) - len(before) - 1], f"it is in {name} already"))
    return out


def span(c):
    first, last = (f"{d.day} {d:%b}" for d in (c.first, c.last))
    return f"{c.who}, {first}" + (f" to {last}" if last != first else "")


def main():
    number = int(os.environ["ISSUE_NUMBER"])
    lines, texts = lines_in(os.environ.get("ISSUE_BODY") or ""), closures.read_files()
    if not lines or len(lines) > MOST:
        print(f"There is no closure in this issue. It needs a line like\n\n```\n2026-12-24 2027-01-03 HG reason=holiday Christmas\n```\n{AGAIN}"
              if not lines else f"These are {len(lines)} lines, at most {MOST} are possible in one issue.\n{AGAIN}")
        sys.exit(3)
    wrong = problems(lines, texts, closures.names())
    if wrong:
        print("Not added, because of this:\n\n" + "".join(f"- {quoted(line)}: {what}\n" for line, what in wrong) + AGAIN)
        sys.exit(3)
    closures.add(lines)
    found = [closures.read_line(line)[0] for line in lines]
    more = f" and {len(found) - 1} more" if found[1:] else ""
    print(f"Closure: {span(found[0])}{more}\n\nAdds to `scripts/closures.txt`:\n\n```\n" + "\n".join(lines) + f"\n```\n\nCloses #{number}")


if __name__ == "__main__":
    main()
