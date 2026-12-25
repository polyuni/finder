#!/bin/sh
# What a push to main did on GitHub: get it and publish it. Changes in deploy/ still need scripts/update.sh.
set -eu
cd "$(dirname "$0")/.."
git pull -q --ff-only
[ "$(cat _site/.version 2>/dev/null)" = "$(git rev-parse HEAD)" ] || bash deploy/build.sh
