"""python3 scripts/test_closure_workflows.py: from an issue to a pull request with closures.

GitHub can't be asked here, so the real shell lines of closure-issue.yml run in a copy of the repository, with
a second copy as "origin" and a small stand-in for the gh command."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import closure_issue as issue  # noqa: E402

LINE = "2027-02-01 2027-02-05 HG reason=renovation reopen=08:00-20:00 src=poster New floor"
BODY = f"Add this to `scripts/closures.txt`:\r\n\r\n```\r\n{LINE}\r\n```\r\n\r\nHG, Main building\r\n"

# What counts as a line: what is in the code blocks, else what begins with a digit
assert issue.lines_in(BODY) == [LINE]
assert issue.lines_in(f"Hello,\n{LINE}\n  2027-05-17 UZH Whit Monday  \nBye") == [LINE, "2027-05-17 UZH Whit Monday"]
assert issue.lines_in("```\none\n\ntwo\n```\n2027 text\n```\nthree\n```") == ["one", "two", "three"]
assert issue.lines_in("") == issue.lines_in("no line\n```") == []

# Every line the form makes gets through, for every study place there may be
for fields, line in json.loads((HERE / "closure_cases.json").read_text())["form"]:
    known = issue.closures.Names(issue.closures.buildings(), {fields["who"], "HGH30.1"})
    assert issue.problems(issue.lines_in(f"```\n{line}\n```"), {"closures.txt": ""}, known) == [], line

# what is wrong in the old lines doesn't stop a new one
old = {"closures.txt": "2027-05-17 UZH\n2027-03-01 HGG", "special_days.txt": "2027-05-17 UZH closed\n2027-05-18 UZH closed"}
known = issue.closures.Names({"HG"}, set())
assert issue.problems(["2027-02-01 HG"], old, known) == []
assert issue.problems(["2027-02-01 HG", "2027-05-18 UZH"], old, known) == [("2027-05-18 UZH", "it is in special_days.txt already")]

GH = """#!/usr/bin/env python3
# Stands in for gh: remembers what it was asked to do, and answers like GitHub after --jq
import json, os, sys
from pathlib import Path
box, args = Path(os.environ["BOX"]), sys.argv[1:]
path = next(a for a in args if a.startswith("repos/"))
fields = dict(args[i + 1].split("=", 1) for i, a in enumerate(args) if a in ("-f", "-F"))
fields = {k: Path(v[1:]).read_text() if k == "body" else v for k, v in fields.items()}
with open(box / "calls", "a") as f:
    f.write(json.dumps([path, fields]) + "\\n")
pulls = json.loads((box / "pulls").read_text())
if "/pulls?state=open" in path:
    print("".join(u for u, p in pulls.items() if path.endswith(":" + p["head"]) and p["open"]))
elif path.endswith("/pulls"):
    if (box / "refuse").exists():
        print('{"message": "GitHub Actions is not permitted to create or approve pull requests."}')
        sys.exit("gh: GitHub Actions is not permitted to create or approve pull requests. (HTTP 403)")
    url = f"https://github.com/someone/finder/pull/{len(pulls) + 1}"
    pulls[url] = {**fields, "open": True}
    print(url)
elif "/pulls/" in path:
    next(p for u, p in pulls.items() if u.endswith(path[path.rindex("/"):])).update(fields)
(box / "pulls").write_text(json.dumps(pulls))
"""


def shell_lines(workflow, step):
    """The run: | block of one step, as it stands in the workflow"""
    lines = (ROOT / ".github" / "workflows" / workflow).read_text().split("\n")
    at = lines.index("        run: |", lines.index(f"      - name: {step}"))
    block = []
    for line in lines[at + 1:]:
        if line.strip() and not line.startswith(" " * 10):
            break
        block.append(line[10:])
    return "\n".join(block)


class Repo:
    """A copy of what the workflows need, on a new machine for every run, as on GitHub"""
    def __init__(self, tmp):
        self.tmp, self.origin, self.box = tmp, tmp / "origin.git", tmp / "box"
        first = tmp / "first"
        (first / "site").mkdir(parents=True)
        shutil.copytree(HERE, first / "scripts", ignore=shutil.ignore_patterns("__pycache__"))
        shutil.copy(ROOT / "site" / "logic.js", first / "site")
        (first / ".gitignore").write_text("site/data/\n__pycache__/\n")
        for name, text in (("closures", "# Closed places\n2026-12-22 2027-01-03 HGH30.1 reason=holiday Christmas"),
                           ("special_days", "2026-12-24 2027-01-03  ETH reason=holiday Christmas"), ("exam_hours", "# none")):
            (first / "scripts" / f"{name}.txt").write_text(text + "\n")
        self.box.mkdir()
        (self.box / "pulls").write_text("{}")
        (tmp / "bin").mkdir()
        (tmp / "bin" / "gh").write_text(GH)
        (tmp / "bin" / "gh").chmod(0o755)
        self.env = {"PATH": f"{tmp / 'bin'}:{os.environ['PATH']}", "HOME": str(tmp), "BOX": str(self.box), "RUNNER_TEMP": str(tmp / "runner"),
                    "GITHUB_REPOSITORY": "someone/finder", "GITHUB_REPOSITORY_OWNER": "someone", "GITHUB_STEP_SUMMARY": str(tmp / "summary"),
                    "GIT_CONFIG_NOSYSTEM": "1", "GH_TOKEN": "none"}
        self.git(first, "init", "-q", "-b", "main")
        self.commit(first, "First")
        self.git(tmp, "clone", "-q", "--bare", str(first), str(self.origin))
        self.main = self.rev("main")

    def git(self, folder, *args):
        return subprocess.run(["git", *args], cwd=folder, env=self.env, check=True, capture_output=True, text=True).stdout

    def commit(self, folder, message):
        self.git(folder, "add", "-A")
        self.git(folder, "-c", "user.name=someone", "-c", "user.email=someone@example.org", "commit", "-qm", message)

    def rev(self, branch):
        found = self.git(self.origin, "for-each-ref", "--format=%(objectname)", f"refs/heads/{branch}").strip()
        return found or None

    def run(self, workflow, step, **env):
        """One run of a workflow's step: (exit code, what it printed, the answers to issues)"""
        shutil.rmtree(self.tmp / "runner", ignore_errors=True)
        (self.tmp / "runner").mkdir()
        work = self.tmp / "runner" / "finder"
        self.git(self.tmp, "clone", "-q", "--depth=1", f"file://{self.origin}", str(work))
        (self.box / "calls").write_text("")
        r = subprocess.run(["bash", "-e", "-c", shell_lines(workflow, step)], cwd=work, env={**self.env, **env}, capture_output=True, text=True)
        calls = [json.loads(x) for x in (self.box / "calls").read_text().splitlines()]
        assert self.rev("main") == self.main, "main was changed"
        return r.returncode, r.stdout + r.stderr, [f["body"] for path, f in calls if path.endswith("/comments")]

    def issue(self, number, body):
        return self.run("closure-issue.yml", "Pull request and answer", ISSUE_NUMBER=str(number), ISSUE_BODY=body)

    def pulls(self):
        return json.loads((self.box / "pulls").read_text())

    def added(self, branch):
        """What a branch adds to main, the one commit it has, and by whom"""
        log = self.git(self.origin, "log", "--format=%an|%s", f"main..{branch}").splitlines()
        diff = self.git(self.origin, "diff", "main", branch).splitlines()
        files = [x for x in diff if x.startswith("+++")]
        assert files == ["+++ b/scripts/closures.txt"], files
        return log, [x[1:] for x in diff if x.startswith("+") and not x.startswith("+++")], [x for x in diff if x.startswith("-") and not x.startswith("---")]


with tempfile.TemporaryDirectory() as tmp:
    repo = Repo(Path(tmp))

    # An issue with a good line: one commit on its own branch, a pull request that closes the issue, an answer with its address
    code, said, answers = repo.issue(5, BODY)
    assert code == 0 and answers == ["The line is ready: https://github.com/someone/finder/pull/1. Merge it and the site shows the closure with its next update.\n"], (said, answers)
    assert repo.added("closure/issue-5") == (["github-actions[bot]|Closure: HG, 1 Feb to 5 Feb"], [LINE], [])
    pr = repo.pulls()["https://github.com/someone/finder/pull/1"]
    assert (pr["title"], pr["head"], pr["base"]) == ("Closure: HG, 1 Feb to 5 Feb", "closure/issue-5", "main") and LINE in pr["body"] and "Closes #5" in pr["body"], pr
    # the label starts it a second time: nothing happens, no second answer
    before = repo.rev("closure/issue-5")
    code, said, answers = repo.issue(5, BODY)
    assert code == 0 and not answers and repo.rev("closure/issue-5") == before and "same" in said, said
    # the issue was changed and the label put on again: the same pull request with the new line
    code, said, answers = repo.issue(5, BODY.replace("02-05", "02-12"))
    assert code == 0 and len(answers) == 1 and len(repo.pulls()) == 1, said
    assert repo.added("closure/issue-5") == (["github-actions[bot]|Closure: HG, 1 Feb to 12 Feb"], [LINE.replace("02-05", "02-12")], [])
    # another issue has its own branch
    code, said, answers = repo.issue(6, "2027-05-17 UZH reason=holiday Whit Monday\n2027-05-18 uzh:UB_Law Move")
    assert code == 0 and "pull/2" in answers[0] and repo.pulls()["https://github.com/someone/finder/pull/2"]["title"] == "Closure: UZH, 17 May and 1 more", said

    # Bad lines: the answer says which and why, and there is no branch
    evil = "2027-02-01 HG $(touch pwned) `touch pwned` ; touch pwned"
    bad = {"nothing here": "There is no closure in this issue", "": "There is no closure", "2027-02-30 2027-03-02 HG": "no such day", "2027-03-02 2027-02-01 HG": "the last day is before the first",
           "2027-02-01 HGG": "there is no place or building HGG", "2027-02-01 HG reson=exam": "there is no field reson=", "2027-02-01 HG reopen=20:00-08:00": "makes no sense",
           "2026-12-22 2027-01-03 HGH30.1 again": "the same as closures.txt:2", "2026-12-24 2027-01-03 ETH Christmas": "it is in special_days.txt already",
           f"{LINE}\n2027-02-01 HGG": "- `2027-02-01 HGG`: there is no", evil: "only letters", "2027-02-01 HG " + "x" * 200: "at most 160", "\n".join([LINE] * 6): "These are 6 lines",
           "```\n@someone <img src=x>\n```": "- `?someone ?img src=x?`: only letters", "1. February HG": "not a closure, it needs"}
    for body, why in bad.items():
        code, said, answers = repo.issue(7, body)
        assert code == 0 and len(answers) == 1 and why in answers[0], (body, answers, said)
        assert repo.rev("closure/issue-7") is None and not list(Path(tmp).rglob("pwned")), body

    # The repository doesn't let Actions open pull requests: the address that opens one by hand, once
    (repo.box / "refuse").touch()
    code, said, answers = repo.issue(8, BODY)
    assert code == 0 and "https://github.com/someone/finder/compare/main...closure/issue-8?expand=1" in answers[0] and "Settings > Actions" in answers[0], said
    assert repo.issue(8, BODY)[2] == [] and repo.rev("closure/issue-8")

print("closure workflows ok")
