#!/bin/bash
# Deploys the policy package and the realm to Gno.land mainnet (gnoland-1) with
# the owner key. Run by the maintainer only, one step at a time; never runs in
# CI and never from an agent session. Spends real GNOT.
# Usage: bash scripts/deploy-mainnet.sh all|simulate-policy|policy|simulate-realm|realm|status
set -euo pipefail
export PATH="$HOME/.gno/bin:$PATH"
H="$HOME/.barkeep"; KR="$H/keyring"
R="${MAINNET_RPC:-https://rpc.gno.land:443}"; C=gnoland-1
OWNER=g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

module() { sed -n 's/^module = "\(.*\)"/\1/p' "$1/gnomod.toml" | tr -d '\r'; }

# state PATH prints absent, inert or live; nothing if the query failed.
state() {
  gnokey query vm/qpkgmeta_json -data "$1" -remote "$R" 2>&1 | sed -n 's/.*"status":"\([a-z]*\)".*/\1/p' || true
}

status() {
  gnokey query "auth/accounts/$OWNER" -remote "$R" | grep -E '"coins"'
  local d
  for d in "$ROOT/gno/p/policy" "$ROOT/gno/r/tamias"; do
    echo "--- $(module "$d")"
    gnokey query vm/qpkgmeta_json -data "$(module "$d")" -remote "$R" 2>&1 \
      | grep -E '"status"' || echo "query failed"
  done
}

# addpkg DIR MODE GAS_WANTED MAX_DEPOSIT. MODE is only (dry run) or test
# (simulate, then broadcast if that passed). The fee is the chain's floor plus
# a little. The storage deposit is charged to the owner when the package is
# approved (inert -> live), so keep that much in the account until then.
addpkg() {
  local dir="$1" mode="$2" gas="$3" deposit="$4" path w out rc=0
  path=$(module "$dir")
  local st; st=$(state "$path")
  if [ "$st" != absent ]; then
    echo "$path: status is '${st:-unknown}' on mainnet, expected absent; nothing sent."; return 1
  fi
  if [ "$mode" = test ]; then
    echo "MAINNET deploy of $path"
    echo "Fee $((gas / 1000 + 1000)) ugnot, storage deposit at most $deposit ugnot."
    local answer; read -r -p "Type mainnet to send it: " answer
    [ "$answer" = mainnet ] || { echo "Stopped; nothing sent."; return 1; }
  fi
  # Deploy only the package sources, not tests.
  w=$(mktemp -d)
  cp "$dir/gnomod.toml" "$w/"
  find "$dir" -maxdepth 1 -name '*.gno' ! -name '*_test.gno' ! -name '*_filetest.gno' -exec cp {} "$w/" \;
  out=$(gnokey maketx addpkg -pkgpath "$path" -pkgdir "$w" -max-deposit "${deposit}ugnot" \
    -gas-fee "$((gas / 1000 + 1000))ugnot" -gas-wanted "$gas" -broadcast -simulate "$mode" \
    -chainid "$C" -remote "$R" -home "$KR" -insecure-password-stdin owner \
    < "$H/secrets/passphrase" 2>&1) || rc=$?
  rm -rf "$w"
  printf '%s\n' "$out" | grep -E 'GAS|HEIGHT|STORAGE|TOTAL|TX HASH|INFO|Error|error|panic|Data:|Msg' | head -20 || true
  [ "$rc" = 0 ] || { echo "FAILED (gnokey exit $rc)"; return "$rc"; }
}

# all sends whichever package is not on mainnet yet (each is simulated first and
# only broadcast if that passed), then waits for approval. Safe to run again.
all() {
  local p="$ROOT/gno/p/policy" r="$ROOT/gno/r/tamias" ps rs
  ps=$(state "$(module "$p")"); rs=$(state "$(module "$r")")
  [ -n "$ps" ] && [ -n "$rs" ] || { echo "Could not read mainnet; nothing sent."; return 1; }
  if [ "$ps" = absent ]; then addpkg "$p" test 30000000 6000000; else echo "policy: already $ps"; fi
  if [ "$rs" = absent ]; then addpkg "$r" test 80000000 12000000; else echo "realm: already $rs"; fi
  echo "Waiting for approval. Ctrl+C is safe; run this again to keep checking."
  while :; do
    ps=$(state "$(module "$p")"); rs=$(state "$(module "$r")")
    echo "$(date -u +%H:%M) UTC  policy: ${ps:-?}  realm: ${rs:-?}"
    [ "$ps" = live ] && [ "$rs" = live ] && break
    sleep 60
  done
  echo "LIVE. Mainnet deployment link: https://$(module "$r")"
  echo "Mainnet realm path: $(module "$r")"
}

case "${1:-}" in
  all)             all ;;
  simulate-policy) addpkg "$ROOT/gno/p/policy" only 30000000 6000000 ;;
  policy)          addpkg "$ROOT/gno/p/policy" test 30000000 6000000; status ;;
  simulate-realm)  addpkg "$ROOT/gno/r/tamias" only 80000000 12000000 ;;
  realm)           addpkg "$ROOT/gno/r/tamias" test 80000000 12000000; status ;;
  status)          status ;;
  *) sed -n '2,5p' "$0"; exit 1 ;;
esac
