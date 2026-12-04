# Security review

What this covers: the realm `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5` (deployed at height
1619357, Dec 4 2026; v5 is v4 plus a home page that lists no jobs and an `owner/<address>` page; v3 at 1598554 has the same checklist fixes, v2 predates cases 2 and 11) and its rules package
`.../p/.../tamias/policy/v2`, checked against Gno's own review checklist for realms
([`docs/resources/gno-ai-contract-review.md`](https://github.com/gnolang/gno/blob/v1.8.0/docs/resources/gno-ai-contract-review.md),
v1.8.0, the release Onyx runs), and the attack list from [PLAN.md](../PLAN.md) section 8. Who is trusted and what each
compromised key can do is in [THREAT_MODEL.md](THREAT_MODEL.md). What is not handled is in [LIMITATIONS.md](LIMITATIONS.md).

This is a self-review by the authors, not an external audit. Before the v4 deploy, the code added since v3 (history
compaction into receipts, the 10,000-decision `HISTORY_FULL` cap, the per-agent-tree refusal budget, the checks view,
agent pages and the When column) was reviewed against the same checklist. Five fund-safety guards were deleted one at
a time, and the suite failed each time. Its two minor findings, both about storage and neither touching funds, are in
[LIMITATIONS.md](LIMITATIONS.md).

## Gno review checklist (11 cases)

| # | Case | Result | Where |
|---|---|---|---|
| 1 | Caller identity from `cur realm`, not an `address` parameter | Pass. Every crossing function starts with `enter(cur)`, which checks `cur.IsCurrent()` and takes the caller from `cur.Previous().Address()`. `address` parameters only name *other* parties (agent, payee, approver), never the caller | `guard.gno` `enter` |
| 2 | Payment guard: `IsUserCall()`, not `IsUser()` | Pass (fixed in this review). `Fund` trusts `OriginSend` only after `runtime.AssertOriginCall()` **and** `cur.Previous().IsUserCall()`, the pairing the stdlib documents. In v1.8.0 `AssertOriginCall` already rejects anything but a direct MsgCall, so the second check is defense in depth. No test can reach it (the test VM's `AssertOriginCall` refuses first), so it has no deletion test | `owner.gno` `Fund`; `z11_fund_via_realm` |
| 3 | No exported pointers to mutable state | Pass. No exported function returns a pointer. Readers return copies of plain values (`Receipt`, `Remaining`, `Totals`, `Solvency`, `JobCount`) | `read.gno` |
| 4 | No caller-supplied callbacks run with realm authority | Pass. No exported function takes a `func` | — |
| 5 | Interface parameters need a canonical-type check | N/A. No exported function takes an interface. Coins move only through the realm's own `banker.NewBanker(BankerTypeRealmSend, cur)` | `guard.gno` `send` |
| 6 | No stored `realm` values | Pass. Only addresses are stored (`realmAddr`, owners, agents, approvers) | `state.gno` |
| 7 | `/p/` types with callback iterators | Pass. The `avl.Tree` fields live in `Job` values that are reachable only through the unexported `jobs` tree. No exported function returns a `*Job` or a tree. Iteration callbacks are the realm's own closures | `state.gno` |
| 8 | `/p/` types with mutating methods returned as pointers | Pass, same reason as 7. The policy package's types (`Limit`, `Window`, `Spend`, `Params`, `Decision`) have only value-receiver methods and no pointer fields | `p/policy` |
| 9 | `chain/runtime/unsafe` next to `cur realm` | Pass, with two justified uses. `unsafe.OriginSend()` is the only way to read the coins a MsgCall carries, and it is guarded as in case 2. `unsafe.CurrentRealm()` runs once in `init` to learn the realm's own address. `unsafe.PreviousRealm` and `unsafe.OriginCaller` are never used, and `scripts/test.sh` fails if they appear | `owner.gno`, `read.gno`, `scripts/test.sh` |
| 10 | Render input sanitized | Pass. `Render` never writes its `path` back out; unknown paths give a fixed "Not found". Every caller-written string (titles, labels, categories, memos) goes through `esc()`, which escapes the markdown control characters. Control characters (newlines included) are refused on write by `mustText`, and lengths are capped | `render.gno`; `TestRender`, `TestTextInjection` |
| 11 | `GetCoins` to read one balance | Pass (fixed in this review). `Solvency` (also shown on the home page) used `GetCoins(realmAddr).AmountOf("ugnot")`. Anyone can send the realm junk denoms, so its cost was attacker-controlled. It now uses `GetCoin(realmAddr, "ugnot")`. `scripts/test.sh` fails if `GetCoins(` appears again; `TestJunkDenomsIgnored` checks the result | `read.gno` |

**The deployment on Onyx predates the fixes for cases 2 and 11.** Neither lets anyone take coins: case 2 was already
blocked by `AssertOriginCall`, and case 11 can only make `Solvency()` and the home page costly to read. They go live
with the next deployment.

## Tamias's own invariants

| Invariant | How it is held | Checked by |
|---|---|---|
| No coin leaves except a payment that passed every rule, or the owner's refund on `Close` | Coins leave only in `send`, called last in `Pay` (after `policy.Evaluate`), `Approve` (after the re-checks and `policy.Recount`) and `Close` (`owed()` to the owner) | Every realm test ends with `solvent(t, id)`; `TestPayAndRefusals`, `TestApprovals`, `TestPauseAndClose` |
| Realm balance ≥ what jobs are owed | Money enters only through `Fund`, credited with exactly what the MsgCall carried; stray coins are never credited | `solvent()`; `TestStrayCoinsNotCredited`; `Solvency()` on-chain |
| Spent + reserved ≤ budget and ≤ deposited; an agent's use plus carved helpers ≤ its limit | Every limit check is `amount > max - used` (no overflow); reservations count at hold time; strict carving | `solvent()`; `TestHugeAmounts`; `p/policy` tests |
| Default deny | Unknown job panics; unknown agent, payee, removed payee, or the realm itself is refused | `TestPayAndRefusals`; `z4_realm_payee` |
| An op pays at most once | Payments are keyed by agent and op; a repeat returns the stored result before any check or transfer, also after the record was compacted to a receipt | `TestPayAndRefusals`, `TestReplayWithDifferentTerms`, `TestCompactionKeepsReceipts`, `TestCompactionNeverTouchesHeld` |
| Every rule recomputed on-chain; approvals under older rules are void | `Approve` re-checks expiry, revocation, payee, policy version, deposit and the rate window at payout time | `TestApprovals`, `TestPayeeChangeVoidsHeld`, `TestStaleBeforeWindow`, `TestLateApprovalRespectsWindow` |
| Bounded work, so `Close` and `Pay` cannot be pushed out of gas | At most 64 held payments, 256 window entries, 10 approvers and 10,000 decisions per job, full records for only the latest 100; strangers and revoked agents are not stored | `TestPendingCapKeepsCloseBounded`, `TestBoundedLists`, `TestPayAndRefusals`, `TestHistoryFull`, `TestRevokedRefusalsNotStored` |

## Attack list

| Attack | Result | Test |
|---|---|---|
| Stranger pays | `AGENT_NOT_IN_JOB`, event only, nothing stored | `TestPayAndRefusals`, `z13_pay_events` |
| Revoked agent; revoked parent of a helper | `AGENT_REVOKED`, event only, nothing stored; held payments rejected | `TestApprovals`, `TestDelegation`, `TestRevokedRefusalsNotStored` |
| A known agent floods a job with refusals | Each is stored until the job holds 10,000 decisions; then `HISTORY_FULL`, nothing stored, and approvals, `Close` and the refund still work | `TestHistoryFull` |
| Replay an op whose record was compacted, with other terms | The receipt's result is returned; nothing moves | `TestCompactionKeepsReceipts` |
| Helper over its limit while the job has room | `AGENT_LIMIT_EXCEEDED` | `TestDelegation` |
| Spawn a helper bigger than the parent's room; delegate without permission | Panics | `z5_carve`, `z10_helper_no_delegate` |
| Over a category budget | `CATEGORY_BUDGET_EXCEEDED` | `TestCategoryBudget` |
| Replay an op with a different payee or amount; retry a refused op smaller | First result returned, nothing moves | `TestReplayWithDifferentTerms` |
| Approve after a rule change, after a payee change, by a non-approver | `STALE_POLICY`; panic for the non-approver | `TestApprovals`, `TestPayeeChangeVoidsHeld`, `z8_not_approver` |
| Approve late, when the rate window is full | Stays held, `RATE_LIMITED`, no coins | `TestLateApprovalRespectsWindow`, `TestDeferredApprovalThenRejectOrClose` |
| Close while payments are held; flood of held payments | Held payments rejected, refund paid; 65th hold refused | `TestPauseAndClose`, `TestPendingCapKeepsCloseBounded` |
| Fund someone else's job; fund through another realm; fund with another denom; fund to overflow | All panic | `z6_fund_stranger`, `z11_fund_via_realm`, `z3_fund_denom`, `z12_fund_overflow` |
| Zero, negative, `MinInt64`, `MaxInt64` amounts | `INVALID_AMOUNT`, or the first limit that fails; never an overflow | `TestPayAndRefusals`, `TestHugeAmounts` |
| Markdown or HTML in titles, labels, memos; newlines and control characters; over-long text | Escaped on display; refused on write | `TestRender`, `TestTextInjection`, `z9_bad_op` |
| Any change to a closed job; owner-only calls by others | Panics | `z2_closed_job`, `z1_owner_only` |
| Junk denoms sent to the realm | Ignored by `Solvency` | `TestJunkDenomsIgnored` |
| Window reset, then a held payment's release removes a look-alike spend | Fixed; no undercount | `TestResetWindowKeepsLookAlike` |

`z13_pay_events` and `z14_approve_events` pin the exact events and storage growth of the pay and approval paths, so a
change to what sellers and indexers see fails CI. Gas is not pinned, because the test VM's count varies by a few
hundred units between runs. Gas measured on Onyx is in [API_NOTES.md](API_NOTES.md).

## How to re-run

```bash
bash scripts/test.sh   # gno fmt, gno lint, the checklist patterns, every test and filetest
```

The reliability review of the approval-window change (a subagent pass, 2026-12-03) found no blocking issues. Its
non-blocking findings were fixed in the same change (the `ApprovalDeferred` event, the window-reset undercount, five
more tests).
