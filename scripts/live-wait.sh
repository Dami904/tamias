#!/bin/bash
# Waits until the given package paths are live on Onyx (not "inert").
# Usage: bash scripts/live-wait.sh <pkgpath>... ; gives up after ~30 minutes.
export PATH="$HOME/.gno/bin:$PATH"
R="${ONYX_RPC:-https://rpc.onyx.testnets.gno.land:443}"
for i in $(seq 1 60); do
  all=1
  for p in "$@"; do
    s=$(gnokey query vm/qpkgmeta_json -data "$p" -remote "$R" 2>&1 | sed -n 's/.*"status":"\([a-z]*\)".*/\1/p')
    echo "$(date -u +%H:%M:%S) $p: ${s:-unknown}"
    [ "$s" = "inert" ] || [ -z "$s" ] && all=0
  done
  [ $all = 1 ] && { echo "ALL LIVE"; exit 0; }
  sleep 30
done
echo "TIMED OUT still waiting"; exit 1
