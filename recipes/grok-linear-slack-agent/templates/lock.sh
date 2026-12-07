#!/usr/bin/env bash
# Usage: lock.sh acquire <name> [stale_minutes]  -> exit 0 if acquired, 1 if held by a fresh lock
#        lock.sh release <name>
# Atomic mkdir lock for the Linear agent pipeline routine. <name> is "run" or a ticket id like <TEAM>-7.
set -u
dir=${PIPELINE_LOCK_DIR:?set PIPELINE_LOCK_DIR}
mkdir -p "$dir"
cmd=${1:?}; name=${2:?}; stale=${3:-20}
lock="$dir/$name.lock"
case "$cmd" in
  acquire)
    if mkdir "$lock" 2>/dev/null; then date +%s > "$lock/at"; echo "acquired $name"; exit 0; fi
    at=$(cat "$lock/at" 2>/dev/null || echo 0); age=$(( ($(date +%s) - at) / 60 ))
    if [ "$age" -ge "$stale" ]; then rm -rf "$lock"; mkdir "$lock" && date +%s > "$lock/at" && echo "acquired $name (replaced stale lock, ${age}m old)" && exit 0; fi
    echo "held $name (${age}m old)"; exit 1 ;;
  release) rm -rf "$lock"; echo "released $name" ;;
  *) echo "unknown command" >&2; exit 2 ;;
esac
