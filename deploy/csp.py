"""The hashes that script-src in deploy/docker-web/Caddyfile needs: one line for each inline script in the pages and each
on…="…" in the code. Usage: python3 -I deploy/csp.py site"""
import base64
import hashlib
import re
import sys
from pathlib import Path

site = Path(sys.argv[1])
pages = [f.read_text() for f in sorted(site.rglob("*.html"))]
code = [f.read_text() for f in sorted(site.rglob("*.js")) if "vendor" not in f.parts]
inline = [s for page in pages for s in re.findall(r"<script>(.*?)</script>", page, re.S)]
inline += [s for text in pages + code for s in re.findall(r'<[a-z][^<>]*\son[a-z]+="([^"]+)"', text)]
for script in dict.fromkeys(inline):
    print(f"'sha256-{base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()}'")
