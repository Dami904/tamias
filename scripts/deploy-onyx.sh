#!/bin/bash
# Deploys the policy package and the realm to the Onyx testnet with the
# owner key. Needs gnokey and the local keyring set up by the maintainer
# (~/.barkeep); never runs in CI. Usage: bash scripts/deploy-onyx.sh [policy|realm|both]
set -euo pipefail
export PATH="$HOME/.gno/bin:$PATH"
H="$HOME/.barkeep"; KR="$H/keyring"
R="${ONYX_RPC:-https://rpc.onyx.testnets.gno.land:443}"; C=onyx-1
OWNER=g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WHAT="${1:-both}"

addpkg() { # dir
  local dir="$1" path
  path=$(sed -n 's/^module = "\(.*\)"/\1/p' "$dir/gnomod.toml")
  echo "=== addpkg $path"
  # Deploy only the package sources, not tests.
  local w; w=$(mktemp -d)
  cp "$dir"/gnomod.toml "$w"/
  find "$dir" -maxdepth 1 -name '*.gno' ! -name '*_test.gno' ! -name '*_filetest.gno' -exec cp {} "$w"/ \;
  ls "$w"
  gnokey maketx addpkg -pkgpath "$path" -pkgdir "$w" -max-deposit 100000000ugnot \
    -gas-fee 100000ugnot -gas-wanted 60000000 -broadcast -chainid "$C" -remote "$R" \
    -home "$KR" -insecure-password-stdin owner < "$H/secrets/passphrase" 2>&1 \
    | grep -E 'GAS WANTED|GAS USED|HEIGHT|STORAGE|TOTAL|TX HASH|INFO|ERROR|error|panic' | head -12
  echo "=== status"
  gnokey query vm/qpkgmeta_json -data "$path" -remote "$R" 2>&1 | tail -3 || true
}

case "$WHAT" in
  policy) addpkg "$ROOT/gno/p/policy" ;;
  realm)  addpkg "$ROOT/gno/r/tamias" ;;
  both)   addpkg "$ROOT/gno/p/policy"; addpkg "$ROOT/gno/r/tamias" ;;
esac
