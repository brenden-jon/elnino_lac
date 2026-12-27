#!/usr/bin/env bash
# Commit the generated data/ from a workflow run and push it, even if someone pushed to main while the run was going.
# On a clash the run's own data/ files win, then site.json is rebuilt from the latest raw/ files so curated edits are kept.
# Usage: scripts/commit_data.sh "commit message" [rebuild]
set -u
msg="$1"; rebuild="${2:-}"
git config user.name "feed-bot"
git config user.email "feed-bot@users.noreply.github.com"
git add data
git diff --cached --quiet && { echo "no data changes"; exit 0; }
git commit -q -m "$msg"
for i in 1 2 3 4; do
  git push -q && { echo "pushed"; exit 0; }
  echo "push rejected, merging latest main (try $i)"
  git fetch -q origin main
  if ! git rebase -q -X theirs origin/main; then
    git checkout --theirs -- data 2>/dev/null; git add data
    GIT_EDITOR=true git rebase --continue || { git rebase --abort; git reset -q --soft origin/main; git commit -q -m "$msg"; }
  fi
  if [ -n "$rebuild" ]; then
    python scripts/build_data.py && git add data && { git diff --cached --quiet || git commit -q -m "Rebuild site data after merge"; }
  fi
  sleep $((i * 5))
done
echo "could not push after 4 tries"; exit 1
