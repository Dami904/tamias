#!/bin/bash
# Pays through Tamias on Onyx with the demo agent key.
# Usage: bash scripts/live-pay.sh <jobId> <op> <payee> <amountUgnot> [memo]
set -euo pipefail
export PATH="$HOME/.gno/bin:$PATH"
H="$HOME/.barkeep"
R="${ONYX_RPC:-https://rpc.onyx.testnets.gno.land:443}"
P="gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2"
gnokey maketx call -pkgpath "$P" -func Pay -args "$1" -args "$2" -args "$3" -args "$4" -args "${5:-}" \
  -gas-fee 40000ugnot -gas-wanted 40000000 -broadcast -chainid onyx-1 -remote "$R" \
  -home "$H/keyring" -insecure-password-stdin agent < "$H/secrets/passphrase" 2>&1 \
  | grep -E '^\(|GAS USED|TX HASH|ERROR|panic' | head -5
