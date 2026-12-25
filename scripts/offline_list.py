#!/usr/bin/env python3
"""The list of what the site keeps on a device for offline: offline.json, read by site/sw.js (README, "Offline mode").

    python3 scripts/offline_list.py _site           writes _site/offline.json, the last step before publishing
    python3 scripts/offline_list.py --stamp site    prints the version of the site, for the ?v= behind the addresses

Everything in the folder is on the list, unless it is in NOT_KEPT: so a new file can't be forgotten, only left out on purpose.
The version is made out of the files themselves, not out of the commit. So a commit that changes nothing in site/ makes no
device load anything again.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

# What isn't kept, by the start of its path. Each with a reason
NOT_KEPT = (
    "data/",            # the numbers: they have a copy of their own in sw.js, their names are found below
    "img/tour/",        # the tour's pictures: looked at once
    "admin/",           # the owner's pages
    "wifi-test.",       # measures the connection
    "buddy-setup.",     # the study buddy needs the internet
    "sw.js", "offline.json", "robots.txt",
    "icon-", "apple-touch-icon.png", "favicon.ico", "img/shortcuts/",  # asked for by the phone when the app is installed, not by the page
    ".",
)
# What comes after the code, the language and the data: big. js/offline/keep.js says which of it this person needs
LATER = ("vendor/three.min.js", "img/model/", "img/b/", "img/bd/", "img/c/", "img/cd/", "img/h/")
WORDS = re.compile(r"i18n/(?:privacy/)?([a-z]+)\.json$")
DATA = re.compile(r"""["'`](data/[\w.]+)["'`]""")
STAMP = re.compile(r'data-stamp="\?v=([\w-]+)"')


def files_of(site):
    paths = (p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file())
    return sorted(p for p in paths if not p.endswith(".tmp") and "/." not in p)


def digest(data):
    return hashlib.sha256(data).hexdigest()[:16]


def version(site):
    """Seven letters that change with any file but the data and the tour's pictures (each of those has the name of its content)."""
    whole = hashlib.sha256()
    for path in files_of(site):
        if not path.startswith(("data/", "img/tour/", "offline.json", ".")):
            whole.update(f"{path} {digest((site / path).read_bytes())}\n".encode())
    return whole.hexdigest()[:7]


def make_list(site):
    kept = [p for p in files_of(site) if not p.startswith(NOT_KEPT)]
    words, first, later, data = {}, [], [], set()
    for path in kept:
        if language := WORDS.match(path):
            words.setdefault(language[1], []).append(path)
        elif path.startswith(LATER):
            later.append(path)
        else:
            first.append(path)
        if path.endswith(".js") and not path.startswith(("js/test/", "vendor/", "img/")):
            data.update(DATA.findall((site / path).read_text()))
    if (site / "data").is_dir() and any((site / "data").iterdir()):
        data = {p for p in data if (site / p).exists()}
    stamp = STAMP.search((site / "index.html").read_text())
    return {
        "v": stamp[1] if stamp else version(site),
        "stamp": f"?v={stamp[1]}" if stamp else "",
        "first": first, "words": words, "later": later, "data": sorted(data),
        # what is in each: a file of another version, or one that broke off, isn't taken for it. And how big it is
        "files": {p: [digest(body := (site / p).read_bytes()), len(body)] for p in kept},
    }


def main():
    if sys.argv[1:2] == ["--stamp"]:
        print(version(Path(sys.argv[2])))
        return
    site = Path(sys.argv[1])
    made = make_list(site)
    (site / "offline.json").write_text(json.dumps(made, separators=(",", ":")))
    size = sum(made["files"][p][1] for p in made["first"])
    print(f"offline.json: version {made['v']}, {len(made['files'])} files, the code {size / 1e6:.1f} MB, data: {len(made['data'])} files")


if __name__ == "__main__":
    main()
