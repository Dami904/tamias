#!/bin/bash
# Format check, lint and test every Gno package. Needs the gno CLI on PATH
# (or in ~/.gno/bin) and GNOROOT pointing at a gno checkout of the same release.
set -euo pipefail
export PATH="$HOME/.gno/bin:$PATH"
export GNOROOT="${GNOROOT:-$HOME/gno-root}"
cd "$(dirname "$0")/../gno"
echo "--- fmt";  gno fmt -diff ./... > /dev/null || { gno fmt -diff ./...; exit 1; }
echo "--- lint"; gno lint ./...
echo "--- test"; gno test ./... "$@"
