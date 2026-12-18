#!/usr/bin/env bash
# Runs on Robert's Air every 30 seconds (launchd, installed by scripts/install-land-watcher.sh).
# If the cloud session left a branch name in .land-request, land it: npm run land does the review, ship,
# merge wait and deploy, so every Keel gate still applies. Nothing here touches Keel, hooks or git config.
# State for the session to read: .land-status ("running <branch>", "done <branch>", "failed <branch> <exit>"), land-auto.log.
set -u
repo="${TAPLINE_REPO:?TAPLINE_REPO not set}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
req="$repo/.land-request"
[ -f "$req" ] || exit 0
lock=/tmp/tapline-land.lock
# A lock holds the process id of its owner; one left by a dead run is cleared, a live one is respected.
if ! mkdir "$lock" 2>/dev/null; then
  old=$(cat "$lock/pid" 2>/dev/null || true)
  if [ -n "$old" ] && kill -0 "$old" 2>/dev/null; then exit 0; fi
  rm -rf "$lock"; mkdir "$lock" 2>/dev/null || exit 0
fi
echo $$ > "$lock/pid"
trap 'rm -rf "$lock"' EXIT
cd "$repo" || exit 1
read -r branch sha _ < "$req"
rm -f "$req"
log="$repo/land-auto.log"
status="$repo/.land-status"
: > "$log"
fail() { echo "failed $branch $1" > "$status"; echo "LAND FAILED: $2" >> "$log"; exit 1; }
case "$branch" in ''|main|-*) fail 2 "bad branch name";; esac
[[ "$branch" =~ ^[A-Za-z0-9._/-]+$ ]] || fail 2 "bad branch name"
[[ "${sha:-}" =~ ^[0-9a-f]{40}$ ]] || fail 2 "request needs: <branch> <40-char commit sha>"
echo "running $branch" > "$status"
(
  echo "== $(date '+%F %T') landing $branch"
  # Same guards as land.sh, before anything changes: clean tree, no other session in this folder.
  [ -z "$(git status --porcelain)" ] || { echo "Uncommitted changes here; not touching the folder."; exit 10; }
  # Fail closed: if the session check itself cannot run, treat the folder as busy.
  sessions=$(node .keel/bin/keel.mjs sessions 2>&1) || { echo "Could not check for other sessions; not touching the folder."; exit 10; }
  if printf '%s' "$sessions" | grep -qi "other session"; then echo "Another session is using this folder."; exit 10; fi
  git fetch -q origin || exit 11
  git ls-remote --exit-code --heads origin "$branch" >/dev/null || { echo "branch not on origin"; exit 12; }
  git fetch -q origin main || exit 11
  # Land exactly the commit that was requested: if the branch moved since, stop (land.sh checks the pin again).
  [ "$(git rev-parse "origin/$branch")" = "$sha" ] || { echo "origin/$branch is not at the requested commit; request again."; exit 12; }
  base=$(git merge-base origin/main "$sha") || exit 13
  # The agent never lands a change to the landing machinery, dependencies, Keel's gates or workflows: those need a person at the Air.
  # Keel's own record files (review record, findings ledger, lessons, decisions) are allowed.
  if git diff --name-only "$base" "$sha" | grep -vE '^\.keel/(review-attestation\.json|findings-ledger\.jsonl|lessons\.md|decisions\.md)$' \
     | grep -qE '^(package(-lock)?\.json|\.npmrc|\.yarnrc|scripts/(land|install-land|land-watcher)[^/]*|\.keel/|\.claude/|\.github/workflows/)'; then
    echo "Branch changes the landing scripts, dependencies, Keel's gates or workflows; land it by hand."; exit 15; fi
  # Move to the branch without discarding anything. A local copy may hold only Keel's review records from an earlier blocked run.
  if git show-ref --verify --quiet "refs/heads/$branch"; then
    git switch -q "$branch" || exit 13
    if git log "origin/$branch..HEAD" --name-only --format= | grep -vE '^$' | grep -qvE '^\.keel/(review-attestation\.json|findings-ledger\.jsonl)$'; then
      echo "Local $branch has commits not on origin that are not review records; not overwriting."; exit 13; fi
    git rebase -q "$sha" || { git rebase --abort 2>/dev/null; exit 13; }
  else
    git switch -q -c "$branch" --track "origin/$branch" || exit 13
    git reset -q --hard "$sha" || exit 13
  fi
  export LAND_PIN_SHA="$sha"
  npm run land
) >> "$log" 2>&1
code=$?
if [ "$code" = 0 ]; then echo "done $branch" > "$status"; else echo "failed $branch $code" > "$status"; fi
echo "LAND EXIT $code" >> "$log"
