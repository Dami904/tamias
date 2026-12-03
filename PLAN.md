# Tamias: build plan for Gnome Tavern

Tamias (Ancient Greek ταμίας): the treasurer of a temple or city, who held the funds and paid out only what the rules allowed.
Here it is the treasurer your AI agents answer to.

This plan replaces `SCOPE.md` (Warrant). Written 2026-12-03. Deadline **2026-12-18 01:00 UTC**; we submit on **Dec 17**.

---

## 1. One line

**Give your AI agents a job and a budget, not your wallet.** One budget, many agents, every rule enforced by a Gno realm.

## 2. The problem (same as Bursar's, and it's real)

Put several agents on one job and budget control becomes a race: three agents each see 1.00 left and each spend 0.40,
so together they spend 1.20. Giving each agent a wallet doesn't fix it, and neither does checking the balance first. The check and
the spend must be one step, shared by every agent, enforced somewhere no agent, seller or server can talk its way past.

## 3. What we take from Bursar, and what changes on Gno

Bursar ([Dami904/bursar](https://github.com/Dami904/bursar), MIT, built for an Arc/Circle hackathon) is our reference. We write
our own code and credit it in the README as inspiration.

| Bursar (Arc, EVM) | Tamias (Gno) | Why it's better or simpler on Gno |
|---|---|---|
| Per-agent limits, delegation and categories live in a **server** API; only job-wide rules are on-chain | **Every rule lives in the realm**: per-agent, delegation, categories, job-wide | No trusted server. A compromised server can't drain anything because there is no server in the money path |
| Row locks + parallel-request tests to stop races | Gno transactions apply one at a time, so check-and-spend on realm state is atomic | The headline problem is solved by the chain's design |
| USDC in a vault, then a Circle wallet per payment | Native GNOT escrowed in the realm (verified in a spike) | One balance, no wrap step, no third-party wallet |
| EIP-712 approval signatures the vault verifies | The owner's own `Approve(op)` transaction is the approval | No signature scheme to get wrong |
| Hash-chained audit log anchored on-chain every 10 min | The realm state is the log; `Render` shows it | Nothing to anchor: it's already on-chain |
| Console web app (React) | `Render` pages + gnoweb's function-call pages first; a web UI only if time allows | Less to build |
| `bursar-mcp` (6 tools) | gnomcp (exists) + a Tamias skill file; own MCP only as stretch | Rides on Gno's own agent tooling, which they promote |
| x402 sellers via Circle facilitator | A demo seller that serves a request only after it sees a paid receipt in the realm | A small x402-like flow native to Gno |

Not ported: Circle wallets, Gateway nanopayments, x402 itself, EVM contracts, Postgres, the reconciler (no off-chain money state to reconcile).

## 4. Verified so far (v1.8.0 toolchain in WSL, local tests)

| Fact | Evidence |
|---|---|
| A realm can hold native ugnot sent with a call (`unsafe.OriginSend` + `runtime.AssertOriginCall`) and pay it out (`banker.NewBanker(banker.BankerTypeRealmSend, cur).SendCoins`) | `escrowspike` test passes |
| Operation ids: a repeated op returns the stored result and pays nothing | `escrowspike` |
| A refusal can be **returned** (not panicked), so it is recorded and survives the call | `escrowspike`, `warrantspike` (in-process; to confirm on Onyx) |
| The agent's identity is `cur.Previous().Address()`; a crossing function can return a value; `chain.Emit` works | both spikes |
| A realm can also spend a GRC20 allowance (`wugnot.TransferFrom`): an alternative "funds stay in the owner's wallet" mode | `warrantspike` |
| Onyx (`onyx-1`) is live; `wugnot`, GnoSwap, `r/sys/users`, `r/demo/profile`, `p/nt/treasury` are deployed | RPC queries |
| No agent marketplace, registry or agent-payment standard is live on Onyx | RPC probes + web search |

### Live on Onyx (2026-12-03)

The escrow spike is deployed at `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/escrowspike` (owner key) and exercised with real transactions:

| Call | Gas used | Storage | Result |
|---|---|---|---|
| addpkg | 4,335,857 | — | deployed; **parked** first, then **live** (Onyx's `code_submission_policy` is `inert`: every deploy waits for the package approver) |
| `Open(agent)` | 1,849,036 | 143 B (14,300 ugnot) | ok |
| `Fund` with 2 GNOT | 2,527,208 | 5 B | ok |
| `Pay` 0.3 GNOT | 3,148,161 | 149 B (14,900 ugnot) | paid; seller balance 300,000 ugnot |
| `Pay` same op again | 1,150,723 | 0 | replayed, nothing paid |
| `Pay` over the deposit | 2,201,956 | 151 B | **refused and stored on-chain** |
| `Pay` by a stranger | 2,078,534 | 147 B | **refused and stored on-chain** |

Takeaways: a payment costs about 3M gas plus about 0.015 GNOT of storage deposit per record. The 1 GNOT flat fee I used is far above the
floor (1 ugnot per 1,000 gas ≈ 0.003 GNOT), so real fees can be set much lower. The CLA gate (`r/sys/cla`) is **disabled** on Onyx.
`maketx run` is not allowed on Onyx, so scripts must use `call`.

Keys (testnet only, in WSL at `~/.barkeep/keyring`, secrets in `~/.barkeep/secrets`, never printed):
owner `g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j`, agent `g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka`, seller `g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq`.
Funding: Gno's agent faucet (`POST https://faucet-agent.onyx.testnets.gno.land/fund`), 50 GNOT per address per 24 h.

**Verified since:** gnomcp calling our realm with its own agent key (see docs/API_NOTES.md). **Still not verified:** the gnoweb function-call page (`$help`) with Adena on Onyx.

## 5. Product

### Roles
| Role | Who | Can do |
|---|---|---|
| Owner | Person or team wallet | Open jobs, fund, set rules, add agents and payees, approve, pause, close (refund) |
| Approver | Owner, or a wallet the owner adds | Approve or reject payments above the threshold |
| Agent | Any address: an AI agent's key, a person, or another realm | Request payments within its job; spawn helpers if allowed |
| Payee | Allow-listed address (person, shop, realm) | Gets paid |
| Anyone | Reads every page and receipt | Verify everything |

### Rules checked on every payment, in order (first failure is the reason)
1. `JOB_NOT_ACTIVE` (paused or closed)
2. `JOB_EXPIRED`
3. `AGENT_NOT_IN_JOB`
4. `AGENT_REVOKED` (itself or any ancestor)
5. `INVALID_AMOUNT` (<= 0)
6. `PAYEE_NOT_ALLOWED`
7. `PER_TX_CAP_EXCEEDED`
8. `AGENT_LIMIT_EXCEEDED` (its own limit and every ancestor's)
9. `CATEGORY_BUDGET_EXCEEDED`
10. `JOB_BUDGET_EXCEEDED`
11. `JOB_UNDERFUNDED` (spent + pending > deposited)
12. `RATE_LIMITED` (exact sliding window: no span of `windowSecs` ever holds more than the cap, plus a max count of payments)

All pass and amount > approval threshold → `PENDING_APPROVAL` (reserved, not paid). Otherwise → `PAID` in the same transaction.

### Payment states (much simpler than Bursar's, because paying is atomic)
`DENIED` (recorded) · `PAID` · `PENDING_APPROVAL` → `PAID` (approved) | `REJECTED` | `EXPIRED` (not approved in time; reservation released).

### Delegation
An agent with `canDelegate` may create a helper with a limit carved out of its own remaining limit (depth cap 3). Every payment is checked
Carving is strict: the helper's limit counts as used in the parent, so helpers can never be promised more than the parent has, and every
ancestor's limit holds by construction. Revoking a parent revokes its subtree.

## 6. Architecture

```
p/<ns>/tamias/policy      pure package: the 12 checks + window math. No state. Table-tested. Importable by others.
r/<ns>/tamias             realm: jobs, agents, payees, payments, approvals, escrow, Render pages, events
seller/  (Go or TS)        demo paid service: serves a resource only after it reads a PAID receipt for that op from the realm
operator/ (TS or Python)   AI operator: an LLM with tools (quote, pay, status, spawn helper) that signs with its own agent key
skill/                     a gnomcp skill file so any Claude Code / Cursor agent can use Tamias in plain language
web/ (stretch)             small Next.js console with Adena, only if Render pages are not enough
```

### Realm data (AVL trees, string keys zero-padded)
- `jobs`: id → Job{owner, status, expiresAt, budget, deposited, spent, reserved, perTxCap, approvalThreshold, windowCap, windowSecs, windowStart, windowSpent, policyVersion, approvers}
- `agents`: jobId/agentAddr → Agent{parent, limit, committed, canDelegate, revoked, label}
- `payees`: jobId/payeeAddr → Payee{category, label}; `categories`: jobId/cat → {limit, committed}
- `payments`: jobId/seq → Payment{op, agent, payee, amount, state, reason, memo, height, time}
- `ops`: jobId/op → seq (idempotency)
- Ledger is capped per job (oldest entries summarised) to bound storage. Who pays storage: the caller of the tx (measure first).
  **Done:** full records for the latest 100 decisions (and every held payment); older ones shrink to receipts that
  still answer replays; at most 10,000 decisions per job, then `HISTORY_FULL` (see docs/LIMITATIONS.md).

### Realm API (sketch)
Owner: `OpenJob(cur, params) id` · `Fund(cur, id)` (send GNOT with the call) · `SetLimits` · `SetBudget` · `AddAgent` · `RevokeAgent` ·
`AddPayee` · `RemovePayee` · `SetCategory` · `AddApprover` · `Pause` · `Resume` · `Close` (refunds unspent to owner; refuses while anything is pending).
Agent: `Pay(cur, jobId, op, payee, amount, memo) (state, reason)` · `SpawnHelper(cur, jobId, helper, limit, label)`.
Approver: `Approve(cur, jobId, op)` · `Reject(cur, jobId, op)`.
Reads: `Job`, `Remaining`, `Payment(jobId, op)` (sellers use this as the receipt check), `Render(path)`.

Every rule change bumps `policyVersion`; a pending approval made under an old version is voided (Bursar's StalePolicy idea).

### Render pages (the console and the audit log)
`/` live stats · `/job/<id>` budget bar, agents tree, payees, recent ✓ / ✗ / ⏳ rows · `/job/<id>/op/<op>` one decision with every check's result ·
`/agent/<addr>` an agent's record across jobs (the "track record" view). All user strings sanitised and length-capped.

### The demo seller ("Tavern Shop")
A tiny HTTP service with a few priced resources (a joke, a stock photo, a short report). Flow: agent asks → seller replies "402: pay X to
payee P with op O" → agent calls `Pay` on the realm → agent retries with op O → seller reads `Payment(jobId, O)` over RPC, sees `PAID`
to itself for X → serves. This is an x402-style handshake settled on Gno, without any third party.

## 7. Security

- No admin key, no upgrade path, no server in the money path.
- Default deny: unknown agent, payee or approver is refused.
- Checks, then effects, then the coin transfer last. A panic anywhere reverts the whole transaction.
- Policy refusals return codes and are recorded; only invariant breaks panic.
- Escrow is a honeypot: every job's funds sit in one realm. Mitigations: tiny realm surface, invariant tests (realm balance ≥ sum of
  unspent deposits; spent ≤ budget and ≤ deposited), owner `Pause` and `Close` always work, docs tell owners to fund only what they'll spend.
- Follow the Gno security guide: all logic types declared in the realm; no getters returning pointers to state; no caller-supplied callbacks;
  no stored `realm` values; `cur.IsCurrent()` on every crossing function; sanitise Render input.
- Run the 11-point AI review checklist and record the result in `docs/SECURITY.md`.

| If this is compromised | Worst case | What bounds it |
|---|---|---|
| One agent key | Spends up to its own limit, to allowed payees, within caps | Owner revokes it in one call |
| Owner wallet | That owner's jobs | Nothing: the owner is the root of trust |
| Seller service | Serves without payment (its own loss) | Can't touch funds |
| Operator machine | Same as its agent key | Agent limit; fresh key per run |

## 7b. Every known Bursar weakness, and how Tamias closes it

Sources: Bursar's `docs/LIMITATIONS.md`, `docs/THREAT_MODEL.md`, `docs/AUDIT-2026-10-07.md` (JV-xx) and the Olympix pre-audit
(`OLYMPIX_SUBMISSION.md` on branch `olympix-scan`, F-xx). Each row becomes a test in Tamias.

| Bursar weakness | Tamias answer | Test |
|---|---|---|
| F-01: a leaked operator key can credit another job's returned money to its own job | No operator and no off-chain refund path. Money only enters through `Fund` (attributed to the caller's job) and only leaves through `Pay`, `Close` or `Reject`/`Expire` releasing a reservation | Coins sent straight to the realm address (not via `Fund`) are never credited to any job; invariant holds |
| F-02 / JV-02: job ids can be squatted | The realm assigns ids from its own counter | Two owners opening jobs get distinct ids; no caller-chosen ids exist |
| F-03: a stablecoin issuer can freeze the vault | Native GNOT has no issuer freeze | — (documented; if GRC20 support is added later, it comes back) |
| F-04: refusals carry no context | Every refusal record stores job, agent, payee, amount, the failed rule, the limit and what was left | Refusal record fields asserted |
| F-05: the vault's own address accepted as payee or agent | Refuse the realm's own address (and the zero address) as payee, agent or approver | Negative tests |
| F-06: token address with no code | Native coin only; `Fund` rejects any denomination other than `ugnot` by panicking, so the coins never arrive | Multi-denom fund reverts |
| F-07: build target not pinned | `gnomod.toml` pins `gno = "0.9"`; CI uses the same Gno release as Onyx; the chain release is recorded in the README | CI step |
| F-09: credited amount vs received amount | Credit exactly `OriginSend().AmountOf("ugnot")` (what the chain moved) | Fund amount = balance delta |
| F-10: setters still run on a closed job | Every setter refuses with `JOB_CLOSED` | Negative tests |
| F-11–F-13: chain-time deadlines | Same, by design (block time); boundaries pinned by tests | Boundary tests |
| F-15: one long `release` function | Checks live in the pure `policy` package as an ordered list | Order test |
| JV-03: operator key can't be rotated | There is no operator key | — |
| JV-04: fixed window allows 2x the cap across a boundary | **Exact sliding window**: the realm keeps the recent spends themselves (bounded by a max count, ceiling 256), so no span of the window length ever holds more than the cap. (Bucketed windows were considered and rejected: they still allow 2x within one window length.) | `TestNoBoundaryBurst`, brute-force `TestNoSpanExceedsCap` (done) |
| JV-05: a refund doesn't give back window room | A rejected or expired reservation removes its own spend from the window | `TestReleaseGivesRoomBack` (done) |
| JV-07: threshold 0 means "approve everything" (confusing) | Explicit `approvalMode`: `never`, `above`, `always` | Each mode tested |
| JV-08: window cap below per-tx cap | Validated at `OpenJob` and every setter: `windowCap >= perTxCap`, `budget >= perTxCap`, agent limits within the budget | Validation tests |
| LIMITATIONS: per-agent limits, delegation and categories enforced only by the server | All enforced in the realm | Whole suite |
| LIMITATIONS: sibling helpers' limits can add up to more than the parent | **Strict carving**: a helper's limit is reserved out of the parent's unallocated limit, so siblings can never over-commit | Sibling test |
| LIMITATIONS: audit log editable until the next anchor | Every decision is chain state the moment it happens | — |
| LIMITATIONS: approvals only from ordinary wallets (EOA) | Approver can be any address, **including a realm**, so a DAO or multisig realm can approve | Realm-approver test |
| LIMITATIONS: demo approvals by a server-held key | Demo approver is a separate, labelled key that is approver only on the demo job | Documented in README |
| THREAT_MODEL: a compromised server drains every job to allowed payees | No server in the money path | — |
| THREAT_MODEL: prompt injection through seller content | Operator marks all seller content untrusted; payment tools take only typed arguments | Operator test with an injected seller reply |
| THREAT_MODEL: SSRF through the quote step | Operator fetches only origins listed as payees in the realm; blocks private addresses | Operator unit tests |

**New risks Tamias adds, and the answer:**
- Every job's GNOT sits in one realm (a honeypot): small surface, per-job accounting, invariant (realm balance ≥ sum of unspent deposits),
  owner `Pause`/`Close` always work, optional per-job deposit cap during beta.
- Storage grows with every record: cap the ledger per job and summarise old rows; callers pay their own storage deposit.
- Deploys are parked until approved on Onyx: deploy early, never on submission day.
- A realm can't be patched once live: version the path (`.../tamias/v1`), keep `v0` read-only if a fix is needed.

## 8. Tests (technical quality is 40% of the score)

- `policy` package: table tests for every check, boundary values, window rollover, the 2x boundary burst, delegation trees.
- Realm tests with owner / agent / helper / approver / stranger (`testing.SetRealm`, `testing.NewUserRealm`, `IssueCoins`, `SetOriginSend`).
- Filetests with `Events`, `Gas`, `Storage` directives for the main paths, so cost is pinned in the repo.
- Invariants checked after every test sequence: realm balance ≥ deposited − spent − refunded; spent ≤ budget; spent ≤ deposited.
- Attack list: stranger pays; revoked agent; revoked parent; helper over its limit while the job has room; over category; replayed op with a
  different amount; approval after rule change; approval by non-approver; close while pending; fund by a non-owner; fund via another realm;
  zero/negative/huge amounts; markup injection in labels and memos; oversized lists.
- Live proof on Onyx: a script that runs every scene and prints each tx hash, recorded in `docs/ONYX-LOG.md`.
- CI: `gno fmt -diff`, `gno lint`, `gno test` on every push.

## 9. Schedule (today is Wed Dec 3)

| Day | Work | Done when |
|---|---|---|
| Dec 3 | Your answers (section 13). Funded testnet keys (owner, agent, seller). Deploy both spikes to Onyx; measure gas and storage per pay | Cost table written |
| Dec 4–5 | `policy` package with full table tests | 100% of checks covered |
| Dec 6–8 | Realm core: jobs, funding, agents, payees, pay, refusals, ops, pause, close/refund, invariants | All realm tests green |
| Dec 9 | Approvals + delegation | Tests green |
| Dec 10 | Deploy to Onyx; Render pages | Live job page works |
| Dec 11 | Tavern Shop seller + receipt check | An agent buys something end to end |
| Dec 12 | AI operator + gnomcp skill | An LLM runs a job: buys, gets refused, waits for approval |
| Dec 13 | Attack tests, filetests, security checklist | `docs/SECURITY.md` |
| Dec 14 | README (evidence first), LIMITATIONS, THREAT_MODEL, Onyx log; public demo job. ~~Deploy v3~~ done Dec 3 (height 1598554, smoke test passed, see docs/API_NOTES.md) | Repo ready |
| Dec 15 | Record the demo video | Video uploaded |
| Dec 16 | Buffer + traction push | — |
| Dec 17 | Submit on DoraHacks | Submitted |

Cut order if we slip: web UI → own MCP → categories → delegation → seller (replace with plain address payees) → AI operator (scripted agent stays).
Never cut: policy tests, refusal records, approvals, Render job page, Onyx proof, README, video.

## 10. Traction plan (honest)

Retention prizes need real, non-team addresses (50 unique at month 3, 100 at month 6) and real transactions. Agents alone won't produce
that, so we also pitch the same realm to **humans who share money**:
- teams and DAOs giving contributors a budget,
- friend groups with a shared pot where each person has a limit,
- other Gnome Tavern builders: "give your agent a Tamias budget" (importing our `policy` package or calling `Pay` counts as another project using ours).

Channels: Gno Discord and X, Gnome Tavern participants, your own network. A public demo job anyone can watch. Metrics on the `/` page.
I can't promise the numbers; who you can reach decides this.

## 11. Demo video (about 2 minutes)

1. The problem in 15 seconds: three agents, one budget, overspend.
2. Open a job, fund it with GNOT, add two agents and the Tavern Shop.
3. The AI operator buys something: ✓ PAID, receipt, seller serves it.
4. A helper with a tiny limit tries a big buy: ✗ AGENT_LIMIT_EXCEEDED, nothing moved, the refusal is on-chain.
5. A purchase above the threshold waits; the owner approves from their wallet; it pays.
6. Owner pauses: every agent stops. Close: unspent GNOT comes back.
7. Every step's page on gnoweb and its tx on GnoScan.

## 12. Submission checklist (from the rules)

Deployed on Onyx testnet · public repo · README · demo video · genuine Gno component (the realm and package) · no "Gno" prefix in the name ·
original work (Bursar credited as inspiration; no code copied) · no faked usage.

## 13. What I need from you

Answered (2026-12-03): go ahead; gnokey keys made and funded; Gemini key later for the operator; GitHub `dami904`, which owns Bursar;
name **Tamias**; repo **public** now (`github.com/dami904/tamias`); comfortable with Go; we build and host the demo shop ourselves.

Still open:
1. **Audience** you can bring to try it (parked for now).

Note: the `tamias` folder lives in a temporary folder the app made for this session. The GitHub repo will be the durable copy, so push early.
Because Bursar is yours, reusing its design is fine, but Tamias must be a new build, credited in the README as built on the Bursar design.
