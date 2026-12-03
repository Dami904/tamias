<h1 align="center">Tamias</h1>

<p align="center"><b>The treasurer your AI agents answer to, on Gno.land.</b></p>

<p align="center">
  <a href="https://github.com/Dami904/tamias/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Dami904/tamias/actions/workflows/ci.yml/badge.svg"></a>
  <a href="#tests"><img alt="tests: 118 passing" src="https://img.shields.io/badge/tests-118%20passing-brightgreen"></a>
  <a href="LICENSE"><img alt="license: MIT" src="https://img.shields.io/badge/license-MIT-green"></a>
  <a href="https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"><img alt="live on Onyx testnet" src="https://img.shields.io/badge/live-Onyx%20testnet-blue"></a>
  <a href="https://github.com/gnolang/gno/releases/tag/v1.8.0"><img alt="Gno v1.8.0" src="https://img.shields.io/badge/Gno-v1.8.0-black"></a>
</p>

**Giving an AI agent a wallet is easy. Being able to say, afterwards, exactly what it was allowed to spend, what it
tried to spend, and why each "no" was a no — and to be sure no rule was skipped — is the hard part.**

Tamias is a Gno realm that holds GNOT for a job and pays it out for AI agents only within the rules the job's owner
set: per-agent limits, allowed payees, category budgets, a per-payment cap, an exact sliding rate window and human
approvals above a threshold. Every check runs on-chain at the moment of payment. Every refusal from a known agent is
stored on-chain with its reason, the limit that failed and what was left under it, so the job's page is its own audit
log.

[Judge in 60 seconds](#judge-in-60-seconds) · [Live proof](#live-proof-one-job-on-onyx) ·
[How it decides](#how-it-decides) · [Limitations](#limitations)

## Judge in 60 seconds

**Live:** the [v3 realm on Onyx](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3),
built from this repo's source, and its [job 1 page](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3:job/1),
which the proof below comes from. It is real chain state rendered by gnoweb, not a snapshot.

| | |
|---|---|
| Tests | **118 passing**: 63 Gno (49 unit + 14 filetests), 55 TypeScript |
| Rules checked on every payment | 12, in a fixed order; the first failure is the reason |
| Who has paid through it on Onyx | a scripted agent and an MCP agent (gnomcp) on v3; a Gemini-driven agent on v1 |
| Coins held vs owed, v3 | `Solvency()` → `(2000000, 2000000)` ugnot |
| Admin or upgrade keys | none |

Read it yourself, no key needed (needs [`gnokey`](https://docs.gno.land)):

```bash
R=https://rpc.onyx.testnets.gno.land:443
P=gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3
gnokey query vm/qrender -data "$P:job/1/pay/6" -remote $R   # a stored refusal, with its reason
gnokey query vm/qeval   -data "$P.Solvency()"   -remote $R   # balance held, ugnot owed to jobs
```

## Contents

- [Live proof: one job on Onyx](#live-proof-one-job-on-onyx)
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

## Live proof: one job on Onyx

> Job 1 holds 3 GNOT. Two agents spend from it: the demo agent (limit 2 GNOT) and an agent driven through gnomcp
> (limit 0.3 GNOT). Payments above 1 GNOT are refused; payments above 0.5 GNOT wait for the owner.

This is v3 job 1's page as the chain renders it (`vm/qrender`, read on Dec 3 2026, unedited apart from the head):

```text
# Job 1: Smoke test smoke-1796310748

Owner `g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j` · status **active** · rules v1

| Budget | Deposited | Spent | Held | Refunded |
|---|---|---|---|---|
| 3 GNOT | 3 GNOT | 1 GNOT | 0 GNOT | 0 GNOT |

Rules: per payment 1 GNOT · rate 2 GNOT per 3600s · approval: above 0.5 GNOT

## Agents

| Agent | Label | Limit | Used | Spent | |
|---|---|---|---|---|---|
| `g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka` | demo agent | 2 GNOT | 0.9 GNOT | 0.9 GNOT |  |
| `g1haethu4g2a3q78ufy4qw9chy539tv33yy7dfkl` | gnomcp agent | 0.3 GNOT | 0.1 GNOT | 0.1 GNOT |  |
...
## Latest decisions

| # | | Agent | Payee | Amount | Reason |
|---|---|---|---|---|---|
| [6](:job/1/pay/6) | ❌ | g1haethu…dfkl | g1dsg60f…l4cq | 0.25 GNOT | AGENT_LIMIT_EXCEEDED |
| [5](:job/1/pay/5) | ✅ | g1haethu…dfkl | g1dsg60f…l4cq | 0.1 GNOT |  |
| [4](:job/1/pay/4) | ✅ | g1087raw…7mka | g1dsg60f…l4cq | 0.1 GNOT |  |
| [3](:job/1/pay/3) | ✅ | g1087raw…7mka | g1dsg60f…l4cq | 0.6 GNOT |  |
| [2](:job/1/pay/2) | ❌ | g1087raw…7mka | g1dsg60f…l4cq | 1.5 GNOT | PER_TX_CAP_EXCEEDED |
| [1](:job/1/pay/1) | ✅ | g1087raw…7mka | g1dsg60f…l4cq | 0.2 GNOT |  |
```

And decision #6 on its own page (`:job/1/pay/6`):

```text
# ❌ DENIED

| Op | `mcp-2` |
| Agent | `g1haethu4g2a3q78ufy4qw9chy539tv33yy7dfkl` |
| Amount | 0.25 GNOT |
| Reason | **AGENT_LIMIT_EXCEEDED** |
| Limit | 0.3 GNOT |
| Left under it | 0.2 GNOT |
| Block | 1600050 |
| Rules version | 1 |
```

How to read it:

- **#1** paid 0.2 GNOT. The smoke test then sent the same op id again: the realm returned the stored `PAID` and moved
  nothing, which is why there is no second row for it.
- **#2** asked for 1.5 GNOT against a 1 GNOT per-payment cap. It was refused, and the refusal is a stored record — the
  transaction succeeded so that the "no" survives.
- **#3** (0.6 GNOT) was above the 0.5 GNOT approval threshold, so it was held. The owner's `Approve` re-ran every rule
  that could have changed, then paid it.
- **#4** is a Tavern Shop purchase by the operator in scripted mode (no model); **#5** and **#6** came from an agent using
  gnomcp, Gno's own MCP server. #6 asked for 0.25 GNOT with 0.2 GNOT left of its 0.3 GNOT limit, and the page says so.
- Not on the page: a stranger's `Pay` was refused with `AGENT_NOT_IN_JOB` and stored only as an event, so strangers
  cannot grow a job's state.
- Totals add up: 0.2 + 0.6 + 0.1 + 0.1 = 1 GNOT spent, 3 deposited, 2 owed, and `Solvency()` reports 2 GNOT held.

Every transaction above, with its height, gas and storage cost, is in [docs/API_NOTES.md](docs/API_NOTES.md).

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
    R["r/…/tamias/v3 realm<br/>holds GNOT, stores jobs and every decision"]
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
| [tamias_test.gno](gno/r/tamias/tamias_test.gno) | 23 | Pay and refusals, funding, approvals and expiry, delegation, pause and close, late approvals vs the window, solvency checks |
| [attack_test.gno](gno/r/tamias/attack_test.gno) | 5 | Replay with different terms, `MaxInt64`/`MinInt64` amounts, Markdown injection in pages, bounded lists, junk denoms |
| [history_test.gno](gno/r/tamias/history_test.gno) | 7 | Old records shrink to receipts that still answer replays; held payments are never compacted; the 10,000-decision cap; real reasons at the cap; per-agent-tree refusal budget; revoked agents not stored; Close after compaction |
| `z1`–`z14` [filetests](gno/r/tamias) | 14 | Owner-only calls, closed jobs, bad denoms, funding through another realm, overflow, exact events and storage of `Pay` and `Approve` |
| [seller/test](seller/test) | 42 | 402 offers, claim tokens, receipt parsing; an unreadable receipt is "unavailable", never "unpaid" |
| [operator/test](operator/test) | 13 | The model cannot pay an op it made up, injected shop text cannot make it pay, spend caps, unknown outcomes read back from the chain, Gemini fallback |
| **Total** | **118** | |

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

- **Staged:** job 1 was opened by [scripts/live-smoke.sh](scripts/live-smoke.sh), and its refusals were
  triggered on purpose: #2 asks for 1.5 GNOT against a 1 GNOT cap, #6 asks for 0.25 GNOT with 0.2 GNOT left. The shop
  is a demo seller and its items are jokes and rumours.
- **Real:** every row on the job page is a real transaction on Onyx, decided by the deployed realm code. Heights, gas
  and storage for each are in [docs/API_NOTES.md](docs/API_NOTES.md). The Gemini run (on the retired v1, before the
  v2 deploy) made its own choices: it bought two items and skipped a third it could no longer afford.
- **Earlier deployments:** v3 (height 1598554, Dec 3 2026) is this repo's source. The same sequence first ran on
  [v2 job 1](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2:job/1) with the same
  results; v3 adds four fixes: `Fund` also requires `IsUserCall` (checklist case 2), `Solvency` reads one denom
  (case 11), the window is stored as `[]int64`, and window resets are tracked by sequence.
- **Measured locally:** the gas-versus-history numbers come from a local `gnodev` chain with Onyx's gas prices, not
  from Onyx.

## Pages

| Path on the realm | Shows |
|---|---|
| `:` (home) | Realm balance vs owed (solvent or not), totals (jobs, agent seats, decisions, refusals, GNOT paid), and every job |
| `:job/<id>` | Rules, totals, agents, payees, categories, latest 20 decisions |
| `:job/<id>/pay/<seq>` | One decision: op, agent, payee, amount, state, reason, limit and what was left, block, and all 12 checks with which passed, which failed and which never ran. An older decision past the latest 100 shows as compacted (its receipt is kept) |
| `:agent/<addr>` | One agent's record across jobs: limits, spend, role, revoked or not, and its latest 20 decisions |

The checks view, the agent page and history compaction (with its 10,000-decision cap) are in this repo's source and its
tests; they are not yet on the deployed v3.

### Web app (`web/`)

A landing page and an owner's desk over the same realm. Everything shown is read straight from the Onyx RPC in the
browser, so it is chain state, not a copy. Owner actions (open, fund, add agents and payees, pause, close, approve,
reject) are signed in the Adena wallet; the site never holds a key.

| Route | Shows |
|---|---|
| `#/` | Landing: live treasury numbers, the twelve checks one by one, a real refusal from the chain as a receipt |
| `#/app` | The desk: solvency, totals, every job, an audit log of the latest decisions |
| `#/app/inbox` | Payments held for approval across all jobs |
| `#/app/new` | Open a job in three steps: rules (checked like `ValidateParams`), sign in Adena, fund it |
| `#/app/job/<id>` | A job: decision queue, the selected receipt with all 12 checks, rules, agents, payees, owner actions |
| `#/app/job/<id>/pay/<seq>` | The same desk with one decision open; Approve / Reject when it is held |
| `#/agent/<addr>` | One agent across jobs: limits, use, and its decisions |
| `#/verify` | Asks `Receipt(job, agent, op)` the way a seller does before delivering |

Old `#/job/...` links still work. Adena signing is built from the realm's exported signatures and unit-tested for the
exact message it sends, but has not yet been run against a real Adena extension.

The check rail is worked out from the stored state and reason (the checks stop at the first failure), so it works on
the deployed v3 too. A test reads `gno/p/policy/policy.gno` and fails if the site's list of checks drifts from it.

## Limitations

- **Testnet only.** No mainnet deployment.
- **GNOT only.** GRC20 tokens and other denominations are refused.
- **Everything is public.** Memos, amounts, payees and reasons can be read by anyone; don't put private data in them.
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
web/                 read-only explorer: live realm pages, check rail, receipt check
skill/tamias/        Claude Code skill for paying through gnomcp
scripts/
  test.sh            gno fmt, lint, checklist patterns, test
  deploy-onyx.sh     deploys a package to Onyx (needs a funded key)
  live-*.sh / .mjs   live runs against Onyx: smoke test, pay, shop purchase
docs/                API_NOTES, LIMITATIONS, THREAT_MODEL, SECURITY
PLAN.md              build plan and schedule
```

## Run it locally

```bash
# Gno: the gno CLI v1.8.0 on PATH (or in ~/.gno/bin), and GNOROOT at a gno checkout of the same tag
git clone --depth 1 --branch v1.8.0 https://github.com/gnolang/gno.git ~/gno-root
bash scripts/test.sh

# TypeScript: Node 22+ and pnpm
pnpm install
pnpm lint && pnpm typecheck && pnpm test && pnpm build

# The web explorer against the live v3 realm, at http://localhost:5173
pnpm --filter @tamias/web dev

# Tavern Shop against the live v3 realm (SHOP_ADDRESS must be a payee of your job)
SHOP_ADDRESS=g1... pnpm --filter @tamias/seller dev

# Operator: scripted (no model), or Gemini-driven with GEMINI_API_KEY set in .env
pnpm --filter @tamias/operator dev --scripted joke
pnpm --filter @tamias/operator dev "Buy a joke and a rumour"
```

Paying needs an agent key in your local `gnokey` keyring that is an agent of a funded job; the `live-*` scripts and
the operator never run in CI. To use Tamias from an MCP agent, copy [skill/tamias/SKILL.md](skill/tamias/SKILL.md)
to `.claude/skills/tamias/` and run gnomcp with the `testnet` profile.

## Attribution

- [Gno](https://github.com/gnolang/gno) and the Onyx testnet, including gnoweb, `gnokey` and gnodev.
- [gnomcp](https://docs.gno.land), Gno's MCP server.
- [Gemini API](https://ai.google.dev) by Google, for the operator's model.
- [Vitest](https://vitest.dev) (MIT), [TypeScript](https://www.typescriptlang.org) (Apache-2.0),
  [Biome](https://biomejs.dev) (MIT / Apache-2.0).
- The design follows [Bursar](https://github.com/Dami904/bursar), by the same author, rewritten from scratch for Gno;
  its review findings are cited in the code (`Bursar F-01` and so on).
- Built with the help of an AI coding agent (Claude Code). The design, every on-chain run and every number here were
  checked against the code, the tests and the chain.

## License

[MIT](LICENSE).
