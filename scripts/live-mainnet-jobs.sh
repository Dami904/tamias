#!/bin/bash
# Runs three demo jobs against the realm on Gno.land mainnet: buying (with a
# replay), refusals, and an approval. Spends real GNOT, so it is run by the
# maintainer only, never in CI and never from an agent session.
#
# Usage: bash scripts/live-mainnet-jobs.sh
#
# Safe to run again after a failure: every step first reads the chain and is
# skipped if it already happened, so nothing is opened, funded or paid twice.
# Each transaction sent is appended to docs/MAINNET-LOG.md.
#
# For a local chain, override RPC, CHAIN, KEYDIR, PASSFILE and LOG.
set -euo pipefail
export PATH="$HOME/.gno/bin:$PATH"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RPC="${RPC:-https://rpc.gno.land:443}"
CHAIN="${CHAIN:-gnoland-1}"
KEYDIR="${KEYDIR:-$HOME/.barkeep/keyring}"
PASSFILE="${PASSFILE:-$HOME/.barkeep/secrets/passphrase}"
LOG="${LOG:-$ROOT/docs/MAINNET-LOG.md}"
P="gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"

die() { echo "STOPPED: $*" >&2; exit 1; }

addr() { gnokey list -home "$KEYDIR" 2>/dev/null | sed -n "s/^[0-9]*\. $1 (local) - addr: \(g1[a-z0-9]*\) .*/\1/p"; }
OWNER=$(addr owner); AGENT=$(addr agent); SHOP=$(addr seller); HELPER=$(addr helper)
for v in OWNER AGENT SHOP HELPER; do [ -n "${!v}" ] || die "no key for $v in the keyring"; done
if [ "$CHAIN" = gnoland-1 ] && [ "$OWNER" != g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j ]; then
  die "the owner key is not the deployer's key"
fi

# ---- reading the chain ----
# A failed query stops the script: "could not read" must never look like "not done yet".
# `die` inside $(...) only ends that subshell, and `set -e` is off inside tests and
# `||`, so every read is assigned on its own line, ending in `|| exit 1`.
# scripts/test-chain-scripts.sh checks this.
query() { # path data
  local out
  out=$(gnokey query "$1" -data "$2" -remote "$RPC" 2>&1) || die "could not read the chain ($1 $2): $(echo "$out" | tail -2)"
  printf '%s\n' "$out" | sed -n '/^data: /,$p' | sed 's/^data: //'
}
render() { query vm/qrender "$P:$1"; }
evalr() { query vm/qeval "$P.$1"; }
balance() {
  local out
  out=$(gnokey query "bank/balances/$1" -remote "$RPC" 2>&1) || die "could not read a balance"
  out=$(printf '%s\n' "$out" | sed -n 's/^data: *//p' | tail -1 | tr -d '"')
  # Coins as in "5foo,100ugnot"; an account that holds nothing answers "".
  [ -z "$out" ] && { echo 0; return; }
  [[ "$out" =~ ^[0-9]+[a-zA-Z][^,]*(,[0-9]+[a-zA-Z][^,]*)*$ ]] || die "unexpected balance answer for $1"
  if [[ "$out" =~ (^|,)([0-9]+)ugnot(,|$) ]]; then echo "${BASH_REMATCH[2]}"; else echo 0; fi
}
# The id of the owner's job with this title, or nothing.
job_id() {
  local page
  page=$(render "owner/$OWNER") || exit 1
  case "$page" in "# Jobs"*) ;; *) die "unexpected answer for the owner's page" ;; esac
  printf '%s\n' "$page" | { grep -F "| $1 |" || true; } | sed -n 's/^| \[\([0-9]*\)\].*/\1/p' | head -1
}
status_of() {
  local page st; page=$(render "job/$1") || exit 1
  st=$(printf '%s\n' "$page" | sed -n 's/.*status \*\*\([a-z]*\)\*\*.*/\1/p' | head -1)
  [ -n "$st" ] || die "could not read the status of job $1"
  echo "$st"
}
on_job() { local page; page=$(render "job/$1") || exit 1; printf '%s\n' "$page" | grep -q -- "$2"; }
deposited() { local out; out=$(evalr "Totals($1)") || exit 1; printf '%s\n' "$out" | sed -n 's/^(\([0-9]*\) int64)$/\1/p' | head -1; }
# "STATE" of a payment, empty if there is none.
state_of() { # job agent op
  local out
  out=$(evalr "Receipt($1, \"$2\", \"$3\")") || exit 1
  printf '%s\n' "$out" | grep -q '^("[A-Z_]*" string)$' || die "unexpected Receipt answer for $3"
  printf '%s\n' "$out" | sed -n 's/^("\([A-Z_]*\)" string)$/\1/p' | head -1
}

# ---- sending ----
record() { # step, gnokey output
  local hash height result
  hash=$(printf '%s\n' "$2" | sed -n 's/^TX HASH: *//p' | head -1)
  height=$(printf '%s\n' "$2" | sed -n 's/^HEIGHT: *//p' | head -1)
  result=$(printf '%s\n' "$2" | sed -n 's/^("\([A-Z_]*\)" string)$/\1/p' | paste -sd' ' - | sed 's/ *$//')
  [ -f "$LOG" ] || printf '# Mainnet log\n\nWritten by `scripts/live-mainnet-jobs.sh` on `%s`. Realm `%s`.\n\n| Time (UTC) | Step | Result | Block | Tx hash |\n|---|---|---|---|---|\n' "$CHAIN" "$P" >"$LOG"
  echo "| $(date -u '+%Y-%m-%d %H:%M') | $1 | ${result:-ok} | ${height} | \`${hash}\` |" >>"$LOG"
  echo "   done: ${result:-ok}  ($hash)"
}

send_tx() { # step, key, gnokey maketx arguments...
  local step=$1 key=$2 out rc=0; shift 2
  echo "-> $step"
  out=$(gnokey maketx "$@" -broadcast -simulate test -chainid "$CHAIN" -remote "$RPC" \
    -home "$KEYDIR" -insecure-password-stdin "$key" <"$PASSFILE" 2>&1) || rc=$?
  if [ "$rc" != 0 ] || ! printf '%s\n' "$out" | grep -q 'OK!'; then
    printf '%s\n' "$out" | grep -iE 'error|panic|insufficient' | head -8 >&2
    die "\"$step\" did not go through. It may still land: wait a minute, then run the script again. It checks the chain before resending."
  fi
  record "$step" "$out"
}

call() { # step, key, func, send, args...
  local step=$1 key=$2 fn=$3 send=$4; shift 4
  local args=(); for a in "$@"; do args+=(-args "$a"); done
  send_tx "$step" "$key" call -pkgpath "$P" -func "$fn" ${send:+-send "$send"} "${args[@]}" \
    -gas-fee 41000ugnot -gas-wanted 40000000
}

# Sends GNOT only to an account that has none, so a re-run never tops up twice.
fund_key() { # name address ugnot
  local has; has=$(balance "$2") || exit 1
  if [ "$has" != 0 ]; then echo "== $1 key already has GNOT"; return; fi
  send_tx "Owner sends $(awk "BEGIN{print $3/1000000}") GNOT to the $1 key for fees and storage" owner \
    send -to "$2" -send "${3}ugnot" -gas-fee 11000ugnot -gas-wanted 10000000
}

open_job() { # title budget cap windowMax mode threshold; sets ID
  ID=$(job_id "$1") || exit 1
  if [ -z "$ID" ]; then
    call "Open job \"$1\"" owner OpenJob "" "$1" "$2" "$3" "$4" 3600 0 "$5" "$6" 0
    ID=$(job_id "$1") || exit 1
    [ -n "$ID" ] || die "job \"$1\" was opened but is not on the owner's page"
  fi
  echo "== job $ID: $1"
}
fund_job() { # id ugnot
  local has; has=$(deposited "$1") || exit 1
  [ -n "$has" ] || die "could not read the deposit of job $1"
  [ "$has" != 0 ] || call "Job $1: fund with $(awk "BEGIN{print $2/1000000}") GNOT" owner Fund "${2}ugnot" "$1"
}
add_agent() { # id limit canDelegate label
  on_job "$1" "$AGENT" || call "Job $1: add the agent (limit $(awk "BEGIN{print $2/1000000}") GNOT)" owner AddAgent "" "$1" "$AGENT" "$2" "$3" "$4"
}
add_shop() { # id
  on_job "$1" "$SHOP" || call "Job $1: allow-list the shop" owner AddPayee "" "$1" "$SHOP" shop "tavern shop"
}
# Pays (or is refused) and checks the realm answered as this demo expects.
pay() { # step id key agentAddr op payee ugnot memo expected
  local step=$1 id=$2 key=$3 who=$4 op=$5 payee=$6 amount=$7 memo=$8 want=$9 got
  got=$(state_of "$id" "$who" "$op") || exit 1
  if [ -z "$got" ]; then
    call "Job $id: $step" "$key" Pay "" "$id" "$op" "$payee" "$amount" "$memo"
    got=$(state_of "$id" "$who" "$op") || exit 1
  fi
  case "$got" in
    "$want") ;;
    PAID) [ "$want" = PENDING_APPROVAL ] || die "job $id $op: expected $want, the chain says $got" ;;
    *) die "job $id $op: expected $want, the chain says ${got:-nothing}" ;;
  esac
}

# ---- confirm ----
echo "Chain $CHAIN ($RPC)"
HAS=$(balance "$OWNER") || exit 1
echo "Owner $OWNER has $(awk "BEGIN{print $HAS/1000000}") GNOT"
FIRST=$(job_id "Tavern restock") || exit 1
if [ -z "$FIRST" ]; then
  [ "$HAS" -ge 20000000 ] || die "the owner needs at least 20 GNOT to start"
fi
if [ "$CHAIN" = gnoland-1 ]; then
  cat <<EOF

This spends real GNOT. About:
  8 GNOT to the agent key and 1.5 to the helper key (fees and storage),
  3 GNOT into the jobs (what is not paid out comes back when a job closes),
  4 to 6 GNOT of the owner's own fees and storage deposits.
EOF
  read -r -p "Type mainnet to go on: " answer
  [ "$answer" = mainnet ] || die "nothing sent"
fi

fund_key agent "$AGENT" 8000000
fund_key helper "$HELPER" 1500000

# ---- job 1: buying ----
open_job "Tavern restock" 1000000 500000 1000000 above 300000; J=$ID
ST=$(status_of "$J") || exit 1
if [ "$ST" != closed ]; then
  fund_job "$J" 1000000
  add_agent "$J" 800000 false "buyer"
  add_shop "$J"
  GOT=$(state_of "$J" "$AGENT" buy-joke) || exit 1
  if [ -z "$GOT" ]; then
    pay "the agent buys a joke for 0.1" "$J" agent "$AGENT" buy-joke "$SHOP" 100000 "A tavern joke" PAID
    call "Job $J: the same op id is sent again (nothing moves)" agent Pay "" "$J" buy-joke "$SHOP" 100000 "A tavern joke"
  fi
  pay "the agent buys a rumour for 0.2" "$J" agent "$AGENT" buy-rumour "$SHOP" 200000 "A rumour from the docks" PAID
  call "Job $J: close, and the unspent 0.7 GNOT comes back" owner Close "" "$J"
fi

# ---- job 2: refusals ----
open_job "Research sprint" 1000000 300000 1000000 never 0; J=$ID
ST=$(status_of "$J") || exit 1
if [ "$ST" != closed ]; then
  fund_job "$J" 1000000
  add_agent "$J" 500000 true "researcher"
  add_shop "$J"
  on_job "$J" "$HELPER" || call "Job $J: the agent hands a helper 0.1 of its own limit" agent SpawnHelper "" "$J" "$HELPER" 100000 false "scraper helper"
  pay "the helper asks for 0.2, over its limit" "$J" helper "$HELPER" helper-scrape "$SHOP" 200000 "Bulk scrape" DENIED
  pay "the agent asks for 0.4, over the per-payment cap" "$J" agent "$AGENT" over-cap "$SHOP" 400000 "Premium report" DENIED
  pay "the agent pays an address that is not allow-listed" "$J" agent "$AGENT" unlisted "$HELPER" 100000 "Side deal" DENIED
  GOT=$(state_of "$J" "$AGENT" while-paused) || exit 1
  if [ -z "$GOT" ]; then
    ST=$(status_of "$J") || exit 1
    [ "$ST" = paused ] || call "Job $J: the owner pauses the job" owner Pause "" "$J"
  fi
  pay "the agent asks while the job is paused" "$J" agent "$AGENT" while-paused "$SHOP" 100000 "A snack" DENIED
  call "Job $J: close, and the unspent 1 GNOT comes back" owner Close "" "$J"
fi

# ---- job 3: approvals, left open ----
open_job "Market watch" 2000000 1000000 2000000 above 300000; J=$ID
fund_job "$J" 1000000
add_agent "$J" 1500000 false "analyst"
add_shop "$J"
# Held payments wait 30 days instead of one, so one can still be seen waiting.
GOT=$(state_of "$J" "$AGENT" interview-2) || exit 1
if [ -z "$GOT" ]; then
  call "Job $J: held payments wait up to 30 days" owner SetApprovalWindow "" "$J" 2592000
fi
pay "the agent buys a dataset for 0.2" "$J" agent "$AGENT" dataset "$SHOP" 200000 "Validator uptime dataset" PAID
pay "the agent asks for 0.4, above the approval threshold" "$J" agent "$AGENT" interview-1 "$SHOP" 400000 "Expert interview" PENDING_APPROVAL
GOT=$(state_of "$J" "$AGENT" interview-1) || exit 1
if [ "$GOT" = PENDING_APPROVAL ]; then
  call "Job $J: the owner approves the 0.4 payment" owner Approve "" "$J" "$AGENT" interview-1
fi
pay "the agent asks for 1.0, more than its limit has left" "$J" agent "$AGENT" big-report "$SHOP" 1000000 "Full market report" DENIED
pay "the agent asks for 0.35, which waits for the owner" "$J" agent "$AGENT" interview-2 "$SHOP" 350000 "Follow-up interview" PENDING_APPROVAL

echo
echo "All three jobs are done. Job 3 stays open with a payment waiting."
JOBS=$(evalr "JobCount()"); echo "Jobs on the realm: $JOBS"
echo "Solvency (balance, owed): $(evalr "Solvency()" | tr '\n' ' ')"
echo "Page: https://${P%/tamias/v5}/tamias/v5:job/$J"
echo "Log: $LOG"
