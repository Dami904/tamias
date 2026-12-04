#!/bin/bash
# End-to-end check of the deployed realm on Onyx with real transactions.
# Uses the maintainer's local testnet keys (~/.barkeep); never runs in CI.
set -uo pipefail
export PATH="$HOME/.gno/bin:$PATH"
H="$HOME/.barkeep"; KR="$H/keyring"
R="${ONYX_RPC:-https://rpc.onyx.testnets.gno.land:443}"; C=onyx-1
OWNER=g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j
AGENT=g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka
SELLER=g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq
P="gno.land/r/$OWNER/tamias/v4"
RUN="smoke-$(date -u +%s)" # fresh op ids per run

call() { # label key func [send] -- args...
  local label=$1 key=$2 fn=$3 send=$4; shift 4
  local args=(); for a in "$@"; do args+=(-args "$a"); done
  echo "=== $label"
  gnokey maketx call -pkgpath "$P" -func "$fn" ${send:+-send "$send"} "${args[@]}" \
    -gas-fee 40000ugnot -gas-wanted 40000000 -broadcast -chainid "$C" -remote "$R" \
    -home "$KR" -insecure-password-stdin "$key" < "$H/secrets/passphrase" 2>&1 \
    | grep -E '^\(|GAS USED|STORAGE DELTA|TX HASH|Data:|ERROR|panic' | head -6
}

out=$(gnokey maketx call -pkgpath "$P" -func OpenJob \
  -args "Smoke test $RUN" -args 3000000 -args 1000000 -args 2000000 -args 3600 -args 0 \
  -args above -args 500000 -args 0 \
  -gas-fee 20000ugnot -gas-wanted 15000000 -broadcast -chainid "$C" -remote "$R" \
  -home "$KR" -insecure-password-stdin owner < "$H/secrets/passphrase" 2>&1)
echo "=== OpenJob"; echo "$out" | grep -E '^\(|GAS USED|TX HASH|ERROR' | head -4
ID=$(echo "$out" | sed -n 's/^(\([0-9]*\) uint64).*/\1/p' | head -1)
[ -n "$ID" ] || { echo "no job id"; echo "$out" | tail -5; exit 1; }
echo "job id: $ID"

call "Fund 3 GNOT" owner Fund 3000000ugnot "$ID"
call "AddAgent (2 GNOT limit)" owner AddAgent "" "$ID" "$AGENT" 2000000 false "demo agent"
call "AddPayee seller" owner AddPayee "" "$ID" "$SELLER" shop "Tavern Shop"
call "Pay 0.2 GNOT (expect PAID)" agent Pay "" "$ID" "$RUN-1" "$SELLER" 200000 "a joke"
call "Replay same op (expect PAID, nothing moves)" agent Pay "" "$ID" "$RUN-1" "$SELLER" 200000 "a joke"
call "Pay 1.5 GNOT (expect PER_TX_CAP_EXCEEDED)" agent Pay "" "$ID" "$RUN-2" "$SELLER" 1500000 ""
call "Pay 0.6 GNOT (expect PENDING_APPROVAL)" agent Pay "" "$ID" "$RUN-3" "$SELLER" 600000 "a report"
call "Owner approves (expect PAID)" owner Approve "" "$ID" "$AGENT" "$RUN-3"
call "Stranger (seller key) pays (expect AGENT_NOT_IN_JOB)" seller Pay "" "$ID" "$RUN-4" "$SELLER" 1 ""

echo "=== Receipt($ID, agent, $RUN-1)"; gnokey query vm/qeval -data "$P.Receipt($ID, \"$AGENT\", \"$RUN-1\")" -remote "$R" 2>&1 | tail -1
echo "=== Totals"; gnokey query vm/qeval -data "$P.Totals($ID)" -remote "$R" 2>&1 | tail -1
echo "=== Solvency"; gnokey query vm/qeval -data "$P.Solvency()" -remote "$R" 2>&1 | tail -1
echo "=== Job page"; gnokey query vm/qrender -data "$P:job/$ID" -remote "$R" 2>&1 | sed -n '1,60p'
