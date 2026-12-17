#!/bin/bash
# Pays through Tamias on Onyx with the demo agent key.
# Usage: bash scripts/live-pay.sh <jobId> <op> <payee> <amountUgnot> [memo]
# The operator passes GNO_RPC, GNO_CHAIN_ID and TAMIAS_REALM. Never signs for mainnet.
set -euo pipefail
export PATH="$HOME/.gno/bin:$PATH"
H="$HOME/.barkeep"
R="${GNO_RPC:-${ONYX_RPC:-https://rpc.onyx.testnets.gno.land:443}}"
C="${GNO_CHAIN_ID:-onyx-1}"
P="${TAMIAS_REALM:-gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5}"
[ "$C" != gnoland-1 ] || { echo "live-pay.sh does not pay on mainnet" >&2; exit 1; }
# The testnet RPC sometimes times out or answers 502. Sending the same op again
# is safe (the realm returns the first result), so try a few times, and always
# print what the last attempt said.
for try in 1 2 3 4; do
  out=$(gnokey maketx call -pkgpath "$P" -func Pay -args "$1" -args "$2" -args "$3" -args "$4" -args "${5:-}" \
    -gas-fee 40000ugnot -gas-wanted 40000000 -broadcast -chainid "$C" -remote "$R" \
    -home "$H/keyring" -insecure-password-stdin agent < "$H/secrets/passphrase" 2>&1) && break
  echo "$out" | grep -qiE '502|timeout|deadline|connection|EOF' || break
  [ "$try" = 4 ] || sleep 3
done
echo "$out" | grep -E '^\(|GAS USED|TX HASH|ERROR|Error|^Data:|panic' | head -5 | cut -c1-200
