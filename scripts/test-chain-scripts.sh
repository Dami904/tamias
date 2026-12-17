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
    if [ -n "${FAIL_ON:-}" ] && [[ "$all" == *"$FAIL_ON"* ]]; then echo "rpc timeout"; exit 1; fi
    echo "height: 0"
    case "$all" in
      *bank/balances*) echo 'data: "50000000ugnot"' ;;
      *qpkgmeta_json*) echo "data: {\"status\":\"${PKG_STATE:-absent}\"}" ;;
      *:owner/*)       printf 'data: %s\n' "${OWNER_PAGE:-# Jobs}" ;;
      *:job/*)         printf 'data: # Job 1\n\nstatus **active**\n' ;;
      *Totals*)        printf 'data: (0 int64)\n' ;;
      *Receipt*)       printf 'data: ("" string)\n' ;;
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
  rm -f "$T/sent"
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
FAIL_ON=bank/balances expect "jobs: an unreadable balance sends nothing"           nothing "" "$JOBS"
CHAIN=gnoland-1       expect "jobs: mainnet needs the typed confirmation"          nothing "yes" "$JOBS"
CHAIN=gnoland-1       expect "jobs: mainnet goes on when it is typed"              sent    "mainnet" "$JOBS"
expect "deploy: sends when absent and confirmed"         sent    "mainnet" "$DEPLOY" policy
expect "deploy: needs the typed confirmation"            nothing "yes"     "$DEPLOY" policy
PKG_STATE=live        expect "deploy: never over a package already there"  nothing "mainnet" "$DEPLOY" policy
FAIL_ON=qpkgmeta_json expect "deploy: an unreadable package state sends nothing" nothing "mainnet" "$DEPLOY" policy
exit "$fails"
