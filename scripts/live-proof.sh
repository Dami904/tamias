#!/bin/bash
# Live proof on Onyx: runs every scene of the demo against the deployed realm
# with real transactions and writes one markdown row per step (result, reason,
# tx hash) to stdout, for docs/ONYX-LOG.md.
#
# Scenes: open and fund a job; an agent buys (PAID) and replays (nothing moves);
# the agent spawns a helper with a tiny limit, the helper's big buy is refused
# (AGENT_LIMIT_EXCEEDED); a buy above the threshold waits, the owner approves it;
# a stranger is refused; the owner pauses (every agent stops); the owner closes
# and the unspent GNOT comes back.
#
# Uses the maintainer's local testnet keys (~/.barkeep); never runs in CI.
# Usage: bash scripts/live-proof.sh [realm path]   (default: tamias/v4)
#        HELPER_KEY=helper   name of the helper's key in the keyring
set -uo pipefail
export PATH="$HOME/.gno/bin:$PATH"
H="$HOME/.barkeep"; KR="$H/keyring"
R="${ONYX_RPC:-https://rpc.onyx.testnets.gno.land:443}"; C=onyx-1
OWNER=g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j
AGENT=g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka
SELLER=g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq
P="${1:-gno.land/r/$OWNER/tamias/v4}"
HELPER_KEY="${HELPER_KEY:-helper}"
RUN="proof-$(date -u +%s)"

HELPER=$(gnokey list -home "$KR" 2>/dev/null | sed -n "s/^[0-9]*\. $HELPER_KEY (local) - addr: \(g1[a-z0-9]*\) .*/\1/p")
[ -n "$HELPER" ] || { echo "no key named '$HELPER_KEY' in the keyring; create it first"; exit 1; }

balance() { gnokey query "bank/balances/$1" -remote "$R" 2>&1 | sed -n 's/^data: "\([0-9]*\)ugnot"/\1/p' | tail -1; }

STEP=0
row() { # step text, gnokey output
  local out="$2" res reason hash
  res=$(echo "$out" | sed -n 's/^("\(.*\)" string)$/\1/p' | sed -n 1p)
  reason=$(echo "$out" | sed -n 's/^("\(.*\)" string)$/\1/p' | sed -n 2p)
  [ -z "$res" ] && res=$(echo "$out" | sed -n 's/^(\([0-9]*\) uint64)$/job \1/p' | head -1)
  if echo "$out" | grep -q 'OK!'; then [ -z "$res" ] && res="ok"; else res="FAILED: $(echo "$out" | grep -m1 -iE 'error|panic' | cut -c1-80)"; fi
  hash=$(echo "$out" | sed -n 's/^TX HASH: *//p' | head -1)
  STEP=$((STEP + 1))
  echo "| $STEP | $1 | ${res} | ${reason} | \`${hash}\` |"
}

tx() { # key func [send] args...
  local key=$1 fn=$2 send=$3; shift 3
  local args=(); for a in "$@"; do args+=(-args "$a"); done
  gnokey maketx call -pkgpath "$P" -func "$fn" ${send:+-send "$send"} "${args[@]}" \
    -gas-fee 40000ugnot -gas-wanted 40000000 -broadcast -chainid "$C" -remote "$R" \
    -home "$KR" -insecure-password-stdin "$key" < "$H/secrets/passphrase" 2>&1
}

echo "Realm \`$P\` · run \`$RUN\` · $(date -u '+%Y-%m-%d %H:%M UTC')"
echo
echo "| # | Step | Result | Reason | Tx hash |"
echo "|---|---|---|---|---|"

out=$(tx owner OpenJob "" "Tavern supply run" 2000000 1000000 2000000 3600 0 above 500000 0)
row "Owner opens a job: budget 2, cap 1 per payment, 2 per hour, approval above 0.5" "$out"
ID=$(echo "$out" | sed -n 's/^(\([0-9]*\) uint64).*/\1/p' | head -1)
[ -n "$ID" ] || { echo "no job id"; exit 1; }

row "Owner funds it with 2 GNOT" "$(tx owner Fund 2000000ugnot "$ID")"
row "Owner adds the lead agent (limit 1.5, may delegate)" "$(tx owner AddAgent "" "$ID" "$AGENT" 1500000 true "lead agent")"
row "Owner allow-lists the Tavern Shop" "$(tx owner AddPayee "" "$ID" "$SELLER" shop "Tavern Shop")"

row "Agent buys a report for 0.2" "$(tx agent Pay "" "$ID" "$RUN-1" "$SELLER" 200000 "Market report")"
row "Agent replays the same op id (nothing moves)" "$(tx agent Pay "" "$ID" "$RUN-1" "$SELLER" 200000 "Market report")"

row "Agent spawns a helper with a 0.1 limit" "$(tx agent SpawnHelper "" "$ID" "$HELPER" 100000 false "scraper helper")"
row "Helper tries a 0.3 buy" "$(tx "$HELPER_KEY" Pay "" "$ID" "$RUN-2" "$SELLER" 300000 "Bulk scrape")"

row "Agent asks for 0.6 (above the 0.5 threshold)" "$(tx agent Pay "" "$ID" "$RUN-3" "$SELLER" 600000 "Expert interview")"
row "Owner approves it" "$(tx owner Approve "" "$ID" "$AGENT" "$RUN-3")"

row "A stranger (the shop's own key) tries to pay" "$(tx seller Pay "" "$ID" "$RUN-4" "$SELLER" 100000 "")"

row "Owner pauses the job" "$(tx owner Pause "" "$ID")"
row "Agent tries to buy while paused" "$(tx agent Pay "" "$ID" "$RUN-5" "$SELLER" 100000 "Snack")"

before=$(balance "$OWNER")
row "Owner closes the job (unspent deposit refunded)" "$(tx owner Close "" "$ID")"
after=$(balance "$OWNER")

echo
echo "Owner balance around Close: $before → $after ugnot (the refund minus the call's fee and storage)."
echo "Totals($ID): $(gnokey query vm/qeval -data "$P.Totals($ID)" -remote "$R" 2>&1 | tail -1)"
echo "Solvency(): $(gnokey query vm/qeval -data "$P.Solvency()" -remote "$R" 2>&1 | tail -1)"
echo "Receipt($ID, agent, $RUN-1): $(gnokey query vm/qeval -data "$P.Receipt($ID, \"$AGENT\", \"$RUN-1\")" -remote "$R" 2>&1 | tr '\n' ' ')"
