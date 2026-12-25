#!/bin/sh
# When the data was last updated, for the site ("Last update run", and its notice when that is long ago)
set -eu
cd "$(dirname "$0")/../site/data"
printf '{"at":"%s","run":0,"event":"timer"}\n' "$(date -Iseconds)" > status.json.tmp
mv status.json.tmp status.json
