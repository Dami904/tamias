# Limitations

This file lists what Tamias does not handle yet, or handles in a way that may surprise you. Each item says what happens
today and what we would change. Anything here that is not marked "measured" comes from reading the code.

## Rules

**Late approvals are counted when coins leave.**
`Approve` counts a held payment in the rate window at the time its coins leave (`policy.Recount`). If the window is
full, the payment stays held and `Approve` returns `PENDING_APPROVAL` with `RATE_LIMITED`. The first deployment (paths
without `/v2`) did not do this and is retired; it can still be read on-chain, and its jobs can still be closed.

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

**Private from browsing, not from the chain.**
Since v5 the realm's home page lists no jobs, and the web app shows a wallet only the jobs it owns (without a wallet,
only the project's demo job). But every payment and every refusal, with its memo, amount, payee and reason, can still
be read by anyone who asks for a job's page or `Receipt`: Gno.land and Onyx are public chains, and job numbers count up from 1.
Titles, labels and memos are optional; leave them blank or use a reference instead of private text. Hiding amounts
and payees would need encryption or zero-knowledge proofs.

**Refusals of strangers and revoked agents are events only.**
A caller that is not an agent of the job, or whose agent (or an agent above it) was revoked, is refused, but nothing
is stored for it, so it cannot grow a job's state. Its refusal shows up only in the transaction's events, not on the
job's page. The same goes for refusals past an agent tree's budget: each owner-added agent's tree (it and its
helpers) may store 100 refusals; after that its refusals are events only, so one agent cannot fill the job's history.

**Compacted receipts are tested in one transaction only.**
A shrunk record is stored as a struct value (`opReceipt`) in the same tree as live sequence numbers. Replays and
`Receipt` on compacted ops pass in the test suite, which runs in one transaction; no job on Onyx has yet made the
101 decisions needed to compact one, so loading a compacted receipt in a later transaction is not yet observed live.

**Full records can sit above 100 after many holds are decided at once.**
Compaction shrinks one record per new decision. If many held payments (at most 64) are decided together, the job
keeps up to that many extra full records until later decisions catch up. This costs storage, not funds.

**A job stores at most 10,000 decisions; older ones shrink to receipts.**
A job keeps full records (memo, category, limit and what was left, block, time, approver) for its latest 100
decisions and every held payment. Older decided ones shrink to a receipt: state, reason, payee and amount. A receipt
still answers `Receipt` and replays, so an op still pays at most once, but its page only says it was compacted. Once a
job has stored 10,000 decisions (paid, refused or held), `Pay` refuses with `HISTORY_FULL` as an event only and stores
nothing; approvals, `Close` and the refund still work, and the owner opens a new job. A known agent can use up that
room with refusals (each costs it a fee and storage) until the owner revokes it. A job's page shows only its
latest 20 decisions; older ones are reachable one at a time at `job/<id>/pay/<seq>`. An agent's page
(`agent/<addr>`) lists its latest 20 decisions found among each job's latest 200, so an agent that last acted long ago
in a busy job may show none there.

**Records cost GNOT on mainnet.**
Each stored decision locked 0.4 to 0.7 GNOT of its caller's key as a storage deposit, refusals included.

**Pay costs more gas as a job gets older (measured), up to the cap.**
From the 101st decision on, each `Pay` also shrinks an old record (about 4-6M more gas, half the storage deposit; see
API_NOTES). The figures below were measured before compaction existed:
Each payment adds a node to two AVL trees (by sequence number and by op), and the store charges per object read and
written, so `Pay` gas grows with the log of a job's history: about 1.4M more per doubling. Live window entries add a
little on top (about 1.2M at 40 entries). Measured on a local gnodev chain (v1.8.0 gas prices), 3600 s window: 12.6M for the
1st payment, 22.6M for the 100th, 27.3M for the 256th. The live scripts ask for 40M gas. gnomcp simulates first, so it
asks for what each call needs. The older v2 deployment stores the window as structs and costs more per live entry
(about 24.8M by the 40th payment with a window, against 20.4M on v3).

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
- The hosted copy (tamias-tavern-shop.onrender.com) is on Render's free plan. It sleeps after about 15 idle minutes,
  and its disk is not kept across restarts or redeploys. An offer that was paid but not yet claimed when it restarts
  can't be collected there; the payment itself is still on-chain. For anything beyond the demo, set
  `SHOP_DATA_FILE` to a persistent disk.

- The shop page keeps an offer's claim token in the browser's local storage. Another browser can't collect it, and
  anyone who can read that storage can. Clearing site data after paying loses the pickup; the payment stays on-chain.
- Once a payment may have been sent, the shop page keeps that offer's job and agent, so it can't be paid again from
  another job, in any tab of that browser. Two minutes later, if the chain shows no such payment, the page can unlock
  it. The lock lives in the browser only, and doesn't cover a payment sent from a terminal.
- Paying through Adena from the shop page has not been tried with a real wallet. The offer, check, terminal-payment,
  refusal and collection steps were run end to end on the local chain.
- The shop's API allows calls from any origin. It has no cookies or sessions, and anyone can ask it for offers.

## Operator (demo agent)

- It signs with `gnokey` through `scripts/live-pay.sh`, which reads the agent key from a local keyring. That is fine on
  the testnet, but not how a production agent should hold a key.
- Gemini (the model it calls) sees the goal and the shop content, but never a claim token or a key. Shop content is
  marked as untrusted data, and the model can only pay an op from an offer the operator fetched itself. This limits the
  damage of a prompt injection to buying items, from allowed shops, at their listed prices, within every local and
  on-chain cap.
- A payment with no receipt yet, or one waiting for approval, uses up the run's cap, and the same item can't be bought again
  in that run until it settles. A new run starts with an empty cap and does not look for
  unsettled payments of an earlier one.
- The journal is a local JSON file. If it is lost, the claim tokens of paid but uncollected items are lost too, and so
  is the item (the payment itself is still recorded on-chain).
- If a Gemini model is overloaded, the operator retries it and then moves to the next model in `GEMINI_MODEL`. If every
  model fails, the run stops. It never stops between a payment and its outcome: an unknown payment outcome is read back
  from the chain.

## The lab ("Try to break it")

- It reads the job's facts and runs the checks in two queries, not one transaction. A payment that lands between
  them could change the answer; a real `Pay` decides atomically.
- It uses the latest block's time. `Pay` uses its own block's time, so a rate-window entry about to expire can
  differ by one block.
- It mirrors `Pay`'s steps in TypeScript (replay, checks, approval rule, pending cap, history cap). The checks
  themselves run in the realm's policy package on-chain; the step order is covered by unit tests, not by a live `Pay`.

## Local setup (docker compose)

- gnodev keeps the chain in memory: stopping the `chain` container loses it. The seed checks the chain and seeds
  again on the next `up`.
- Adena is not configured for the local chain; the desk reads it, but signing owner actions there needs Adena pointed
  at `http://localhost:26657` (chain id `dev`).
- The realm's `avl` dependency is loaded with `-extra-root`, because gnodev loads examples lazily and the genesis
  deploy type-checks before a lazy load happens (see API_NOTES).

## Not done

- On mainnet, only our own jobs have run (the scripted ones are in docs/MAINNET-LOG.md). The web app reads either chain; the shop,
  the operator and the other demo scripts use Onyx. On mainnet, Adena signing has been used for one job (job 4).
- No refund from a payee: Tamias makes sure a payment was allowed, not that the seller delivered.
