#!/bin/bash
# Seeds one realistic job on the deployed realm on Onyx with real transactions,
# so the web app shows believable activity: a funded research job, an agent
# buying data from the Tavern Shop, a refusal over the per-payment cap, a
# refusal to a payee that isn't on the list, and one payment held above the
# approval threshold, left for the owner to approve or reject in the desk.
#
# Uses the maintainer's local testnet keys (~/.barkeep); never runs in CI.
# Usage: bash scripts/live-seed.sh check            # balances only, signs nothing
#        bash scripts/live-seed.sh run              # open, fund, and pay
#        bash scripts/live-seed.sh fund <id> <ugnot> # one Fund call, full output
#        bash scripts/live-seed.sh pays <id>        # only the agent's in-policy payments
#        bash scripts/live-seed.sh topup <ugnot>    # agent key -> owner key, testnet GNOT
#        bash scripts/live-seed.sh approve <id> <op> # owner approves a held payment
#        bash scripts/live-seed.sh expiry <id> <unix> # owner moves the job's expiry (0: never)
#
# Note: each write also locks a storage deposit on Onyx, so the owner spends far
# more than the 0.04 GNOT fee per call (about 1.5 GNOT for open + agent + payee
# on 2026-12-04). Check balances first.
set -uo pipefail
export PATH="$HOME/.gno/bin:$PATH"
H="$HOME/.barkeep"; KR="$H/keyring"
R="${ONYX_RPC:-https://rpc.onyx.testnets.gno.land:443}"; C=onyx-1
OWNER=g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j
AGENT=g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka
SELLER=g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq
P="gno.land/r/$OWNER/tamias/v5"
RUN="mr49-$(date -u +%s)" # fresh op ids per run
FUND=2900000

balance() { gnokey query "bank/balances/$1" -remote "$R" 2>&1 | sed -n 's/^data: //p' | tail -1; }

call() { # label key func [send] -- args...
  local label=$1 key=$2 fn=$3 send=$4; shift 4
  local args=(); for a in "$@"; do args+=(-args "$a"); done
  echo "=== $label"
  gnokey maketx call -pkgpath "$P" -func "$fn" ${send:+-send "$send"} "${args[@]}" \
    -gas-fee 40000ugnot -gas-wanted 40000000 -broadcast -chainid "$C" -remote "$R" \
    -home "$KR" -insecure-password-stdin "$key" < "$H/secrets/passphrase" 2>&1 \
    | grep -E '^\(|TX HASH|ERROR|Error|insufficient|panic' | grep -v '^--=' | head -4
}

in_policy_pays() { # job id
  call "Pay 0.4 (expect PAID)" agent Pay "" "$1" "$RUN-1" "$SELLER" 400000 "Validator uptime dataset, November"
  call "Pay 0.75 (expect PAID)" agent Pay "" "$1" "$RUN-2" "$SELLER" 750000 "Competitor pricing scrape, 40 sites"
  call "Pay 0.3 (expect PAID)" agent Pay "" "$1" "$RUN-3" "$SELLER" 300000 "Summary of 12 forum threads"
  call "Pay 1.2 (expect PENDING_APPROVAL, left for the owner)" agent Pay "" "$1" "$RUN-6" "$SELLER" 1200000 "Analyst interview transcripts"
}

summary() { # job id
  echo "=== Totals"; gnokey query vm/qeval -data "$P.Totals($1)" -remote "$R" 2>&1 | tail -1
  echo "=== Solvency"; gnokey query vm/qeval -data "$P.Solvency()" -remote "$R" 2>&1 | tail -1
  echo "held op for the desk: job $1, agent $AGENT, op $RUN-6"
}

echo "owner  $OWNER: $(balance $OWNER)"
echo "agent  $AGENT: $(balance $AGENT)"

case "${1:-check}" in
  fund)
    gnokey maketx call -pkgpath "$P" -func Fund -send "${3}ugnot" -args "$2" \
      -gas-fee 40000ugnot -gas-wanted 40000000 -broadcast -chainid "$C" -remote "$R" \
      -home "$KR" -insecure-password-stdin owner < "$H/secrets/passphrase" 2>&1 | grep -v -i passphrase | tail -15
    exit ;;
  pays) in_policy_pays "$2"; summary "$2"; exit ;;
  topup) # topup <ugnot>: move testnet GNOT from the agent key to the owner key (the faucet allows one per day)
    gnokey maketx send -to "$OWNER" -send "${2}ugnot" \
      -gas-fee 20000ugnot -gas-wanted 2000000 -broadcast -chainid "$C" -remote "$R" \
      -home "$KR" -insecure-password-stdin agent < "$H/secrets/passphrase" 2>&1 | grep -E 'OK!|TX HASH|Error|insufficient'
    echo "owner now: $(balance $OWNER)"; exit ;;
  approve) # approve <jobId> <op>: the owner approves the agent's held payment
    call "Approve job $2 op $3" owner Approve "" "$2" "$AGENT" "$3"
    echo "=== Solvency"; gnokey query vm/qeval -data "$P.Solvency()" -remote "$R" 2>&1 | tail -1; exit ;;
  expiry) # expiry <jobId> <unix>: the owner moves when the job stops paying (does not void held payments)
    call "SetExpiry job $2 to $3" owner SetExpiry "" "$2" "$3"
    echo "=== ExpiresAt now"; gnokey query vm/qeval -data "$P.func() int64 { return getJob($2).ExpiresAt }()" -remote "$R" 2>&1 | sed -n 's/^data: //p'; exit ;;
  run) ;;
  *) echo "(check only; pass 'run' to send)"; exit 0 ;;
esac

EXPIRES=$(( $(date -u +%s) + 14 * 86400 ))
# Budget 4 GNOT; at most 1.5 per payment; at most 3 GNOT per rolling hour;
# payments above 1 GNOT wait for approval; the job closes itself in 14 days.
out=$(gnokey maketx call -pkgpath "$P" -func OpenJob \
  -args "Market research · week 49" -args 4000000 -args 1500000 -args 3000000 -args 3600 -args 0 \
  -args above -args 1000000 -args "$EXPIRES" \
  -gas-fee 40000ugnot -gas-wanted 30000000 -broadcast -chainid "$C" -remote "$R" \
  -home "$KR" -insecure-password-stdin owner < "$H/secrets/passphrase" 2>&1)
echo "=== OpenJob"; echo "$out" | grep -E '^\(|TX HASH|ERROR' | head -3
ID=$(echo "$out" | sed -n 's/^(\([0-9]*\) uint64).*/\1/p' | head -1)
[ -n "$ID" ] || { echo "no job id"; echo "$out" | tail -5; exit 1; }
echo "job id: $ID"

call "Fund $FUND ugnot" owner Fund "${FUND}ugnot" "$ID"
call "AddAgent research agent (3.5 GNOT limit)" owner AddAgent "" "$ID" "$AGENT" 3500000 false "research agent"
call "AddPayee Tavern Shop (data)" owner AddPayee "" "$ID" "$SELLER" data "Tavern Shop"

in_policy_pays "$ID"
call "Pay 2.0 (expect PER_TX_CAP_EXCEEDED)" agent Pay "" "$ID" "$RUN-4" "$SELLER" 2000000 "Full market report"
call "Pay 0.1 to an unlisted payee (expect PAYEE_NOT_ALLOWED)" agent Pay "" "$ID" "$RUN-5" "$OWNER" 100000 "Translation, 3 pages"
summary "$ID"
