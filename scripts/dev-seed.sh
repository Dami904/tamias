#!/bin/bash
# Seeds a local chain (docker compose) with the same demo job as Onyx job 2:
# 4 GNOT budget, 1.5 per payment, 3 per rolling hour, approval above 1, an
# agent with a 3.5 limit and one shop payee. The agent buys six items (one is
# held for approval), then asks for 0.6 with 0.5 left and is refused, so the
# lab's attacks mean the same thing here as on Onyx.
# Uses only the throwaway keys from dev-keys.sh. Writes $KEYS/web.env.
set -euo pipefail
KEYS="${KEYS:-/keys}"
R="${GNO_RPC:-http://chain:26657}"; C="${GNO_CHAIN_ID:-dev}"
P="gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
PASS="local-dev-only"
# shellcheck disable=SC1091
. "$KEYS/accounts.env"

# gnodev keeps its state in memory: a restarted chain is empty even when the
# keys volume still holds an old web.env, so ask the chain, not the file.
JOBS=$(gnokey query vm/qeval -data "$P.JobCount()" -remote "$R" 2>&1 | sed -n 's/^data: (\([0-9]*\) .*/\1/p' | tr -d '\r')
if [ "${JOBS:-0}" != "0" ] && [ -f "$KEYS/web.env" ]; then echo "already seeded ($JOBS jobs)"; exit 0; fi

call() { # key func [send] args...: prints the realm's answer, fails on an error
  local key=$1 fn=$2 send=$3; shift 3
  local args=(); for a in "$@"; do args+=(-args "$a"); done
  local out
  out=$(echo "$PASS" | gnokey maketx call -pkgpath "$P" -func "$fn" ${send:+-send "$send"} "${args[@]}" \
    -gas-fee 1000000ugnot -gas-wanted 50000000 -broadcast -chainid "$C" -remote "$R" \
    -home "$KEYS" -insecure-password-stdin "$key" 2>&1) || { echo "$fn failed:"; echo "$out" | tail -5; exit 1; }
  echo "$out" | { grep -E '^\(' || echo "ok"; } | tr '\n' ' '
  echo
}

echo "== OpenJob"
EXPIRES=$(( $(date -u +%s) + 90 * 86400 ))
ID=$(call owner OpenJob "" "Market research · local" 4000000 1500000 3000000 3600 0 above 1000000 "$EXPIRES" \
  | sed -n 's/^(\([0-9]*\) uint64).*/\1/p')
[ -n "$ID" ] || { echo "no job id"; exit 1; }
echo "job $ID"
call owner Fund 3900000ugnot "$ID"
call owner AddAgent "" "$ID" "$AGENT" 3500000 false "research agent"
call owner AddPayee "" "$ID" "$SHOP" data "Tavern Shop"

echo "== Agent buys (state, reason)"
call agent Pay "" "$ID" seed-1 "$SHOP" 400000 "Validator uptime dataset, November"
call agent Pay "" "$ID" seed-2 "$SHOP" 750000 "Competitor pricing scrape, 40 sites"
call agent Pay "" "$ID" seed-3 "$SHOP" 300000 "Summary of 12 forum threads"
call agent Pay "" "$ID" seed-held "$SHOP" 1200000 "Analyst interview transcripts"
call agent Pay "" "$ID" seed-5 "$SHOP" 100000 "A joke"
call agent Pay "" "$ID" seed-6 "$SHOP" 250000 "A rumour"
call agent Pay "" "$ID" seed-refused "$SHOP" 600000 "Full report"

echo "== Solvency (balance, owed)"
gnokey query vm/qeval -data "$P.Solvency()" -remote "$R" 2>&1 | sed -n '/^data: /,$p' | sed 's/^data: //'

cat > "$KEYS/web.env" <<EOF
VITE_TAMIAS_RPC=http://localhost:26657
VITE_TAMIAS_GNOWEB=http://localhost:8888
VITE_TAMIAS_SHOP_URL=http://localhost:8787
VITE_TAMIAS_CHAIN_ID=$C
VITE_TAMIAS_CHAIN_NAME="the local chain"
VITE_TAMIAS_NETWORK_LABEL="local gnodev chain"
VITE_TAMIAS_DEMO_JOB=$ID
VITE_TAMIAS_DEMO_OWNER=$OWNER
VITE_TAMIAS_DEMO_AGENT=$AGENT
VITE_TAMIAS_DEMO_PAYEE=$SHOP
VITE_TAMIAS_DEMO_REFUSED_OP=seed-refused
VITE_TAMIAS_DEMO_HELD_OP=seed-held
EOF
echo "seeded job $ID"
