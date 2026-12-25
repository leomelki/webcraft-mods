#!/usr/bin/env bash
# Run in a fresh directory containing only the generated site.
set -euo pipefail
remote=$1
source_commit=$2
git init -q -b discover
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git remote add origin "$remote"
previous=$(git ls-remote --heads origin refs/heads/discover)
if [[ -n "$previous" ]]; then
    git fetch --depth=1 --filter=blob:none origin refs/heads/discover
    git update-ref HEAD FETCH_HEAD
    git read-tree HEAD
fi
# Retain immutable assets for cached indexes and open dialogs. Only the index moves.
git add --ignore-removal -- .
if git diff --cached --quiet; then exit 0; fi
git commit -qm "Publish Discover from $source_commit"
git push origin HEAD:refs/heads/discover
