#!/usr/bin/env bash
# One command from a finished branch to the live site: review, ship, wait for keel-ship to merge, deploy, verify.
# Run on Robert's Mac (needs Claude Code signed in for the review, and firebase login for the deploy): npm run land
set -euo pipefail
cd "$(dirname "$0")/.."
export npm_config_cache=/tmp/npx-tapline
branch=$(git branch --show-current)
[ "$branch" != main ] || { echo "Switch to the work branch first."; exit 1; }
# Only touch a folder nobody else is using: no other session working here, nothing uncommitted.
if [ -n "$(git status --porcelain)" ]; then echo "Uncommitted changes here. Commit or stash them first."; exit 1; fi
if node .keel/bin/keel.mjs sessions 2>/dev/null | grep -qi "other session"; then echo "Another session is using this folder. Land from your own worktree."; exit 1; fi
# A lock left by a git run that died would block the review's own commit; remove it only if no git is running and it is old.
if [ -f .git/index.lock ] && ! pgrep -x git >/dev/null && [ -n "$(find .git/index.lock -mmin +2 2>/dev/null)" ]; then rm -f .git/index.lock; fi
git fetch -q origin
# The Mac's copy can hold a review record the cloud session never saw; replay it on top of the pushed branch.
if [ -n "${LAND_PIN_SHA:-}" ]; then
  # Requested by the Air watcher: land exactly that commit, never whatever was pushed since.
  [ "$(git rev-parse "origin/$branch")" = "$LAND_PIN_SHA" ] || { echo "origin/$branch moved since it was requested; request again."; exit 1; }
  git rebase -q "$LAND_PIN_SHA"
else
  git pull --rebase -q origin "$branch"
fi
# A change to the database rules or their tests runs the rules tests in the emulator first, and the rules go live with the site.
rules_changed=0
if ! git diff --quiet origin/main...HEAD -- firestore.rules tests/rules; then
  if ! git diff --quiet origin/main...HEAD -- firestore.rules; then rules_changed=1; fi
  echo "Rules or their tests changed: running the rules tests in the emulator."
  npm run test:rules
fi
node .keel/bin/keel.mjs review
node .keel/bin/keel.mjs ship
changed=$(git diff --name-only "$(git merge-base origin/main HEAD)" HEAD | tr '\n' ' ')
echo "Waiting for keel-ship to merge $branch (up to 30 minutes)..."
for _ in $(seq 1 60); do
  # ls-remote exits 2 only when the branch is really gone; any other failure (network, auth) is "don't know yet", never "merged".
  rc=0; git ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1 || rc=$?
  if [ "$rc" = 2 ]; then
    git fetch -q origin main || { sleep 30; continue; }
    # keel-ship may squash, so compare content: every file this branch changed must now read the same on main.
    if [ -z "$changed" ] || git diff --quiet HEAD origin/main -- $changed; then merged=1; break; fi
    echo "Branch $branch is gone from origin but its commit is not on main: closed without merging?"; exit 4
  fi
  sleep 30
done
[ "${merged:-}" = 1 ] || { echo "Not merged yet: keel-ship holds it. Read the comment on the pull request, then run npm run land again."; exit 2; }
# keel-ship merged and deleted the branch; the tree was clean at the start, so it is safe to move to main.
[ -z "$(git status --porcelain)" ] || { echo "Uncommitted changes appeared; not switching branches."; exit 1; }
git switch main
git pull -q --ff-only origin main
npm run build
# firebase-tools is installed once in ~/.tapline-tools, so a deploy does not download it each time (that took 5 to 15 minutes); npx is the fallback.
fb="$HOME/.tapline-tools/node_modules/.bin/firebase"
[ -x "$fb" ] || fb="npx -y firebase-tools"
if [ "$rules_changed" = 1 ]; then
  $fb deploy --only firestore:rules,hosting
else
  $fb deploy --only hosting
fi
# Keel has no deploy checks configured for this project, so look at the live site here and record what was seen.
url=https://tapline.brassandember.com
code=$(curl -s -o /dev/null -w '%{http_code}' "$url/")
sw_csp=$(curl -sI "$url/sw.js" | tr -d '\r' | grep -i '^content-security-policy' || true)
[ "$code" = 200 ] || { echo "Live page answered $code, not 200."; exit 3; }
# Look only at the connect-src part of the policy, not the whole header.
connect=$(printf '%s' "$sw_csp" | tr ';' '\n' | grep -i 'connect-src' || true)
case "$connect" in *imagery.oregonexplorer.info*) ;; *) echo "Live service worker policy lacks the imagery host."; exit 3;; esac
node .keel/bin/keel.mjs verify-deploy --note "$url answered 200; sw.js policy allows the imagery host (connect-src)"
echo "Live: $url"
