#!/bin/bash
# Creates a new testnet key in the maintainer's local keyring (~/.barkeep), protected by the same passphrase file
# as the other keys. The recovery phrase goes to ~/.barkeep/secrets/<name>.mnemonic (mode 600) and is never printed;
# only the address is. Then asks the Onyx agent faucet to fund it. Never runs in CI.
# Usage: bash scripts/live-make-key.sh <name>
set -euo pipefail
export PATH="$HOME/.gno/bin:$PATH"
H="$HOME/.barkeep"; KR="$H/keyring"; NAME="${1:?key name}"
if gnokey list -home "$KR" 2>/dev/null | grep -q "\. $NAME (local)"; then
  echo "key '$NAME' already exists"
else
  umask 077
  cat "$H/secrets/passphrase" "$H/secrets/passphrase" |
    gnokey add "$NAME" -home "$KR" -insecure-password-stdin > "$H/secrets/$NAME.mnemonic" 2>&1
  chmod 600 "$H/secrets/$NAME.mnemonic"
fi
ADDR=$(gnokey list -home "$KR" | sed -n "s/^[0-9]*\. $NAME (local) - addr: \(g1[a-z0-9]*\) .*/\1/p")
[ -n "$ADDR" ] || { echo "key not created (see $H/secrets/$NAME.mnemonic for gnokey's error, without printing it)"; exit 1; }
echo "address: $ADDR"
curl -s -m 30 -X POST https://faucet-agent.onyx.testnets.gno.land/fund \
  -H 'content-type: application/json' -d "{\"address\":\"$ADDR\",\"chain_id\":\"onyx-1\"}" | cut -c1-200
echo
