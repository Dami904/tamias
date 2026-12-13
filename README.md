<p align="center"><img src="web/public/tamias-mark.svg" alt="Tamias logo: a treasury pillar on a green seal" width="120"></p>

<h1 align="center">Tamias</h1>

<p align="center"><b>The treasurer your AI agents answer to, on Gno.land.</b></p>

<p align="center">
  <a href="https://github.com/Dami904/tamias/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Dami904/tamias/actions/workflows/ci.yml/badge.svg"></a>
  <a href="#tests"><img alt="tests: 259 passing" src="https://img.shields.io/badge/tests-259%20passing-brightgreen"></a>
  <a href="LICENSE"><img alt="license: MIT" src="https://img.shields.io/badge/license-MIT-green"></a>
  <a href="https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"><img alt="live on Onyx testnet" src="https://img.shields.io/badge/live-Onyx%20testnet-blue"></a>
  <a href="https://github.com/gnolang/gno/releases/tag/v1.8.0"><img alt="Gno v1.8.0" src="https://img.shields.io/badge/Gno-v1.8.0-black"></a>
</p>

**Giving an AI agent a wallet is easy. Being able to say, afterwards, exactly what it was allowed to spend, what it
tried to spend, and why each "no" was a no — and to be sure no rule was skipped — is the hard part.**

Tamias is a Gno realm that holds GNOT for a job and pays it out for AI agents only within the rules the job's owner
set: per-agent limits, allowed payees, category budgets, a per-payment cap, an exact sliding rate window and human
approvals above a threshold. Every check runs on-chain at the moment of payment. Every refusal from a known agent is
stored on-chain with its reason, the limit that failed and what was left under it, so the job's page is its own audit
log.

[Judge in 60 seconds](#judge-in-60-seconds) · [Verify in 30 seconds](#verify-it-yourself-in-30-seconds) · [Live proof](#live-proof-every-scene-on-onyx) ·
[How it decides](#how-it-decides) · [Limitations](#limitations)

## Judge in 60 seconds

**Live:** the [v5 realm on Onyx](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5), built from this repo's source. Two jobs show its work:
- [Job 1](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1) is the [live proof](#live-proof-every-scene-on-onyx). It ran every demo scene and is now closed and refunded.
- [Job 2](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) is a realistic job that is still open. A Gemini-driven agent bought from the Tavern Shop there. A 1.2 GNOT payment was held for the owner; its approval window closed on Dec 5, so it can no longer be approved.

These are real chain state, rendered by gnoweb, not snapshots.

**Web app:** [tamias-gno.vercel.app](https://tamias-gno.vercel.app) reads the same realm straight from the Onyx RPC
in your browser. Owner actions, and `Pay` on the shop page, are signed in Adena. **Tavern Shop:**
[tamias-gno.vercel.app/shop](https://tamias-gno.vercel.app/shop), the demo seller's shelf: take an offer, pay it from
your own job (Adena, or the shown `gnokey` command), and the item unlocks only once the chain shows `PAID`. Its API
([tamias-tavern-shop.onrender.com](https://tamias-tavern-shop.onrender.com/catalog)) is on Render's free plan, so the
first request after it has been idle takes about a minute.

| | |
|---|---|
| Tests | **259 passing**: 64 Gno (50 unit + 14 filetests), 195 TypeScript |
| Rules checked on every payment | 12, in a fixed order; the first failure is the reason |
| Demo scenes proven on Onyx v5 | 14 transactions, each with its hash, in [docs/ONYX-LOG.md](docs/ONYX-LOG.md) |
| Who has paid through it on Onyx | a scripted agent and the helper it delegated to, and a Gemini-driven agent buying from the hosted shop (v4, v5); an MCP agent via gnomcp (v3) |
| Admin or upgrade keys | none |

### Verify it yourself in 30 seconds

Nothing to install and no key: `curl` and `base64` ask the Onyx RPC directly. Paste this into any POSIX shell (macOS,
Linux, WSL or Git Bash):

```bash
q() { # q <path> <data>: ask the Onyx RPC, print the realm's answer
  curl -s https://rpc.onyx.testnets.gno.land -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"abci_query\",\"params\":{\"path\":\"$1\",\"data\":\"$(printf %s "$2" | base64 | tr -d '\n')\"}}" |
    grep -o '"Data": *"[^"]*"' | cut -d'"' -f4 | base64 -d; echo
}
R=gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5
q vm/qeval "$R.Solvency()"            # 1. coins the realm holds, coins it owes to jobs (ugnot)
q vm/qeval "$R.Totals(2)"             # 2. job 2: deposited, spent, held for approval, refunded
q vm/qeval "$R.Receipt(2, \"g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka\", \"shop-report-610cbc0a94c0ee66\")"  # 3. a stored refusal
q vm/qrender "$R:job/2/pay/9"         # 4. the same refusal, with all 12 checks
```

What it printed on Dec 4 2026 (the first lines of 4 shown):

```text
(2100000 int64)
(2100000 int64)
(3900000 int64)
(1800000 int64)
(1200000 int64)
(0 int64)
("DENIED" string)
("g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq" .uverse.address)
(600000 int64)
# ❌ DENIED
...
| Reason | **AGENT_LIMIT_EXCEEDED** |
| Limit | 3.5 GNOT |
| Left under it | 0.5 GNOT |
```

1. The realm holds exactly what it owes: 2.1 GNOT, all of it job 2's (3.9 deposited − 1.8 spent; the 1.2 held for
   approval is still counted: its approval window has closed, and it stays reserved until it is cleared).
2. Job 2's totals add up to that.
3. The Gemini agent's third buy was refused, and the refusal is stored under its op. Asking `Pay` again with that op
   returns this same answer and moves nothing.
4. The refusal names the rule that failed, its limit and what was left: the agent asked for 0.6 GNOT with 0.5 left.

**Try to break it:** [tamias-gno.vercel.app/lab](https://tamias-gno.vercel.app/lab) lets you throw attacks at
the demo job: a stranger, an unlisted payee, a payment over the cap or past the agent's limit, a negative or int64-max
amount, a replayed op, an agent approving its own held payment. The live realm answers each one with the same twelve
checks `Pay` runs, on the job's current state. Two read-only queries; nothing is signed.

With [`gnokey`](https://docs.gno.land) the same reads are `gnokey query vm/qeval -data "$R.Solvency()" -remote
https://rpc.onyx.testnets.gno.land:443`.

## Contents

- [Live proof: every scene on Onyx](#live-proof-every-scene-on-onyx)
- [The problem](#the-problem)
- [What was built](#what-was-built)
- [Architecture](#architecture)
- [How it decides](#how-it-decides)
- [Tests](#tests)
- [Engineering decisions](#engineering-decisions)
- [What is staged and what is real](#what-is-staged-and-what-is-real)
- [Pages](#pages)
- [Limitations](#limitations)
- [Tech stack](#tech-stack)
- [Project layout](#project-layout)
- [Run it locally](#run-it-locally)
- [Attribution](#attribution)
- [License](#license)

## Live proof: every scene on Onyx

> Job 1 holds 2 GNOT. A lead agent (limit 1.5 GNOT) may hand part of its limit to helpers. Payments above 1 GNOT
> are refused, and payments above 0.5 GNOT wait for the owner.

`scripts/live-proof.sh` ran each scene of the demo against v5 as a real transaction on Dec 4 2026. The 14 hashes are
in [docs/ONYX-LOG.md](docs/ONYX-LOG.md). This is the job's decision list as the chain renders it (`vm/qrender`,
unedited):

```text
## Latest decisions

| # | | Agent | Payee | Amount | Reason | When (unix) |
|---|---|---|---|---|---|---|
| [4](:job/1/pay/4) | ❌ | g1087raw…7mka | g1dsg60f…l4cq | 0.1 GNOT | JOB_NOT_ACTIVE | 1796387594 |
| [3](:job/1/pay/3) | ✅ | g1087raw…7mka | g1dsg60f…l4cq | 0.6 GNOT |  | 1796387581 |
| [2](:job/1/pay/2) | ❌ | g1huzx7j…ljus | g1dsg60f…l4cq | 0.3 GNOT | AGENT_LIMIT_EXCEEDED | 1796387577 |
| [1](:job/1/pay/1) | ✅ | g1087raw…7mka | g1dsg60f…l4cq | 0.2 GNOT |  | 1796387567 |

```

And decision #2 on its own page (`:job/1/pay/2`):

```text
# ❌ DENIED

[Job 1](:job/1) · decision #2

| | |
|---|---|
| Op | `proof-1796387549-2` |
| Agent | [`g1huzx7jpy7e5skyjpel9h8zqc95prakvwngljus`](:agent/g1huzx7jpy7e5skyjpel9h8zqc95prakvwngljus) |
| Payee | `g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq` |
| Amount | 0.3 GNOT |
| Category | shop |
| Memo | Bulk scrape |
| Reason | **AGENT_LIMIT_EXCEEDED** |
| Limit | 0.1 GNOT |
| Left under it | 0.1 GNOT |
| Block | 1619378 |
| Time (unix) | 1796387577 |
| Rules version | 1 |
```

How to read it:

- **#1** paid 0.2 GNOT. The script then sent the same op id again. The realm returned the stored `PAID` and moved
  nothing, which is why there is no second row.
- **#2**: the lead agent made a helper with 0.1 GNOT carved out of its own limit, and the helper asked for 0.3 GNOT.
  The job had room, but the helper's limit did not, so it was refused. The refusal is a stored record: the
  transaction succeeded so that the "no" survives. Every check up to the failing one is shown, along with the limit
  and what was left.
- **#3** (0.6 GNOT) was above the 0.5 GNOT approval threshold, so it was held. The owner's `Approve` re-ran every rule
  that could have changed, then paid it.
- **#4**: the owner paused the job, and the agent's next payment was refused with `JOB_NOT_ACTIVE`. The owner then
  closed the job, and the unspent 1.2 GNOT went back to the owner. The job page now says **closed** · spent 0.8 ·
  refunded 1.2.
- Not on the page: the shop's own key tried to pay and was refused with `AGENT_NOT_IN_JOB`. That refusal is stored
  only as an event, so strangers cannot grow a job's state.
- Totals add up: 0.2 + 0.6 = 0.8 spent, 2 deposited, 1.2 refunded. `Totals(1)` returns `(2000000, 800000, 0, 1200000)`.

**An AI agent on job 2, buying from the hosted shop.** With Gemini choosing the steps, the operator first read its
remaining room (0.85 GNOT). It bought a joke (0.1) and a rumour (0.25) from the Tavern Shop running on Render, and
the shop served each one only after reading the paid receipt in the realm. Then it asked for the 0.6 report. The realm refused with `AGENT_LIMIT_EXCEEDED` (1.8 used + 1.2
held + 0.6 > 3.5), and the agent reported the refusal instead of retrying. It ran the same way on v4 and on v5. See
[docs/ONYX-LOG.md](docs/ONYX-LOG.md) and
[docs/API_NOTES.md](docs/API_NOTES.md#v4-job-2-seeded-job-and-a-gemini-driven-run-dec-4-2026).

Every transaction, with its height, gas and storage cost, is in [docs/API_NOTES.md](docs/API_NOTES.md).

## The problem

You want an agent to buy things for you: an API call, a dataset, a report from another agent. If you hand it a key with
money behind it, the only limit is the balance, and the only record is a list of transfers that says nothing about the
ones it was stopped from making. If you put the rules in the agent's own code, they hold exactly as long as the agent
behaves, and a prompt injection is precisely the moment it doesn't. What you want is a treasurer that is not the agent:
it holds the money, knows the rules, pays only what they allow, and writes down every refusal where nobody can edit it.

## What was built

- **The realm** ([gno/r/tamias](gno/r/tamias)): jobs, funding, `Pay`, approvals, helper agents, pause, close and
  refund, plus Markdown pages for every job and decision.
- **The rules package** ([gno/p/policy](gno/p/policy)): pure functions with no state and no coins. Anyone can import
  it to apply the same rules.
- **Tavern Shop** ([seller](seller)): a demo paid service. It answers `402` with an offer and serves only after the
  chain shows that op as `PAID` to the shop for the exact price.
- **Operator** ([operator](operator)): an AI agent (Gemini) that shops and pays through Tamias with its own key, using
  typed tools only.
- **Tamias skill for gnomcp** ([skill/tamias/SKILL.md](skill/tamias/SKILL.md)): lets any MCP agent pay through Tamias,
  with idempotent op ids and the meaning of each refusal.

**An owner funds a job and sets rules; an agent asks the realm to pay a shop; the realm pays or refuses and records
why; the shop serves only on an on-chain `PAID` receipt.**

## Architecture

```mermaid
flowchart TD
  subgraph people["Keys"]
    O["Owner key<br/>OpenJob · Fund · SetParams · AddAgent · AddPayee<br/>Approve · Reject · Pause · Close"]
    A["Agent key<br/>Pay(job, op, payee, amount, memo)"]
  end
  subgraph chain["Onyx (gno.land)"]
    R["r/…/tamias/v5 realm<br/>holds GNOT, stores jobs and every decision"]
    P["p/…/tamias/policy/v2<br/>Evaluate · window · carving (pure)"]
    R -- "Request facts" --> P
    P -- "Decision" --> R
  end
  subgraph off["Off-chain demo"]
    OP["Operator<br/>Gemini + typed tools"]
    MCP["gnomcp<br/>any MCP agent"]
    S["Tavern Shop<br/>402 offers, claim tokens"]
  end
  O --> R
  OP -- "signs with gnokey" --> A
  MCP -- "gno_call" --> A
  A --> R
  R -- "GNOT, only on PAID" --> S
  OP -- "offer / claim over HTTP" --> S
  S -- "Receipt() via RPC qeval" --> R
```

| Where | What it does |
|---|---|
| [policy.gno](gno/p/policy/policy.gno) | The 12 ordered checks; overflow-safe comparisons (`amount > limit - used`) |
| [window.gno](gno/p/policy/window.gno) | Exact sliding rate window: `Prune`, `Release`, `Recount` |
| [params.gno](gno/p/policy/params.gno) | Rule validation and strict carving of helper limits |
| [pay.gno](gno/r/tamias/pay.gno) | `Pay`, `Approve`, `Reject`, `Expire`, `SpawnHelper` |
| [owner.gno](gno/r/tamias/owner.gno) | Job setup, `Fund`, rule changes, `Pause`, `Close` and refund |
| [read.gno](gno/r/tamias/read.gno) | `Receipt`, `Remaining`, `Totals`, `Solvency`, `JobCount` |
| [render.gno](gno/r/tamias/render.gno) | Pages, with user text escaped |
| [guard.gno](gno/r/tamias/guard.gno) | `enter(cur)`, owner and open-job checks, input validation, overflow-checked sums, `send` |

Who is trusted, and what each compromised key can do: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## How it decides

`Pay` gathers the facts and asks `policy.Evaluate`, which runs these checks in order. The first one that fails is the
reason.

1. `JOB_NOT_ACTIVE`: the job is paused or closed.
2. `JOB_EXPIRED`: the job's end time has passed.
3. `AGENT_NOT_IN_JOB`: the caller is not an agent of this job (default deny).
4. `AGENT_REVOKED`: the agent, or any agent above it, was revoked.
5. `INVALID_AMOUNT`: zero or negative.
6. `PAYEE_NOT_ALLOWED`: not on the job's payee list, removed, or the realm itself.
7. `PER_TX_CAP_EXCEEDED`: above the per-payment cap.
8. `AGENT_LIMIT_EXCEEDED`: above what is left of the agent's own limit.
9. `CATEGORY_BUDGET_EXCEEDED`: above what is left of the payee's category budget.
10. `JOB_BUDGET_EXCEEDED`: above what is left of the job budget (paid + held).
11. `JOB_UNDERFUNDED`: more than the owner has actually deposited and not yet committed.
12. `RATE_LIMITED`: the sliding window has no room (amount or count) at this block time.

If every check passes, the payment is paid at once, or held for an approver when the job's approval mode says so.

| Situation | What happens |
|---|---|
| Same agent sends the same op again | The stored result is returned; no coins move, whatever the new arguments say |
| A stranger calls `Pay` | `DENIED AGENT_NOT_IN_JOB`, emitted as an event, nothing stored |
| A known agent is refused | `DENIED` with reason, limit and what was left, stored forever; the tx succeeds |
| Payment needs approval | `PENDING_APPROVAL`; its amount is reserved against every limit until decided |
| Owner approves, a rule changed meanwhile | `REJECTED` with that reason (`STALE_POLICY`, `AGENT_REVOKED`, …); reservation released |
| Owner approves, rate window full right now | Stays `PENDING_APPROVAL` with `RATE_LIMITED`; nothing changes; approve again later |
| Nobody decides in time | Anyone can call `Expire`; `EXPIRED`, reservation released |
| 64 payments already held | `DENIED TOO_MANY_PENDING`, so `Close` always fits in a block |
| Owner calls `Close` | Every held payment is rejected; the unspent deposit goes back to the owner |
| Coins sent to the realm outside `Fund` | Credited to no job |

`Approve` never trusts the verdict from when the payment was held: it re-checks job expiry, revocation, payee, the
rules version, the unspent deposit and the rate window at the moment the coins leave. Full table of `Approve` results:
[docs/API_NOTES.md](docs/API_NOTES.md#approve-return-values-v2).

## Tests

| Suite | Tests | What it proves |
|---|---|---|
| [policy_test.gno](gno/p/policy/policy_test.gno) | 4 | Check order, the first failure wins, `Explain` shows every check, approval modes |
| [window_test.gno](gno/p/policy/window_test.gno) | 6 | No burst across a window boundary, no span above the cap, count limit, release and recount |
| [params_test.gno](gno/p/policy/params_test.gno) | 4 | Rule validation, strict carving among siblings and depth |
| [tamias_test.gno](gno/r/tamias/tamias_test.gno) | 24 | Pay and refusals, funding, approvals and expiry, delegation, pause and close, late approvals vs the window, solvency checks, a home page that lists no jobs and an owner page with only that owner's jobs |
| [attack_test.gno](gno/r/tamias/attack_test.gno) | 5 | Replay with different terms, `MaxInt64`/`MinInt64` amounts, Markdown injection in pages, bounded lists, junk denoms |
| [history_test.gno](gno/r/tamias/history_test.gno) | 7 | Old records shrink to receipts that still answer replays; held payments are never compacted; the 10,000-decision cap; real reasons at the cap; per-agent-tree refusal budget; revoked agents not stored; Close after compaction |
| `z1`–`z14` [filetests](gno/r/tamias) | 14 | Owner-only calls, closed jobs, bad denoms, funding through another realm, overflow, exact events and storage of `Pay` and `Approve` |
| [seller/test](seller/test) | 44 | 402 offers, claim tokens, receipt parsing, browser preflight; an unreadable receipt is "unavailable", never "unpaid" |
| [operator/test](operator/test) | 13 | The model cannot pay an op it made up, injected shop text cannot make it pay, spend caps, unknown outcomes read back from the chain, Gemini fallback |
| [client/test](client/test) | 105 | Parsing the realm's pages exactly (and refusing anything else), the check rail against `policy.gno`, advice for every code the realm can return (read from its Gno source), the lab's 16 expression-injection attempts refused, its verdicts in `Pay`'s order, the exact `MsgCall` for `Pay` and `Approve`, a wallet sees only its own jobs and approvals |
| [web/test](web/test) | 33 | Routes, the exact `MsgCall` sent to Adena, malformed arguments refused before signing, amounts and dates, delegation only when the owner ticks it, shop offers that don't match the realm or listed price refused before signing |
| **Total** | **259** | 64 Gno, 195 TypeScript (plus 2 live lab tests that run only with `LIVE_ONYX=1`) |

```bash
bash scripts/test.sh                                         # gno fmt, gno lint, checklist patterns, gno test
pnpm lint && pnpm typecheck && pnpm test && pnpm build       # TypeScript
```

Both run in [CI](.github/workflows/ci.yml) on every push, with the gno binary pinned to v1.8.0 and checksum-checked.
The TypeScript tests use a fake chain and a fake model; the realm tests run the real realm code in Gno's test VM. Every
on-chain result in this README comes from Onyx, not from a fake. The realm tests check that the realm holds at least
what it owes after their payment sequences (24 such checks), and the newer guards were checked by deleting them and watching a test fail. The Gno security checklist, case by case: [docs/SECURITY.md](docs/SECURITY.md).

## Engineering decisions

- **Refusals return, they don't panic.** A panic reverts the transaction, and the refusal record with it. `Pay` returns
  `DENIED` and commits, so the "no" is on-chain.
- **Strangers are not stored.** Storing every stranger's refusal would let anyone grow a job's state for the price of a
  fee. They get an event instead.
- **Rules live in a pure package.** The realm gathers facts; `policy` decides. The same code judges `Pay` and
  `Approve`, and anyone can import it to preview a decision.
- **An exact sliding window, not buckets.** Fixed buckets allow twice the limit across a bucket boundary.
  `TestNoBoundaryBurst` fails if that comes back.
- **Late approvals count when the coins leave.** A payment approved hours later is counted in the window at approval
  time, so approvals cannot be used to burst past the rate limit.
- **Every comparison is `amount > limit - used`.** No sum is ever formed, so no amount, however large, can overflow
  its way past a limit (`TestHugeAmounts`).
- **Bounded everything.** At most 64 held payments, 256 window entries, 10 approvers and 10,000 decisions per job, so
  `Close`, `Pay` and the refund can never run out of gas.
- **Old records shrink to receipts; they are never deleted.** Deleting an old record would let its op pay again, so
  beyond the latest 100 decisions a record shrinks to state, reason, payee and amount, which still answers replays and
  `Receipt`. Held payments are never shrunk. Each owner-added agent's tree may store 100 refusals; past that its
  refusals are events only, so one agent cannot fill a job's history and lock the others out.
- **Helper limits are carved strictly.** An agent can create helpers, but their whole limit comes out of its own room
  at once, so the tree can never promise more than the parent had.
- **The window is stored as two `[]int64`, not `[]struct`.** On Gno every struct in a slice is its own stored object;
  measuring showed that cost about 120K gas per live entry on every `Pay`.
- **Funding only from a user's own transaction.** `Fund` requires an origin call and `IsUserCall`, so another realm
  cannot spend the user's attached coins on their behalf. (In Gno v1.8.0 the origin check alone already refuses
  `maketx run`; the second check stays in case a later release loosens it.)
- **Window resets are told apart by sequence, not time.** Several transactions can share one block second, so a hold
  made just after a reset is recognised by its sequence number (`TestHoldAfterResetSameSecond`).
- **No admin key.** Nobody, including the deployer, can change a job's rules except its owner.

## What is staged and what is real

- **Staged:** job 1 (on v4 and again on v5) was run by [scripts/live-proof.sh](scripts/live-proof.sh) and job 2 was opened by
  [scripts/live-seed.sh](scripts/live-seed.sh), and their refusals were triggered on purpose: a helper asks beyond
  its 0.1 GNOT limit, a 2 GNOT payment meets a 1.5 GNOT cap, 0.1 GNOT goes to an unlisted payee, and a payment is sent
  to a paused job. The shop is a demo seller and its items are jokes, rumours and a short report.
- **Real:** every row on the job page is a real transaction on Onyx, decided by the deployed realm code. Heights, gas
  and storage for each are in [docs/API_NOTES.md](docs/API_NOTES.md). The Gemini runs on job 2 made their own
  choices: it bought two items, then asked for a third that the realm refused, and it reported the refusal.
- **Deployments:** v5 (height 1619357, Dec 4 2026) is this repo's source. It is v4 with a private home page
  (totals only) and an `owner/<address>` page. v4 (height 1616846) added the checks view, agent pages, history
  compaction with its 10,000-decision cap, and a When column. v3 (height 1598554) still serves the smoke test and
  the gnomcp run. The same sequence first ran on
  [v2 job 1](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2:job/1) with the same
  results; v3 adds four fixes: `Fund` also requires `IsUserCall` (checklist case 2), `Solvency` reads one denom
  (case 11), the window is stored as `[]int64`, and window resets are tracked by sequence.
- **Measured locally:** the gas-versus-history numbers come from a local `gnodev` chain with Onyx's gas prices, not
  from Onyx.

## Pages

| Path on the realm | Shows |
|---|---|
| `:` (home) | Realm balance vs owed (solvent or not) and totals (jobs, agent seats, decisions, refusals, GNOT paid). It lists no jobs |
| `:owner/<addr>` | One owner's jobs, newest first (at most 50), read from an index of that owner's jobs only |
| `:job/<id>` | Rules, totals, agents, payees, categories, latest 20 decisions |
| `:job/<id>/pay/<seq>` | One decision: op, agent, payee, amount, state, reason, limit and what was left, block, and all 12 checks with which passed, which failed and which never ran. An older decision past the latest 100 shows as compacted (its receipt is kept) |
| `:agent/<addr>` | One agent's record across jobs: limits, spend, role, revoked or not, and its latest 20 decisions |


### Web app (`web/`)

A landing page and an owner's desk over the same realm. Everything shown is read straight from the Onyx RPC in the
browser, so it is chain state, not a copy. Owner actions (open, fund, add agents and payees, pause, close, approve,
reject) are signed in the Adena wallet; the site never holds a key.

| Route | Shows |
|---|---|
| `/` | Landing: live treasury numbers, the twelve checks one by one, a real refusal from the chain as a receipt |
| `/app` | The desk: your jobs once Adena is connected (only the demo job before that), solvency, an audit log |
| `/app/inbox` | Payments held for approval in your jobs (the demo job without a wallet) |
| `/app/new` | Open a job in three steps: rules (checked like `ValidateParams`), sign in Adena, fund it |
| `/app/job/<id>` | A job: decision queue, the selected receipt with all 12 checks, rules, agents, payees, owner actions |
| `/app/job/<id>/pay/<seq>` | The same desk with one decision open; Approve / Reject when it is held |
| `/agent/<addr>` | One agent across jobs: limits, use, and its decisions |
| `/verify` | Asks `Receipt(job, agent, op)` the way a seller does before delivering |
| `/lab` | Try to break it: pick an attack (a stranger, an unlisted payee, over the cap, past the limit, a negative or int64-max amount, a replay, an agent approving itself) or write your own, and the live realm answers with the checks `Pay` would run. Two read-only queries; nothing is signed |
| `/shop` | The Tavern Shop: take an offer, check it against your job, pay it in Adena or with the shown `gnokey` command, and collect once the receipt reads `PAID` |

Old `/job/...` links still work. Adena signing is built from the realm's exported signatures and unit-tested for the
exact message it sends, but has not yet been run against a real Adena extension.

The check rail is worked out from the stored state and reason (the checks stop at the first failure), so it also works on
older deployments such as v3. A test reads `gno/p/policy/policy.gno` and fails if the site's list of checks drifts from it.

## Limitations

- **Testnet only.** No mainnet deployment.
- **GNOT only.** GRC20 tokens and other denominations are refused.
- **Private from browsing, not from the chain.** Each job's budget is its own: only its agents can spend from it and
  only its owner can change it. The realm's home page lists no jobs, and the web app shows a wallet only its own
  jobs (without a wallet, only the public demo job). But Onyx is a public chain: anyone who knows a job's number can
  read its page, including memos, amounts, payees and reasons. Titles, labels and memos are optional, so leave them
  blank or use a reference instead of private text. Hiding amounts and payees would need encryption or
  zero-knowledge proofs, which Tamias does not have.
- **A job holds at most 10,000 decisions.** Past that it refuses new payments with `HISTORY_FULL` and the owner opens a
  new job (the refund still works). Records past the latest 100 keep only state, reason, payee and amount. Shrinking
  them costs 4-6M more gas per `Pay` (about 28M at the 300th payment, measured locally) and halves the storage
  deposit each payment locks. A known agent can spend its tree's 100 stored refusals; after that its refusals are
  events only.
- **The owner cannot be changed,** and only a user key (not a realm) can fund a job.
- **Revoking an agent does not hand back its limit;** the owner raises the parent's limit instead.
- **Tamias checks that a payment was allowed, not that the seller delivered.** There is no refund from a payee.
- **The demo agent signs with a local keyring key** through `gnokey`, fine for a testnet but not how a production
  agent should hold a key.

The full list, with what we would change: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Tech stack

- **Chain:** Gno v1.8.0 on the Onyx testnet (`onyx-1`); `gno.land/p/nt/avl/v0` for state.
- **Agents:** Gemini API (`gemini-3.1-flash-lite` first, with fallbacks) for the operator; gnomcp 0.13.1 for MCP
  agents.
- **Off-chain:** TypeScript (strict), Node 22+, pnpm 11 workspace, Vitest, Biome.
- **Web:** React 19, Vite 5, TypeScript strict; Space Grotesk, Inter and JetBrains Mono from Google Fonts.
- **CI:** GitHub Actions; Gno and Node jobs on every push and pull request.

## Project layout

```text
gno/
  p/policy/          rules package: ordered checks, sliding window, carving, validation
  r/tamias/          the realm: state, pay, owner actions, reads, pages, tests, filetests
seller/              Tavern Shop: 402 offers, claim tokens, receipt check
operator/            AI agent: Gemini, typed tools, journal
client/              tamias-client: reads, receipts, the 12 checks, advice per code, the lab, checked MsgCalls
web/                 web app: landing page, owner desk (Adena signing), receipt check, the lab
skill/tamias/        Claude Code skill for paying through gnomcp
docker/              images for the one-command local setup (gnodev + keys + seed, web)
docker-compose.yml   chain, keys, seed and web app on one command
scripts/
  test.sh            gno fmt, lint, checklist patterns, test
  dev-keys.sh        throwaway keys for the local chain (docker compose)
  dev-seed.sh        seeds the local chain like Onyx job 2 (docker compose)
  deploy-onyx.sh     deploys a package to Onyx (needs a funded key)
  deploy-render.mjs  deploys the Tavern Shop to Render (needs a Render key in .env)
  live-*.sh / .mjs   live runs against Onyx: proof of every scene, seeding, smoke test, pay,
                     shop purchase, making a testnet key
docs/                API_NOTES, ONYX-LOG, LIMITATIONS, THREAT_MODEL, SECURITY
```

## Run it locally

### One command (Docker)

```bash
docker compose up --build
```

Then open http://localhost:5173 (the web app: desk, verify, Try to break it, the shop on port 8787), http://localhost:8888 (gnoweb, the
realm's own pages) or http://localhost:26657 (RPC). It starts a local gnodev chain from the Gno v1.8.0 release (the one
Onyx runs; binaries checksum-verified) with this repo's policy package and realm. It makes three throwaway keys, whose
recovery phrases are never printed or kept, and seeds a demo job the same way Onyx job 2 was seeded: six buys, one
held for approval, then a refusal over the agent's limit. Nothing touches Onyx or a real key. The chain lives in
memory: `docker compose down -v` and up again starts over. Checked from a clean start on Docker 29 (linux/amd64).

### By hand

```bash
# Gno: the gno CLI v1.8.0 on PATH (or in ~/.gno/bin), and GNOROOT at a gno checkout of the same tag
git clone --depth 1 --branch v1.8.0 https://github.com/gnolang/gno.git ~/gno-root
bash scripts/test.sh

# TypeScript: Node 22+ and pnpm
pnpm install --frozen-lockfile
pnpm lint && pnpm typecheck && pnpm test && pnpm build

# The web app against the live v5 realm, at http://localhost:5173
pnpm --filter @tamias/web dev

# Tavern Shop against the live v5 realm (SHOP_ADDRESS must be a payee of your job)
SHOP_ADDRESS=g1... pnpm --filter @tamias/seller dev

# Operator: scripted (no model), or Gemini-driven with GEMINI_API_KEY set in .env (copy .env.example)
pnpm --filter @tamias/operator dev --scripted joke
pnpm --filter @tamias/operator dev "Buy a joke and a rumour"
```

Paying needs an agent key in your local `gnokey` keyring that is an agent of a funded job; the `live-*` scripts and
the operator never run in CI. To use Tamias from an MCP agent, create `.claude/skills/tamias/` and copy
[skill/tamias/SKILL.md](skill/tamias/SKILL.md) into it, and run gnomcp with the `testnet` profile.

## Use it from code: `tamias-client`

[client/](client) is a dependency-free TypeScript package (Node 20+ and browsers) that the web app itself uses:
receipts, job pages, the 12 checks, `retryable`/`nextAction` advice for every code the realm returns, the read-only
lab, and checked `MsgCall`s for `Pay` and `Approve`. Published on npm as
[`tamias-client`](https://www.npmjs.com/package/tamias-client) (`npm install tamias-client`). Examples in
[client/README.md](client/README.md); each was run from `npm install tamias-client` in an empty project against Onyx.

## Attribution

- [Gno](https://github.com/gnolang/gno) and the Onyx testnet, including gnoweb, `gnokey` and gnodev.
- [gnomcp](https://docs.gno.land), Gno's MCP server.
- [Gemini API](https://ai.google.dev) by Google, for the operator's model.
- [Vitest](https://vitest.dev) (MIT), [TypeScript](https://www.typescriptlang.org) (Apache-2.0),
  [Biome](https://biomejs.dev) (MIT / Apache-2.0), [React](https://react.dev) (MIT), [Vite](https://vite.dev) (MIT).
- [Adena](https://www.adena.app), the Gno wallet the web app asks to sign owner actions.
- The design follows [Bursar](https://github.com/Dami904/bursar), by the same author, rewritten from scratch for Gno;
  its review findings are cited in the code (`Bursar F-01` and so on).
- Built with the help of an AI coding agent (Claude Code). The design, every on-chain run and every number here were
  checked against the code, the tests and the chain.

## License

[MIT](LICENSE).
