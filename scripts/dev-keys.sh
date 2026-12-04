#!/bin/bash
# Makes the throwaway keys for a local chain (docker compose): an owner, an
# agent and a shop. Their recovery phrases are discarded, never printed. Writes
# the addresses to $KEYS/accounts.env for gnodev (premine) and the web app.
# Local development only: the passphrase below protects nothing of value.
set -euo pipefail
KEYS="${KEYS:-/keys}"
PASS="local-dev-only"
mkdir -p "$KEYS"
if [ -f "$KEYS/accounts.env" ]; then echo "keys already made"; cat "$KEYS/accounts.env"; exit 0; fi
for name in owner agent shop; do
  printf '%s\n%s\n' "$PASS" "$PASS" | gnokey add "$name" -home "$KEYS" -insecure-password-stdin >/dev/null 2>&1
done
addr() { gnokey list -home "$KEYS" | sed -n "s/^[0-9]*\. $1 (local) - addr: \(g1[a-z0-9]*\) .*/\1/p"; }
{
  echo "OWNER=$(addr owner)"
  echo "AGENT=$(addr agent)"
  echo "SHOP=$(addr shop)"
} > "$KEYS/accounts.env.tmp"
grep -qE '^OWNER=g1[a-z0-9]{38}$' "$KEYS/accounts.env.tmp" || { echo "could not read the key addresses"; exit 1; }
mv "$KEYS/accounts.env.tmp" "$KEYS/accounts.env"
cat "$KEYS/accounts.env"
