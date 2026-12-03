# Limitations

This file lists what Tamias does not handle yet, or handles in a way that may surprise you. Each item says what happens
today and what we would change. Anything here that is not marked "measured" comes from reading the code.

## Rules

**The live Onyx deployment is older than the rate-window fix for approvals.**
In the source, `Approve` counts a held payment in the rate window at the time its coins leave (`policy.Recount`). If the
window is full, the payment stays held and `Approve` returns `PENDING_APPROVAL` with `RATE_LIMITED`. The realm deployed
on Onyx predates this. There, a held payment counts only at the time it was held, so approvals that arrive late can
send more than `WindowMax` within one window. Every payment still passes every other rule, and the job budget, the agent
limit and the deposit still hold. The fix goes live only with a new deployment.

**A held payment that never fits the window expires.**
If the window stays full until the payment's approval time runs out, the payment expires, and its reservation is
released like any other expiry.

**Approval re-checks what can change, not the limits that were reserved.**
When a payment is held, its amount counts right away against the agent's limit, the category budget and the job
budget, and those stay reserved. `Approve` re-checks job expiry, agent revocation, payee removal, the policy version,
the unspent deposit and the rate window. A change to the limits bumps the policy version, which voids held payments.

**A window always keeps at most 256 spends.**
If the owner sets a window length but no count limit, the window still gets a count limit of 256 (`MaxWindowCount`).
This keeps the list of recent spends bounded, so a `Pay` cannot run out of gas. It also means the 257th small payment
in one window is refused with a rate-limit reason, even though `WindowMax` was not reached.

**Changing the window length resets the window.**
`SetParams` with a new `WindowSecs` clears the recent spends, because entries recorded under the old length no longer
mean the same thing. Right after such a change, the new window starts empty.

**At most 64 payments can wait for approval per job.**
Further payments that would be held are refused with `TOO_MANY_PENDING`. This keeps `Close` cheap enough to finish, so
the owner's refund cannot run out of gas.

**Revoking an agent does not hand its limit back.**
Revocation is final, and whatever the agent carved out for helpers stays used in the parent's limit. To reuse the
room, the owner raises the parent's limit (`SetAgentLimit`) or adds a new agent.

**Strict carving.**
A helper's whole limit comes out of its parent's room when the helper is created, even if the helper never spends.
Delegation is at most 3 levels deep.

**Only GNOT.**
Jobs hold and pay `ugnot` only. GRC20 tokens and other denominations are refused by `Fund` and are not supported.

**Only a user key can fund a job.**
`Fund` uses `AssertOriginCall` and `OriginSend`, so the call must come straight from a user's transaction. A realm, such
as a DAO, can be an approver, but it cannot fund a job and in practice cannot own one.

**The owner cannot be changed.**
A job has no ownership transfer. If the owner key is lost, the job's unspent deposit cannot be refunded and stays in
the realm (counted as owed in `Solvency`).

**Coins sent outside `Fund` are not credited.**
Coins sent to the realm address directly, or with a call other than `Fund`, belong to no job. They stay in the realm,
and no function can recover them.

## Records and privacy

**Everything is public.**
Every payment and every refusal, with its memo, amount, payee and reason, can be read by anyone through `Render` and
`Receipt`. Do not put private data in memos or labels.

**Refusals of strangers are events only.**
A caller that is not an agent of the job is refused, but nothing is stored for it, so it cannot grow a job's state.
Its refusal shows up only in the transaction's events, not on the job's page.

**Job history grows without limit.**
Every paid or refused payment from a known agent is kept forever; nothing is pruned. A job's page shows only its
latest 20 decisions; older ones are reachable one at a time at `job/<id>/pay/<seq>`. The home page lists every job with
no paging, so it gets longer (and costlier to render) as jobs are opened.

**Pay costs more gas as a job gets older (measured).**
`Pay` used about 13M gas on a new job and about 16M after a few dozen payments on job 1. We have not found out why yet.
The live scripts ask for 30M gas, which leaves room to spare, but a very long-lived job should be watched.

## Upgrades

The realm has no admin, upgrade or migration function: nobody, including the deployer, can change a job's rules
except its owner through the functions above. We have not checked whether the chain lets the namespace owner deploy a
new version over the same path. A fixed version would be deployed at a new path, and owners would close their jobs on
the old one.

## Tavern Shop (demo seller)

- It runs as one process with a JSON file as its store. Running two copies on the same file is not supported.
- It trusts the RPC node it reads receipts from. A node that lies about a receipt could make it serve without being
  paid. Use an RPC node you trust.
- The claim token is a bearer secret. Anyone who holds it and the op can collect the item once, so it should only be
  sent over HTTPS outside a local demo.
- If a receipt can't be read ("unavailable"), the shop never serves and never treats the payment as unpaid. The buyer
  retries the claim later.
- Offers that are never claimed are dropped after 7 days.

## Operator (demo agent)

- It signs with `gnokey` through `scripts/live-pay.sh`, which reads the agent key from a local keyring. That is fine on
  the testnet, but not how a production agent should hold a key.
- Gemini (the model it calls) sees the goal and the shop content, but never a claim token or a key. Shop content is
  marked as untrusted data, and the model can only pay an op from an offer the operator fetched itself. This limits the
  damage of a prompt injection to buying items, from allowed shops, at their listed prices, within every local and
  on-chain cap.
- The journal is a local JSON file. If it is lost, the claim tokens of paid but uncollected items are lost too, and so
  is the item (the payment itself is still recorded on-chain).
- If a Gemini model is overloaded, the operator retries it and then moves to the next model in `GEMINI_MODEL`. If every
  model fails, the run stops. It never stops between a payment and its outcome: an unknown payment outcome is read back
  from the chain.

## Not done

- No mainnet deployment.
- No web interface besides the realm's own `Render` pages.
- No refund from a payee: Tamias makes sure a payment was allowed, not that the seller delivered.
