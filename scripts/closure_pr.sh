#!/bin/sh
# Puts closures.txt, as it was just changed here, on a branch of its own and opens a pull request to main, or updates the one
# that is open. It never pushes to main. For closure-issue.yml and closure-drafts.yml; needs git, gh, GH_TOKEN and GITHUB_REPOSITORY.
#
#   sh scripts/closure_pr.sh <branch> <file with the text: its first line is the title>
#
# Prints one word and an address:
#   opened, updated   the pull request
#   same              nothing to do: these lines are there already, or somebody has changed the branch by hand
#   refused           the repository doesn't let Actions open pull requests: the branch is there, the address opens one by hand
set -eu
branch=$1 text=$2 repo=$GITHUB_REPOSITORY
case $branch in
  closures-draft | closure/issue-[0-9]*) ;;
  *) echo "not a branch for closures: $branch" >&2; exit 2 ;;
esac
bot="41898282+github-actions[bot]@users.noreply.github.com"
title=$(head -n 1 "$text")
body=$(mktemp)
trap 'rm -f "$body"' EXIT
tail -n +3 "$text" > "$body"

open=$(gh api "repos/$repo/pulls?state=open&head=${repo%%/*}:$branch" --jq '.[0].html_url // empty')
changed=1
if git fetch -q --depth=1 origin "refs/heads/$branch" 2>/dev/null; then
  if git diff --quiet FETCH_HEAD -- scripts/closures.txt; then changed=; fi
  # an open pull request that somebody works on stays as it is
  if [ -n "$open" ] && [ "$(git log -1 --format=%ae FETCH_HEAD)" != "$bot" ]; then changed=; fi
fi
if [ -n "$changed" ]; then
  git checkout -q -B "$branch"
  git add scripts/closures.txt
  git -c user.name="github-actions[bot]" -c user.email="$bot" commit -qF "$text"
  git push -qf origin "HEAD:refs/heads/$branch"
fi

if [ -n "$open" ]; then
  if [ -z "$changed" ]; then echo "same $open"; exit; fi
  gh api -X PATCH "repos/$repo/pulls/${open##*/}" -f title="$title" -F body=@"$body" --silent
  echo "updated $open"
elif url=$(gh api "repos/$repo/pulls" -f base=main -f head="$branch" -f title="$title" -F body=@"$body" --jq .html_url); then
  echo "opened $url"
else
  url="https://github.com/$repo/compare/main...$branch?expand=1"
  if [ -n "$changed" ]; then echo "refused $url"; else echo "same $url"; fi
fi
