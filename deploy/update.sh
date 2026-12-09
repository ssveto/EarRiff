#!/usr/bin/env bash
# Update the piano.remi.ba checkout and rebuild. Run as the earriff user:
#   sudo -u earriff /usr/local/bin/earriff-deploy
set -euo pipefail

REPO="${EARRIF_REPO:-/srv/earriff/repo}"
BRANCH="${EARRIF_BRANCH:-main}"

cd "$REPO"

if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "error: $REPO has uncommitted changes; refusing to overwrite them." >&2
  echo "       commit, stash, or reset before deploying." >&2
  exit 1
fi

echo "==> fetching origin/$BRANCH"
git fetch --prune origin "$BRANCH"

echo "==> fast-forwarding"
git merge --ff-only "origin/$BRANCH"

echo "==> installing (npm ci)"
npm ci --no-audit --no-fund

echo "==> building (typecheck + vite)"
npm run build

echo "==> deployed $(git rev-parse --short HEAD) at $(date -Is)"
