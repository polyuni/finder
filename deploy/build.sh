#!/bin/bash
# The site as visitors get it: site/ without its data, into _site/, every code file stamped with its version (?v=).
# The offline copy (site/sw.js) needs the stamps, or it mixes a new page with old code. The sed lines are those of
# "Build the site" in .github/workflows/update.yml. Run by install.sh and by eth-room-finder-pull, as the clone's owner.
set -euo pipefail
cd "$(dirname "$0")/.."
v=$(python3 -I scripts/offline_list.py --stamp site)
new=$(mktemp -d)
trap 'rm -rf "$new"' EXIT
rsync -a --exclude=/data --exclude=/img/tour --exclude='*.tmp' site/ "$new/"
chmod 755 "$new"
(
  cd "$new"
  sed -i -E "s#(href|src)=\"((\.\./)?(style\.css|css/tokens\.css|legacy\.css|js/start\.js|map\.js|closure\.css|closure\.js|dashboard\.css|dashboard\.js|buddy\.css|buddy-setup\.js|privacy\.css|privacy\.js))\"#\1=\"\2?v=$v\"#g" ./*.html admin/*.html
  sed -i -E "s#from \"(\.\.?/[a-z0-9./-]+\.js)\"#from \"\1?v=$v\"#g" ./*.js js/map/*.js js/buddy/*.js js/outdoor/*.js js/tour/*.js js/*.js js/places/*.js js/feedback/*.js js/hits/*.js js/login/*.js js/timetable/*.js js/dayplan/*.js js/offline/*.js admin/*.js
  sed -i -E "s#(rel=\"modulepreload\" href=\"[a-z0-9./-]+\.js)\"#\1?v=$v\"#g" index.html
  sed -i -E "s#\"\.\./app\.js\"#\"../app.js?v=$v\"#" js/start.js
  sed -i -E "s#data-stamp=\"\"#data-stamp=\"?v=$v\"#" index.html privacy.html
  sed -i -E "s#\"\./(map3d|tour)\.js\"#\"./\1.js?v=$v\"#g" app.js
  sed -i -E "s#\"\./js/buddy/main\.js\"#\"./js/buddy/main.js?v=$v\"#" buddy.js
  sed -i -E "s#\"\./js/(outdoor|places|feedback|login|timetable|dayplan)/main\.js\"#\"./js/\1/main.js?v=$v\"#" app.js
  sed -i -E "s#\"\./(js/tour/[a-z]+\.js)\"#\"./\1?v=$v\"#g" app.js tour.js
  # TEST MODE: remove before release (docs/TESTING.md)
  sed -i -E "s#src=\"js/test/load\.js\"#src=\"js/test/load.js?v=$v\"#" index.html buddy-setup.html privacy.html
  sed -i -E "s#from \"(\.\.?/[a-z0-9./-]+\.js)\"#from \"\1?v=$v\"#g" js/test/*.js
)
# last, once every file is as it will be: the list of what a device keeps for offline (site/sw.js)
python3 -I scripts/offline_list.py "$new"
# an inline script the Caddyfile doesn't allow would silently not run: stop, and the site stays as it was
python3 -I deploy/csp.py "$new" | while read -r hash; do
  grep -qF -- "$hash" deploy/docker-web/Caddyfile || { echo "Not in deploy/docker-web/Caddyfile: $hash" >&2; exit 1; }
done
git rev-parse HEAD > "$new/.version"
# the tour's pictures for iPhones, as in update.yml: from a branch of their own, all of them anew. .pictures says which set (pull.sh)
keep=()
if git fetch -q --depth=1 origin tour-pictures && mkdir -p "$new/img/tour" && git archive FETCH_HEAD | tar -x -C "$new/img/tour"; then
  rm -f "$new/img/tour/made.json"
  git rev-parse FETCH_HEAD > "$new/.pictures"
else
  echo "No new tour pictures: those already there stay, without any iPhones get the live tour"
  keep=(--exclude=/img/tour --exclude=/.pictures)
fi
mkdir -p _site/data # the live data is mounted here (compose.yml)
rsync -a --checksum --delete --delay-updates --exclude=/data "${keep[@]}" "$new/" _site/
echo "built $v"
