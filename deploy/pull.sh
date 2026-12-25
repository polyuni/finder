#!/bin/sh
# What a push to main did on GitHub: get it and publish it. Changes in deploy/ still need scripts/update.sh.
set -eu
cd "$(dirname "$0")/.."
git pull -q --ff-only
# the tour's pictures come without a change on main (tour-pictures.yml). No branch or no answer: nothing new
pictures=$(git ls-remote origin refs/heads/tour-pictures | cut -f1)
if [ "$(cat _site/.version 2>/dev/null)" != "$(git rev-parse HEAD)" ]; then
  bash deploy/build.sh
elif [ -n "$pictures" ] && [ "$(cat _site/.pictures 2>/dev/null)" != "$pictures" ]; then
  bash deploy/build.sh
fi
