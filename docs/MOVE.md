# Moving to an own server

From GitHub Pages (`https://polyuni.github.io/finder/`) to an own address, with `deploy/`. The old site stays online until the new one has passed every check, so the site is never down.

- **[owner]** marks what only the owner can do (accounts, passwords, DNS, the server). The rest can be prepared in pull requests.
- The two patches at the end fit the files as they were on 23 December 2026. If `git apply` says that one doesn't fit, nothing was changed: make that part by hand, or have the patch renewed.
- `finder.example.ch` stands for the new address. The commands for the repository use `$NEW`: run `NEW=finder.example.ch` first, with the real one. They need Linux or the server (GNU `sed`).
- It assumes an own machine with Ubuntu 24.04 and nothing on ports 80 and 443. If a Caddy container already holds them, skip step 7: the installer finds it.
- Folder, user and units keep their old name, `eth-room-finder`: the scripts check that path.

**The order:** prepare (1 to 3), set up the server next to the old site (4 to 9), check (10), tell people and switch (11 to 13), clean up (14 to 19).

## What runs where afterwards

| Today, in `.github/workflows/` | On the server |
|---|---|
| `update.yml`, live data every 10 minutes | `eth-room-finder-live`, every minute (menus, weather and samples keep their own pace in `fetch_live.sh`) |
| room bookings every 8 hours | `eth-room-finder-rooms`, 05:15, 13:15 and 21:15 |
| `status.json` | `deploy/status.sh`, after every live run |
| health check, and the email from the failed run | `eth-room-finder-health`, every 10 minutes; a failed job sends a push message (`eth-room-finder-alert@`, ntfy) |
| a push to `main` publishes, with the `?v=` stamps | `eth-room-finder-pull`, every 5 minutes: `git pull`, then `deploy/build.sh` into `_site/` |
| hiding `.history` and `.mtimes` | the Caddyfile answers 404 for hidden files |
| restore and save the `data` branch | not needed, the files stay on the disk; make a copy now and then (step 9) |
| add the tour's pictures for iPhones | `deploy/build.sh` too, from the `tour-pictures` branch; the pull job also notices a new set. Without them iPhones get the live tour |
| `check.yml`, `closure-issue.yml` | stay on GitHub; `closure-issue.yml` reads the list of places from the `data` branch, so keep that branch |

## Prepare

1. **The server files, as a pull request.** They change nothing on GitHub Pages. The patch is [below](#patch-1-server-files); the second command fills in the sync service's address and the hashes of the inline scripts.
   ```bash
   sed -n '/^```diff server/,/^```$/p' docs/MOVE.md | sed '1d;$d' | git apply
   sed -i "/Content-Security-Policy/{s#HASHES#$(python3 -I deploy/csp.py site | paste -sd' ')#; s#SYNC_URL#$(sed -nE 's/^export const SYNC_URL = "([^"]+)".*/\1/p' site/sync.js)#}" deploy/docker-web/Caddyfile
   ```
   Worked: `grep Content-Security deploy/docker-web/Caddyfile` shows six `sha256-…` and an address ending in `workers.dev`, and `git diff --summary` lists `mode change` for `scripts/*.sh`. (The installer makes these scripts executable. If git doesn't know that, the first `git pull` that touches one of them stops.) Commit and merge.

   From then on: whoever changes an inline `<script>` or `on…="…"` in the pages also puts the new hash from `python3 -I deploy/csp.py site` into the Caddyfile. `deploy/build.sh` stops if one is missing. A new host for pictures goes into `img-src` and on `site/privacy.html`; if `site/sw.js` keeps its photos (`PHOTO_SITES`), into `connect-src` too. A new address the page reads data from (like `api.sharedmobility.ch` for the shared bikes) goes into `connect-src`.

2. **The sync service accepts both addresses.**
   ```bash
   sed -i "s#^const ORIGINS = \[\"https://polyuni.github.io\"\]#const ORIGINS = [\"https://polyuni.github.io\", \"https://$NEW\"]#" sync/worker.js
   node scripts/test_buddy.mjs
   ```
   Merge. **[owner]** In the Cloudflare dashboard open the Worker → **Edit code**, replace everything with `sync/worker.js`, **Deploy**. Worked, for both addresses:
   ```bash
   sync=$(sed -nE 's/^export const SYNC_URL = "([^"]+)".*/\1/p' site/sync.js)
   for o in https://polyuni.github.io https://$NEW; do curl -s -o /dev/null -D - -H "Origin: $o" "$sync/ratings" | grep -i allow-origin; done
   ```

3. **[owner] DNS.** An A record (and AAAA, if the server has IPv6) for the new address, pointing to the server. At Cloudflare: "DNS only", otherwise Cloudflare sees every visitor and the privacy page must say so. Worked: `dig +short finder.example.ch` shows the server's address.

## Set up the server

All of this is **[owner]**, over SSH as a normal user with `sudo`.

4. **Packages and time zone.** Ports 80 and 443 must be open in the hoster's firewall.
   ```bash
   sudo apt-get update && sudo apt-get install -y git curl docker.io docker-compose-v2
   sudo timedatectl set-timezone Europe/Zurich
   ```
   Worked: `docker compose version` answers, and `python3 --version` says 3.11 or newer.

5. **The code.** As the same normal user, because the pull job runs as whoever owns this folder.
   ```bash
   sudo mkdir -p /opt/eth-room-finder && sudo chown "$USER": /opt/eth-room-finder
   git clone https://github.com/polyuni/finder.git /opt/eth-room-finder
   ```

6. **The data so far**, before the installer runs: it gives the files to the user `roomfinder`, and the first job already adds to them.
   ```bash
   cd /opt/eth-room-finder && mkdir -p site/data
   git fetch --depth=1 origin data && git archive FETCH_HEAD | tar -x -C site/data
   (cd site/data && while read -r t f; do [ -e "$f" ] && touch -d "@$t" "$f"; done < .mtimes)
   ```
   Worked: `ls site/data/.history | wc -l` shows the number of days, and `ls -l site/data` times from the last run, not from now.

7. **The front Caddy**, which holds ports 80 and 443 and gets the certificate. The installer adds the site to its Caddyfile.
   ```bash
   sudo mkdir -p /opt/proxy && cd /opt/proxy
   printf '{\n\tgrace_period 10s\n}\n' | sudo tee Caddyfile
   sudo tee compose.yml <<'EOF'
   services:
     caddy:
       image: caddy:2-alpine
       container_name: front-caddy
       restart: unless-stopped
       ports: ["80:80", "443:443", "443:443/udp"]
       volumes:
         - ./Caddyfile:/etc/caddy/Caddyfile
         - data:/data
       logging: {options: {max-size: 1m, max-file: "1"}}
   volumes:
     data:
   EOF
   sudo docker compose up -d
   ```
   Worked: `sudo docker ps` shows `front-caddy` as "Up".

8. **Install.**
   ```bash
   sudo bash /opt/eth-room-finder/deploy/install.sh finder.example.ch
   ```
   Worked: it says "Added the site block for finder.example.ch", `https://finder.example.ch` opens, and `systemctl list-timers 'eth-room-finder-*'` lists four timers.

9. **Secrets, alerts, copies.**
   - `sudo nano /etc/eth-room-finder.env`: a long random name after `NTFY_TOPIC=` (whoever knows it can read the messages; subscribe to it in the ntfy app), and a new line `CRAFTPLACES_DIPS=polyterrasse=<key>,hoenggerberg=<key>,irchel=<key>`. GitHub never shows a saved secret again, so take the keys from where you got them. Without the line the food trucks come from the public pages. Never put these into the repository.
   - Test the alert: `sudo systemctl start eth-room-finder-alert@test.service`. The phone shows "test failed" (at most one an hour).
   - If the whole server stops, nothing on it can send a message. At cron-job.org, add a job `GET https://finder.example.ch/data/status.json` every 10 minutes with "notify on failure".
   - The history is only on this disk now. From your computer, now and then: `ssh SERVER 'tar -C /opt/eth-room-finder/site/data -cz .' > finder-data.tgz`

## Check the new address

10. Both sites run now, and only you know the new address. Leave it for a few days.
    - **Every job:** `for j in live rooms health pull; do sudo systemctl start eth-room-finder-$j.service && echo "$j ok"; done` (the rooms take about 4 minutes), then `systemctl --failed` lists none of them. The health job fails on purpose once when something is old: `journalctl -u eth-room-finder-health -n 20` says what.
    - **Pages:** Home, Study places, Classrooms, Mensa, Trends, Prediction, Settings, `/privacy.html`, `/wifi-test.html` (shows your IP address) and `/admin/closure.html`, on a phone and a computer, light and dark. The map at Zentrum, Hönggerberg and Irchel. Dish photos and the photos and logos of the food trucks show.
    - **No blocked parts:** in the browser's console (F12) nothing about "Content Security Policy".
    - **Sync and ratings:** make a sync code on the old site, type it in on the new one, save a place, see it on the old one. Rate a dish and take the rating back.
    - **Data age:** Settings, About: "Last update run" is a minute or two old. After a night, Trends has the new day.
    - **Certificate:** `curl -sI https://finder.example.ch | head -1` says `200`, and `http://` leads to `https://`.
    - **Hidden files:** both answer `404`:
      ```bash
      for f in data/.mtimes .version; do curl -s -o /dev/null -w '%{http_code}\n' https://finder.example.ch/$f; done
      ```
    - **Unchanged data isn't sent again:** answers `304` (run it on the server; again, if a new count came in between).
      ```bash
      f=https://finder.example.ch/data/rooms.json
      tag=$(curl -sI --compressed $f | tr -d '\r' | sed -n 's/^etag: //Ip'); curl -s -o /dev/null -w '%{http_code}\n' --compressed -H "If-None-Match: $tag" $f
      ```
    - **A change arrives:** merge something small, and it is on the new address within 5 minutes.

## Tell people, then switch

Browsers keep what a site saved per address. On the new address everybody starts empty: saved places, hearts and stars come along **only with a sync code**. Settings, the profile and the offline copy never do, and an app on the home screen keeps opening the old address.

11. **Two weeks or more before**, a line on the old site only. In `site/app.js`, above `// TEST MODE: what its panel` (once test mode is out: above `loadRatings().then`), with the real address and day:
    ```js
      if (location.hostname === "polyuni.github.io") $("#main").insertAdjacentHTML("beforebegin", `<div class="wrap" style="padding:16px 0 48px"><p class="fnote">This site moves to <a style="color:var(--link);text-decoration:underline" href="https://finder.example.ch/">finder.example.ch</a> on 1 February. Saved places, hearts and stars come along only with a sync code: make one in Settings before that day.</p></div>`);
    ```
    Worked: the line stands under the picture on every page except the map. After the switch nobody can make a code on the old address any more.

12. **The switch, as a pull request.** [The second patch](#patch-2-the-switch) stops `update.yml` from publishing on every push, adds a page and a workflow for the old address, and corrects the privacy and Wi-Fi test pages.
    ```bash
    sed -n '/^```diff switch/,/^```$/p' docs/MOVE.md | sed '1d;$d' | git apply
    sed -i "s#finder\.example\.ch#$NEW#g" deploy/old-address/index.html
    sed -i "s#https://polyuni\.github\.io/finder/#https://$NEW/#g" site/index.html scripts/fetch_menus.py scripts/fetch_foodtrucks.py README.md docs/TESTING.md sync/worker.js scripts/test_dashboard.mjs
    ```
    By hand: in `site/privacy.html` replace `HOSTER, COUNTRY`, and the date after "Last changed"; delete the line from step 11. **[owner]** says whether a postal or email address has to stand under "Contact" too ([NIGHT.md](NIGHT.md), "Before release"). Then `npm test`.
    Worked: `git grep -n "polyuni\.github\.io"` lists only `sync/worker.js` (`ORIGINS`), tests in `scripts/`, a comment in `site/privacy.js`, this file and the notes in `docs/NIGHT*.md`.

13. **[owner] The day itself**, in this order:
    1. cron-job.org: switch off the jobs "Live data" and "Room bookings". Otherwise the next run puts the old site back.
    2. Merge the pull request of step 12. The new address has it within 5 minutes; the old one doesn't change.
    3. GitHub → Actions → **Old address** → Run workflow.
    4. Deploy the Worker again as in step 2: its check of every 10 minutes (Uptime on the [dashboard](../README.md#dashboard)) then looks at the new address.

    Worked: `https://polyuni.github.io/finder/#map` leads to the map on the new address. In a browser with a sync code the old page stays and shows the code instead. Try it on a phone that had the old site.

### The way back

- **Before step 13** nothing has changed for visitors.
- **After it, back to the old site:** Actions → **Update data and publish** → Run workflow with "rooms" ticked, then switch the two cron-job.org jobs on again. The old address has the full site again in about 5 minutes. Put the push trigger back into `update.yml` (`push:` and `branches: [main]` below `on:`).
- **Its history** has a gap from the switch on. To fill it, put the server's data on the `data` branch before that run. On the server:
  ```bash
  rm -rf /tmp/back && mkdir /tmp/back && cd /tmp/back && tar -C /opt/eth-room-finder/site/data --exclude='*.tmp' -c . | tar -x
  find . -type f ! -name .mtimes -printf '%T@ %P\n' > /tmp/mtimes && mv /tmp/mtimes .mtimes
  git init -q -b data && git add -A && git -c user.name=polyuni -c user.email=polyuni@users.noreply.github.com commit -qm data
  git push -f https://github.com/polyuni/finder.git data   # [owner] asks for a GitHub login
  ```
- **One bad change on the server:** revert it on `main`. Faster: `sudo systemctl stop eth-room-finder-pull.timer`, then `cd /opt/eth-room-finder && git checkout <commit> && bash deploy/build.sh`; later `git checkout main` and start the timer again.

## Clean up

Only once the new address has run well for a week or two. Steps 14 to 16 are one pull request each.

14. **Test mode out.** The list is "Removing it" in [TESTING.md](TESTING.md). On top of it:
    - `deploy/build.sh`: `sed -i '/# TEST MODE/,+2d' deploy/build.sh` (the same lines as in `update.yml`).
    - Mentions the list doesn't name: the links to `docs/TESTING.md` in `README.md` ("Map" under "The app", and "Study buddy") and in line 1 of `site/seasons.js`; `test_testmode.mjs` in `.github/workflows/check.yml` and in a comment of `scripts/test_tour.mjs`.

    Worked: `npm test` and `bash deploy/build.sh` pass, the `grep` at the end of that list finds only `docs/NIGHT*.md`, this file and the comment "without test mode" in `scripts/test_tour.mjs`, and `https://finder.example.ch/?test=1` shows the normal site.

15. **Into the search engines.** `noindex` is in five pages; leave out the last three if they should stay unlisted. Keep the file `robots.txt`, `scripts/test_tour.mjs` opens it.
    ```bash
    sed -i '/<meta name="robots"/d' site/index.html site/privacy.html site/buddy-setup.html site/wifi-test.html site/admin/closure.html
    printf 'User-agent: *\nDisallow:\n' > site/robots.txt
    ```
    `site/admin/dashboard.html` (only for you), `api/templates/stats.html` (behind a password) and `deploy/old-address/index.html` keep theirs. Worked: `curl -s https://finder.example.ch/ | grep -c noindex` says 0.

16. **README.** Delete "and keep the site out of search engines" ("What I changed") and the line "The site is hidden from search engines …"; make "Deploy" the way the site runs, and "Hosting on GitHub Pages" the old one.

17. **[owner] The GitHub token.** Nothing else uses it (holidays come with the data update; if there still is a job "Closure drafts" at cron-job.org, delete it). Revoke the old token (GitHub → Settings → Developer settings → Fine-grained tokens), and delete the two switched-off jobs and the secret `CRAFTPLACES_DIPS` (repository → Settings → Secrets and variables → Actions). Keep the job from step 9.

18. **[owner] GitHub Pages off**, much later: with it the page that leads to the new address goes too. A semester is a good time. Repository → Settings → Pages → Unpublish site.

19. **After that,** nobody comes from the old address any more, and the quick way back is gone:
    ```bash
    sed -i "s#\"https://polyuni.github.io\", ##" sync/worker.js
    sed -i "s#https://polyuni\.github\.io#https://$NEW#g; s#http://polyuni\.github\.io#http://$NEW#g" scripts/test_buddy.mjs scripts/test_places.mjs scripts/test_feedback.mjs scripts/test_dashboard.mjs scripts/test_login.mjs
    sed -i 's#read(".github/workflows/update.yml")#read("deploy/build.sh")#' scripts/test_logic.mjs
    git rm -r .github/workflows/update.yml .github/workflows/old-address.yml deploy/old-address
    npm test && for t in buddy places feedback dashboard login; do node scripts/test_$t.mjs; done
    ```
    Merge, and **[owner]** deploy the Worker again as in step 2.

## Patch 1: server files

`HASHES` and `SYNC_URL` in the Caddyfile are filled in by step 1.

```diff server
diff --git a/.gitignore b/.gitignore
index 459aaf6..c4f13be 100644
--- a/.gitignore
+++ b/.gitignore
@@ -5,3 +5,4 @@ site/data/
 deploy/docker-web/stats-users.caddy
 deploy/docker-web/.env
 __pycache__/
+/_site/
diff --git a/README.md b/README.md
index 08057e8..e707233 100644
--- a/README.md
+++ b/README.md
@@ -276,7 +276,7 @@ This is how the original site ran on its creator's server. It isn't used here, b
 2. **Clone and install:**
    ```bash
    sudo mkdir -p /opt/eth-room-finder && sudo chown "$USER": /opt/eth-room-finder
-   git clone https://github.com/bquozon/ETH-room-finder.git /opt/eth-room-finder
+   git clone https://github.com/polyuni/finder.git /opt/eth-room-finder
    sudo bash /opt/eth-room-finder/deploy/install.sh rooms.example.ch
    ```
 
diff --git a/deploy/build.sh b/deploy/build.sh
new file mode 100644
index 0000000..529bba8
--- /dev/null
+++ b/deploy/build.sh
@@ -0,0 +1,36 @@
+#!/bin/bash
+# The site as visitors get it: site/ without its data, into _site/, every code file stamped with its version (?v=).
+# The offline copy (site/sw.js) needs the stamps, or it mixes a new page with old code. The sed lines are those of
+# "Build the site" in .github/workflows/update.yml. Run by install.sh and by eth-room-finder-pull, as the clone's owner.
+set -euo pipefail
+cd "$(dirname "$0")/.."
+v=$(python3 -I scripts/offline_list.py --stamp site)
+new=$(mktemp -d)
+trap 'rm -rf "$new"' EXIT
+rsync -a --exclude=/data --exclude='*.tmp' site/ "$new/"
+chmod 755 "$new"
+(
+  cd "$new"
+  sed -i -E "s#(href|src)=\"((\.\./)?(style\.css|css/tokens\.css|legacy\.css|js/start\.js|map\.js|closure\.css|closure\.js|dashboard\.css|dashboard\.js|buddy\.css|buddy-setup\.js|privacy\.css|privacy\.js))\"#\1=\"\2?v=$v\"#g" ./*.html admin/*.html
+  sed -i -E "s#from \"(\.\.?/[a-z0-9./-]+\.js)\"#from \"\1?v=$v\"#g" ./*.js js/map/*.js js/buddy/*.js js/outdoor/*.js js/tour/*.js js/*.js js/places/*.js js/feedback/*.js js/hits/*.js js/login/*.js js/timetable/*.js js/dayplan/*.js js/offline/*.js admin/*.js
+  sed -i -E "s#(rel=\"modulepreload\" href=\"[a-z0-9./-]+\.js)\"#\1?v=$v\"#g" index.html
+  sed -i -E "s#\"\.\./app\.js\"#\"../app.js?v=$v\"#" js/start.js
+  sed -i -E "s#data-stamp=\"\"#data-stamp=\"?v=$v\"#" index.html privacy.html
+  sed -i -E "s#\"\./(map3d|tour)\.js\"#\"./\1.js?v=$v\"#g" app.js
+  sed -i -E "s#\"\./js/buddy/main\.js\"#\"./js/buddy/main.js?v=$v\"#" buddy.js
+  sed -i -E "s#\"\./js/(outdoor|places|feedback|login|timetable|dayplan)/main\.js\"#\"./js/\1/main.js?v=$v\"#" app.js
+  sed -i -E "s#\"\./(js/tour/[a-z]+\.js)\"#\"./\1?v=$v\"#g" app.js tour.js
+  # TEST MODE: remove before release (docs/TESTING.md)
+  sed -i -E "s#src=\"js/test/load\.js\"#src=\"js/test/load.js?v=$v\"#" index.html buddy-setup.html privacy.html
+  sed -i -E "s#from \"(\.\.?/[a-z0-9./-]+\.js)\"#from \"\1?v=$v\"#g" js/test/*.js
+)
+# last, once every file is as it will be: the list of what a device keeps for offline (site/sw.js)
+python3 -I scripts/offline_list.py "$new"
+# an inline script the Caddyfile doesn't allow would silently not run: stop, and the site stays as it was
+python3 -I deploy/csp.py "$new" | while read -r hash; do
+  grep -qF -- "$hash" deploy/docker-web/Caddyfile || { echo "Not in deploy/docker-web/Caddyfile: $hash" >&2; exit 1; }
+done
+git rev-parse HEAD > "$new/.version"
+mkdir -p _site/data # the live data is mounted here (compose.yml)
+rsync -a --checksum --delete --delay-updates --exclude=/data "$new/" _site/
+echo "built $v"
diff --git a/deploy/csp.py b/deploy/csp.py
new file mode 100644
index 0000000..575d7d9
--- /dev/null
+++ b/deploy/csp.py
@@ -0,0 +1,15 @@
+"""The hashes that script-src in deploy/docker-web/Caddyfile needs: one line for each inline script in the pages and each
+on…="…" in the code. Usage: python3 -I deploy/csp.py site"""
+import base64
+import hashlib
+import re
+import sys
+from pathlib import Path
+
+site = Path(sys.argv[1])
+pages = [f.read_text() for f in sorted(site.rglob("*.html"))]
+code = [f.read_text() for f in sorted(site.rglob("*.js")) if "vendor" not in f.parts]
+inline = [s for page in pages for s in re.findall(r"<script>(.*?)</script>", page, re.S)]
+inline += [s for text in pages + code for s in re.findall(r'<[a-z][^<>]*\son[a-z]+="([^"]+)"', text)]
+for script in dict.fromkeys(inline):
+    print(f"'sha256-{base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()}'")
diff --git a/deploy/docker-web/Caddyfile b/deploy/docker-web/Caddyfile
index a9e00bb..2229d8d 100644
--- a/deploy/docker-web/Caddyfile
+++ b/deploy/docker-web/Caddyfile
@@ -41,9 +41,9 @@
 		root * /srv
 		# everything is small: re-check on every visit so a deploy or new data shows immediately
 		header Cache-Control "no-cache"
-		# connect-src: (the old 2D map that loaded OpenFreeMap tiles is gone)
+		# script-src: the hashes are deploy/csp.py's; img-src: menus.json, foodtrucks.json (and scripts/truck_info.json), spaces.json, site/photos.js; connect-src: SYNC_URL in site/sync.js, PHOTO_SITES in site/sw.js, the shared bikes in site/js/outdoor/sharing.js
 		header {
-			Content-Security-Policy "default-src 'self'; img-src 'self' https://ethz.ch data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://tiles.openfreemap.org"
+			Content-Security-Policy "default-src 'self'; img-src 'self' data: https://ethz.ch https://idapps.ethz.ch https://app.food2050.ch https://storage.googleapis.com https://www.food-trucks-deutschland.de https://s3.eu-central-1.amazonaws.com; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-hashes' HASHES; connect-src 'self' SYNC_URL https://api.sharedmobility.ch https://ethz.ch https://idapps.ethz.ch https://app.food2050.ch https://storage.googleapis.com https://www.food-trucks-deutschland.de https://s3.eu-central-1.amazonaws.com"
 			X-Content-Type-Options nosniff
 			Referrer-Policy strict-origin-when-cross-origin
 			X-Frame-Options SAMEORIGIN
diff --git a/deploy/docker-web/compose.yml b/deploy/docker-web/compose.yml
index aa34804..7015030 100644
--- a/deploy/docker-web/compose.yml
+++ b/deploy/docker-web/compose.yml
@@ -10,7 +10,8 @@ services:
     restart: unless-stopped
     volumes:
       - ./:/etc/caddy:ro          # whole folder: Caddyfile + stats-users.caddy, updates seen on reload
-      - ${SITE_DIR}:/srv:ro       # the timers keep site/data fresh
+      - ${SITE_DIR}:/srv:ro       # built from site/ by deploy/build.sh
+      - ${APP_DIR}/site/data:/srv/data:ro   # the timers keep it fresh
     networks: [proxy]
 
   # Anonymous visit statistics (api/), reached through eth-room-finder-web at /api/
diff --git a/deploy/install.sh b/deploy/install.sh
index f92a7f8..bd7534f 100644
--- a/deploy/install.sh
+++ b/deploy/install.sh
@@ -1,7 +1,7 @@
 #!/usr/bin/env bash
 # Install or update PolyUni Room Finder on a Debian/Ubuntu VPS. Same layout as Poly+Uni Agenda.
 #
-#   git clone https://github.com/bquozon/ETH-room-finder.git /opt/eth-room-finder
+#   git clone https://github.com/polyuni/finder.git /opt/eth-room-finder
 #   sudo bash /opt/eth-room-finder/deploy/install.sh rooms.example.ch    # first time: the site's address
 #   /opt/eth-room-finder/scripts/update.sh                               # later: git pull + re-run this
 #
@@ -20,13 +20,13 @@ DIR="$APP/deploy/docker-web"
 
 [[ $EUID -eq 0 ]] || { echo "Please run with sudo."; exit 1; }
 [[ "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" == "$APP" ]] \
-  || { echo "Clone the repo to $APP first:  git clone https://github.com/bquozon/ETH-room-finder.git $APP"; exit 1; }
+  || { echo "Clone the repo to $APP first:  git clone https://github.com/polyuni/finder.git $APP"; exit 1; }
 
 say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
 
 say "System packages"
 apt-get update -qq
-DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 curl >/dev/null
+DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 curl git rsync tzdata >/dev/null
 
 say "Service user '$SVC_USER'"
 id -u "$SVC_USER" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$SVC_USER"
@@ -53,6 +53,10 @@ python3 -I -m py_compile "$APP/scripts/scrape_rooms.py"
 python3 -I "$APP/scripts/test_stats.py" >/dev/null
 if command -v node >/dev/null; then node "$APP/scripts/test_logic.mjs" >/dev/null; fi
 
+say "Build the site"
+OWNER=$(stat -c %U "$APP")   # who cloned it: builds and pulls
+runuser -u "$OWNER" -- bash "$APP/deploy/build.sh"
+
 say "Scheduled jobs"
 if crontab -u "${SUDO_USER:-root}" -l 2>/dev/null | grep -q 'eth-room-finder/scripts'; then
   echo "  Note: ${SUDO_USER:-root}'s crontab still runs eth-room-finder scripts. Remove those lines (crontab -e); the timers replace them."
@@ -61,8 +65,9 @@ fi
 systemctl disable --now eth-room-finder-stats.timer >/dev/null 2>&1 || true
 rm -rf /etc/systemd/system/eth-room-finder-stats.* /var/log/eth-room-finder "$STATS_DIR/index.html"
 cp "$APP"/deploy/systemd/eth-room-finder-* /etc/systemd/system/
+sed -i "s/^User=CLONE_OWNER$/User=$OWNER/" /etc/systemd/system/eth-room-finder-pull.service
 systemctl daemon-reload
-systemctl enable --now eth-room-finder-live.timer eth-room-finder-rooms.timer >/dev/null
+systemctl enable --now eth-room-finder-{live,rooms,health,pull}.timer >/dev/null
 
 # ------------------------------------------------------------------ web server
 compose() {  # docker compose v2, or the old docker-compose v1
@@ -91,7 +96,7 @@ setup_docker() {
   cat > "$DIR/.env" <<EOF
 DOMAIN=$DOMAIN
 PROXY_NETWORK=$net
-SITE_DIR=$APP/site
+SITE_DIR=$APP/_site
 APP_DIR=$APP
 RF_UID=$(id -u "$SVC_USER")
 RF_GID=$(id -g "$SVC_USER")
diff --git a/deploy/pull.sh b/deploy/pull.sh
new file mode 100644
index 0000000..dac7381
--- /dev/null
+++ b/deploy/pull.sh
@@ -0,0 +1,6 @@
+#!/bin/sh
+# What a push to main did on GitHub: get it and publish it. Changes in deploy/ still need scripts/update.sh.
+set -eu
+cd "$(dirname "$0")/.."
+git pull -q --ff-only
+[ "$(cat _site/.version 2>/dev/null)" = "$(git rev-parse HEAD)" ] || bash deploy/build.sh
diff --git a/deploy/status.sh b/deploy/status.sh
new file mode 100644
index 0000000..438829f
--- /dev/null
+++ b/deploy/status.sh
@@ -0,0 +1,6 @@
+#!/bin/sh
+# When the data was last updated, for the site ("Last update run", and its notice when that is long ago)
+set -eu
+cd "$(dirname "$0")/../site/data"
+printf '{"at":"%s","run":0,"event":"timer"}\n' "$(date -Iseconds)" > status.json.tmp
+mv status.json.tmp status.json
diff --git a/deploy/systemd/eth-room-finder-health.service b/deploy/systemd/eth-room-finder-health.service
new file mode 100644
index 0000000..02b09bb
--- /dev/null
+++ b/deploy/systemd/eth-room-finder-health.service
@@ -0,0 +1,17 @@
+[Unit]
+Description=PolyUni Room Finder: is every part of the data fresh?
+OnFailure=eth-room-finder-alert@%n.service
+
+[Service]
+Type=oneshot
+User=roomfinder
+Group=roomfinder
+Environment=TZ=Europe/Zurich
+# writes site/data/health.json; exits 1 for a new problem and once a day while it lasts, which sends the alert
+ExecStart=/usr/bin/python3 -I /opt/eth-room-finder/scripts/health.py
+TimeoutStartSec=1min
+NoNewPrivileges=true
+ProtectSystem=strict
+ProtectHome=true
+PrivateTmp=true
+ReadWritePaths=/opt/eth-room-finder/site/data
diff --git a/deploy/systemd/eth-room-finder-health.timer b/deploy/systemd/eth-room-finder-health.timer
new file mode 100644
index 0000000..8fd5841
--- /dev/null
+++ b/deploy/systemd/eth-room-finder-health.timer
@@ -0,0 +1,8 @@
+[Unit]
+Description=PolyUni Room Finder: health check every 10 minutes
+
+[Timer]
+OnCalendar=*:05/10
+
+[Install]
+WantedBy=timers.target
diff --git a/deploy/systemd/eth-room-finder-live.service b/deploy/systemd/eth-room-finder-live.service
index 992f952..0e13b84 100644
--- a/deploy/systemd/eth-room-finder-live.service
+++ b/deploy/systemd/eth-room-finder-live.service
@@ -8,8 +8,15 @@ OnFailure=eth-room-finder-alert@%n.service
 Type=oneshot
 User=roomfinder
 Group=roomfinder
+Environment=TZ=Europe/Zurich
+# CRAFTPLACES_DIPS (food trucks); the other settings in there are not for this job
+EnvironmentFile=-/etc/eth-room-finder.env
+UnsetEnvironment=STATS_PASSWORD NTFY_TOPIC
 ExecStart=/opt/eth-room-finder/scripts/fetch_live.sh
-TimeoutStartSec=2min
+# also after a failed run, as on GitHub
+ExecStopPost=/bin/sh /opt/eth-room-finder/deploy/status.sh
+# every 3 hours it loads the menus too, up to a few hundred pages
+TimeoutStartSec=10min
 # hardening: the job can only write the site's data folder
 NoNewPrivileges=true
 ProtectSystem=strict
diff --git a/deploy/systemd/eth-room-finder-pull.service b/deploy/systemd/eth-room-finder-pull.service
new file mode 100644
index 0000000..ec3d215
--- /dev/null
+++ b/deploy/systemd/eth-room-finder-pull.service
@@ -0,0 +1,18 @@
+[Unit]
+Description=PolyUni Room Finder: publish what was merged to main
+After=network-online.target
+Wants=network-online.target
+OnFailure=eth-room-finder-alert@%n.service
+
+[Service]
+Type=oneshot
+# install.sh writes the clone's owner here
+User=CLONE_OWNER
+Environment=GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0
+ExecStart=/bin/sh /opt/eth-room-finder/deploy/pull.sh
+TimeoutStartSec=5min
+NoNewPrivileges=true
+ProtectSystem=strict
+ProtectHome=true
+PrivateTmp=true
+ReadWritePaths=/opt/eth-room-finder
diff --git a/deploy/systemd/eth-room-finder-pull.timer b/deploy/systemd/eth-room-finder-pull.timer
new file mode 100644
index 0000000..ca3d18a
--- /dev/null
+++ b/deploy/systemd/eth-room-finder-pull.timer
@@ -0,0 +1,8 @@
+[Unit]
+Description=PolyUni Room Finder: look for changes on main every 5 minutes
+
+[Timer]
+OnCalendar=*:02/5
+
+[Install]
+WantedBy=timers.target
diff --git a/deploy/systemd/eth-room-finder-rooms.service b/deploy/systemd/eth-room-finder-rooms.service
index 4feeb4a..f62d544 100644
--- a/deploy/systemd/eth-room-finder-rooms.service
+++ b/deploy/systemd/eth-room-finder-rooms.service
@@ -8,7 +8,7 @@ OnFailure=eth-room-finder-alert@%n.service
 Type=oneshot
 User=roomfinder
 Group=roomfinder
-Environment=PYTHONUNBUFFERED=1
+Environment=PYTHONUNBUFFERED=1 TZ=Europe/Zurich
 ExecStart=/usr/bin/python3 -I /opt/eth-room-finder/scripts/scrape_rooms.py
 TimeoutStartSec=20min
 Nice=10
diff --git a/deploy/systemd/eth-room-finder-rooms.timer b/deploy/systemd/eth-room-finder-rooms.timer
index 6babc58..8138be6 100644
--- a/deploy/systemd/eth-room-finder-rooms.timer
+++ b/deploy/systemd/eth-room-finder-rooms.timer
@@ -1,8 +1,8 @@
 [Unit]
-Description=PolyUni Room Finder: room bookings twice a day
+Description=PolyUni Room Finder: room bookings every 8 hours
 
 [Timer]
-OnCalendar=*-*-* 05,12:15:00
+OnCalendar=*-*-* 05,13,21:15:00
 RandomizedDelaySec=300
 Persistent=true
 
diff --git a/scripts/closure_pr.sh b/scripts/closure_pr.sh
old mode 100644
new mode 100755
diff --git a/scripts/fetch_live.sh b/scripts/fetch_live.sh
old mode 100644
new mode 100755
diff --git a/scripts/update.sh b/scripts/update.sh
old mode 100644
new mode 100755
diff --git a/scripts/wifi_probe.sh b/scripts/wifi_probe.sh
old mode 100644
new mode 100755
```

## Patch 2: the switch

```diff switch
diff --git a/.github/workflows/old-address.yml b/.github/workflows/old-address.yml
new file mode 100644
index 0000000..7f0b877
--- /dev/null
+++ b/.github/workflows/old-address.yml
@@ -0,0 +1,32 @@
+# The old address on GitHub Pages only says where the site is now (deploy/old-address/). Started by hand, once.
+name: Old address
+
+on:
+  workflow_dispatch:
+
+permissions:
+  contents: read
+  pages: write
+  id-token: write
+
+concurrency:
+  group: update # not at the same time as "Update data and publish"
+  cancel-in-progress: false
+
+jobs:
+  publish:
+    runs-on: ubuntu-latest
+    timeout-minutes: 10
+    environment:
+      name: github-pages
+      url: ${{ steps.deploy.outputs.page_url }}
+    steps:
+      - uses: actions/checkout@v5
+      # GitHub Pages shows 404.html for every other old address: privacy.html, admin/closure.html, …
+      - run: cp deploy/old-address/index.html deploy/old-address/404.html
+      - uses: actions/configure-pages@v5
+      - uses: actions/upload-pages-artifact@v4
+        with:
+          path: deploy/old-address
+      - id: deploy
+        uses: actions/deploy-pages@v4
diff --git a/.github/workflows/update.yml b/.github/workflows/update.yml
index 526da0f..b785211 100644
--- a/.github/workflows/update.yml
+++ b/.github/workflows/update.yml
@@ -12,8 +12,6 @@
 name: Update data and publish
 
 on:
-  push:
-    branches: [main]
   workflow_dispatch:
     inputs:
       rooms:
diff --git a/deploy/old-address/index.html b/deploy/old-address/index.html
new file mode 100644
index 0000000..cfad93b
--- /dev/null
+++ b/deploy/old-address/index.html
@@ -0,0 +1,31 @@
+<!DOCTYPE html>
+<html lang="en">
+<head>
+<meta charset="utf-8">
+<meta name="viewport" content="width=device-width, initial-scale=1">
+<meta name="robots" content="noindex">
+<title>PolyUni Room Finder has moved</title>
+<link rel="canonical" href="https://finder.example.ch/">
+<style>:root{color-scheme:light dark}body{font:1.1rem/1.5 system-ui,sans-serif;max-width:32rem;margin:12vh auto;padding:0 1rem}</style>
+</head>
+<body>
+<h1>PolyUni Room Finder has moved</h1>
+<p>The new address is <a id="to" href="https://finder.example.ch/">finder.example.ch</a>.</p>
+<p id="sync" hidden>Your sync code is <b id="code"></b>. Type it in under Settings on the new address, and your saved places, hearts and stars are back.</p>
+<p>Is it on your home screen? Remove it there and add it again from the new address.</p>
+<script>
+const rest = location.pathname.replace(/^\/finder\/?/, "").replace(/^index\.html$/, "");
+const to = `https://finder.example.ch/${rest}${location.search}${location.hash}`;
+document.getElementById("to").href = to;
+let code = "";
+try { code = JSON.parse(localStorage.getItem("syncCode")) || ""; } catch { /* nothing kept here */ }
+document.getElementById("code").textContent = code;
+document.getElementById("sync").hidden = !code;
+(async () => {
+  // the offline copy of the old site goes; saved places stay in this browser
+  try { await (await navigator.serviceWorker?.getRegistration())?.unregister(); for (const name of await caches.keys()) if (name.startsWith("rf-")) await caches.delete(name); } catch { /* none */ }
+  if (!code) location.replace(to);
+})();
+</script>
+</body>
+</html>
diff --git a/site/privacy.html b/site/privacy.html
index d195185..dddf76a 100644
--- a/site/privacy.html
+++ b/site/privacy.html
@@ -162,7 +162,7 @@ setLook();
     <h2>Servers your browser asks</h2>
     <p>Each of them sees your IP address, which browser you use, and usually that the request comes from this site. What they keep of it is up to them.</p>
     <dl class="prvhosts">
-      <dt>GitHub</dt><dd>The site itself with its map, menus and numbers, on every visit and every minute while it is open. GitHub says that it logs and stores the IP address of visitors for security. <a href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages" target="_blank" rel="noopener">About GitHub Pages</a>, <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener">GitHub’s privacy statement</a></dd>
+      <dt>This site’s own server</dt><dd>The site itself with its map, menus and numbers, on every visit and every minute while it is open. It runs on a rented machine at HOSTER, COUNTRY. It keeps no list of visits. Only when something fails, the error can stay in its log for a while, with the IP address.</dd>
       <dt>Cloudflare</dt><dd>The sync service: everyone’s average ratings and today’s reports, on every visit, also of this page, every 10 minutes while the site is open and when you open a place, and what you sync, rate or report<span data-login hidden>, your login</span><span data-feedback hidden>, and the messages you write</span><span data-hits hidden>, and once per visit what is counted</span>. <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">Cloudflare’s privacy policy</a></dd>
       <dt>ETH Zurich</dt><dd>Photos of study places and dishes <span>ethz.ch, idapps.ethz.ch</span></dd>
       <dt>FOOD2050</dt><dd>Photos of dishes at UZH’s mensas, in a small size <span>app.food2050.ch</span></dd>
@@ -175,7 +175,7 @@ setLook();
 
   <section class="panel">
     <h2>The Wi-Fi test page</h2>
-    <p>A separate page for a technical test, wifi-test.html. Nothing on the site links to it. When it is opened, it asks the service api.ipify.org for your public IP address and shows it to you. If you save a sample, this address, the room you typed, the time and the kind of connection are kept in your browser, until you tap “Clear” there or delete everything here.</p>
+    <p>A separate page for a technical test, wifi-test.html. Nothing on the site links to it. When it is opened, it asks this site’s own server for your public IP address and shows it to you; the server doesn’t keep it. If you save a sample, this address, the room you typed, the time and the kind of connection are kept in your browser, until you tap “Clear” there or delete everything here.</p>
   </section>
 
   <section class="panel" id="contact">
diff --git a/site/wifi-test.html b/site/wifi-test.html
index 42af99a..2be4560 100644
--- a/site/wifi-test.html
+++ b/site/wifi-test.html
@@ -25,7 +25,7 @@ table{width:100%;border-collapse:collapse;font-size:13px} td,th{text-align:left;
 <body>
 <main>
   <h1>Wi-Fi room test</h1>
-  <p>Records what this browser can see of the network in each room, then checks whether it is enough to tell rooms apart. Samples stay in this browser. To find out your public IP address, the page asks another service, api.ipify.org, which sees it that way.</p>
+  <p>Records what this browser can see of the network in each room, then checks whether it is enough to tell rooms apart. Samples stay in this browser. To find out your public IP address, the page asks this site’s server, which sees it that way and doesn’t keep it.</p>
 
   <div class="box"><pre id="now">Probing…</pre></div>
 
```
