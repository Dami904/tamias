#!/bin/bash
# Format check, lint and test every Gno package. Needs the gno CLI on PATH
# (or in ~/.gno/bin) and GNOROOT pointing at a gno checkout of the same release.
set -euo pipefail
export PATH="$HOME/.gno/bin:$PATH"
export GNOROOT="${GNOROOT:-$HOME/gno-root}"
cd "$(dirname "$0")/../gno"
echo "--- fmt";  gno fmt -diff ./... > /dev/null || { gno fmt -diff ./...; exit 1; }
echo "--- lint"; gno lint ./...
# Guards from the Gno review checklist (docs/SECURITY.md) that no test can
# observe, so they are checked by pattern: never read every denom of an
# address, never ask unsafe for the caller.
echo "--- checklist"
if grep -rn --include='*.gno' --exclude='*_test.gno' -E 'GetCoins\(|unsafe\.(PreviousRealm|OriginCaller)\(' r p; then
  echo "checklist: forbidden call above (see docs/SECURITY.md)"; exit 1
fi
echo "--- test"; gno test ./... "$@"
