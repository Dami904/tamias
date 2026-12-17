#!/bin/bash
# Tests the guards in the scripts that spend real GNOT, without a chain or a key:
# HOME points at a temporary folder whose gnokey is a stub that answers queries
# from this file and only records what it is asked to broadcast.
set -euo pipefail
SCRIPTS="$(cd "$(dirname "$0")" && pwd)"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/.gno/bin" "$T/.barkeep/secrets"; echo x >"$T/.barkeep/secrets/passphrase"
cat >"$T/.gno/bin/gnokey" <<'STUB'
#!/bin/bash
case "$1" in
  list)
    i=0; for k in owner:g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j agent:g1agent seller:g1seller helper:g1helper; do
      echo "$i. ${k%%:*} (local) - addr: ${k#*:} pub: x, path: <nil>"; i=$((i+1)); done ;;
  query)
    all="$*"
    # FAIL_ON makes matching queries fail, from the FAIL_FROM-th one on (default: the first).
    if [ -n "${FAIL_ON:-}" ] && [[ "$all" == *"$FAIL_ON"* ]]; then
      echo x >>"$HOME/matched"
      if [ "$(wc -l <"$HOME/matched")" -ge "${FAIL_FROM:-1}" ]; then echo "rpc timeout"; exit 1; fi
    fi
    echo "height: 0"
    case "$all" in
      *bank/balances*) if [[ "$all" == *g1n8* ]]; then echo 'data: "50000000ugnot"'
                       else printf 'data: %s\n' "${KEY_BALANCE-\"50000000ugnot\"}"; fi ;;
      *qpkgmeta_json*) echo "data: {\"status\":\"${PKG_STATE:-absent}\"}" ;;
      *:owner/*)       printf 'data: %s\n' "${OWNER_PAGE:-# Jobs}" ;;
      *:job/*)         printf 'data: # Job 1\n\n%s\n' "${JOB_PAGE-status **active**}" ;;
      *Totals*)        printf 'data: %s\n' "${TOTALS-(0 int64)}" ;;
      *Receipt*)       printf 'data: %s\n' "${RECEIPT-(\"\" string)}" ;;
      *)               echo 'data: ' ;;
    esac ;;
  maketx) echo "$*" >>"$HOME/sent"; echo "rejected by the stub"; exit 1 ;;
esac
STUB
chmod +x "$T/.gno/bin/gnokey"

fails=0
# expect NAME sent|nothing INPUT SCRIPT ARGS..., with the stub's settings in the environment
expect() {
  local name=$1 want=$2 input=$3 got=nothing; shift 3
  rm -f "$T/sent" "$T/matched"
  printf '%s\n' "$input" | HOME="$T" bash "$@" >"$T/out" 2>&1 || true
  [ ! -s "$T/sent" ] || got=sent
  if [ "$got" = "$want" ]; then echo "ok   $name"; else
    echo "FAIL $name: expected $want, got $got"; sed 's/^/     /' "$T/out"; fails=1; fi
}
JOBS="$SCRIPTS/live-mainnet-jobs.sh"; DEPLOY="$SCRIPTS/deploy-mainnet.sh"
export RPC=http://stub CHAIN=stub LOG="$T/log.md"
HAS_JOB='# Jobs

| [1](:job/1) | Tavern restock | active |'

expect "jobs: opens the first job when the chain says there is none"  sent    "" "$JOBS"
FAIL_ON=owner/        expect "jobs: an unreadable owner page opens nothing"        nothing "" "$JOBS"
OWNER_PAGE=" "        expect "jobs: an empty owner page opens nothing"             nothing "" "$JOBS"
OWNER_PAGE="$HAS_JOB" expect "jobs: an open job with no deposit is funded"         sent    "" "$JOBS"
OWNER_PAGE="$HAS_JOB" FAIL_ON=job/1    expect "jobs: an unreadable job page sends nothing" nothing "" "$JOBS"
OWNER_PAGE="$HAS_JOB" FAIL_ON=Totals   expect "jobs: an unreadable deposit sends nothing"  nothing "" "$JOBS"
# Answers that arrive but can't be understood are not "nothing there" either.
OWNER_PAGE="$HAS_JOB" JOB_PAGE="oops"  expect "jobs: a job page without a status sends nothing" nothing "" "$JOBS"
OWNER_PAGE="$HAS_JOB" TOTALS="oops"    expect "jobs: an odd deposit answer sends nothing"       nothing "" "$JOBS"
OWNER_PAGE="$HAS_JOB" TOTALS="(1 int64)" expect "jobs: a funded job gets its agent"              sent    "" "$JOBS"
OWNER_PAGE="$HAS_JOB" TOTALS="(1 int64)" FAIL_ON=job/1 FAIL_FROM=2 \
                      expect "jobs: a job page that fails later sends nothing"     nothing "" "$JOBS"
READY='status **active** g1agent g1seller'
OWNER_PAGE="$HAS_JOB" TOTALS="(1 int64)" JOB_PAGE="$READY" expect "jobs: a ready job gets paid from" sent "" "$JOBS"
for bad in "" "oops"; do
  OWNER_PAGE="$HAS_JOB" TOTALS="(1 int64)" JOB_PAGE="$READY" RECEIPT="$bad" \
                      expect "jobs: receipt answer '$bad' sends nothing"           nothing "" "$JOBS"
done
OWNER_PAGE="$HAS_JOB" TOTALS="(1 int64)" JOB_PAGE="$READY" FAIL_ON=Receipt \
                      expect "jobs: an unreadable receipt sends nothing"           nothing "" "$JOBS"
only_funding() { grep -q '^maketx send' "$T/sent" 2>/dev/null || { echo "FAIL $1"; fails=1; }; }
KEY_BALANCE='""'      expect "jobs: a key with no GNOT is funded"                  sent    "" "$JOBS"
only_funding "jobs: that send was the funding"
KEY_BALANCE='"5foo,100ugnot"' expect "jobs: a key with other coins too goes on"    sent    "" "$JOBS"
if grep -q '^maketx send' "$T/sent"; then echo "FAIL jobs: a key that has GNOT was funded again"; fails=1; fi
KEY_BALANCE='oops'    expect "jobs: an odd balance answer sends nothing"           nothing "" "$JOBS"
FAIL_ON=bank/balances expect "jobs: an unreadable balance sends nothing"           nothing "" "$JOBS"
CHAIN=gnoland-1       expect "jobs: mainnet needs the typed confirmation"          nothing "yes" "$JOBS"
CHAIN=gnoland-1       expect "jobs: mainnet goes on when it is typed"              sent    "mainnet" "$JOBS"
expect "deploy: sends when absent and confirmed"         sent    "mainnet" "$DEPLOY" policy
expect "deploy: needs the typed confirmation"            nothing "yes"     "$DEPLOY" policy
PKG_STATE=live        expect "deploy: never over a package already there"  nothing "mainnet" "$DEPLOY" policy
FAIL_ON=qpkgmeta_json expect "deploy: an unreadable package state sends nothing" nothing "mainnet" "$DEPLOY" policy
PAY="$SCRIPTS/live-pay.sh"; ARGS=(1 op g1seller 1 memo)
expect "pay: sends on the testnet"                       sent    "" "$PAY" "${ARGS[@]}"
GNO_CHAIN_ID=gnoland-1 expect "pay: never signs for mainnet"              nothing "" "$PAY" "${ARGS[@]}"
exit "$fails"
