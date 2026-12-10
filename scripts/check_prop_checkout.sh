#!/usr/bin/env bash
# A stale checkout may omit already-spent reservations and cannot publish safely.
set -euo pipefail
git fetch --no-tags origin refs/heads/main
if ! git merge-base --is-ancestor FETCH_HEAD HEAD; then
  echo "::error::Main advanced before the prop request. Stopping before spending any prop credits."
  exit 1
fi
