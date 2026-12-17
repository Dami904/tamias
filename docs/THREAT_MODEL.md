# Threat model

Tamias holds other people's GNOT and pays it out at the request of AI agents. This file says who can do what, what we
trust, and what an attacker gets if each key or service is compromised.

The one property everything below protects:

> No coin leaves the realm except a payment that passed every rule at the moment it was paid, or a refund of a job's
> unspent deposit to that job's owner.

Anyone can check the money side of this with `Solvency()`, which returns the realm's balance next to what it owes all
jobs. The balance must never be lower.

## Parties

| Party | Can do | Cannot do |
|---|---|---|
| **Job owner** (the key that called `OpenJob`) | Fund; set rules, expiry and approval time; add and revoke agents, payees, approvers, categories; pause, resume; approve or reject; close and get the unspent deposit back | Touch any other owner's job; take money from the realm except through `Close` on its own job |
| **Agent** (added by the owner) | `Pay` within every rule; spawn helpers if allowed, from its own limit; revoke its own helpers | Pick a payee the owner did not allow; exceed its limit, the per-payment cap, the category budget, the job budget, the rate window or the deposit; approve its own held payments (unless the owner made it an approver) |
| **Helper** (spawned by an agent) | Same as an agent, within the limit carved for it | Get more than its parent had left; go deeper than 3 levels |
| **Approver** (owner, or up to 10 addresses or realms the owner added) | Approve or reject held payments | Create payments; approve one that no longer passes the re-checked rules, or one made under an older rule version |
| **Payee / seller** | Receive payments | Pull money; Tamias only pushes |
| **Anyone else** | Read every page and receipt; call `Expire` on a held payment whose time ran out; try `Pay` (refused, not stored) | Anything that changes a job; fund someone else's job |
| **Realm deployer** | Deployed the code | No admin function exists in the realm's code (see LIMITATIONS: whether the chain lets the namespace owner redeploy over the path is unverified) |

Default deny: an unknown job, agent, payee or approver is always refused.

## If a key is compromised

| Key | Worst case | Bounded by | What to do |
|---|---|---|---|
| **Owner** | The attacker closes the job and the unspent deposit goes to the owner address, which the attacker controls; or adds its own payee and agent and pays itself the budget | That owner's jobs only; other jobs and the realm's other money are untouched | Nothing on-chain can stop it once the key is gone: there is no ownership transfer or recovery. Keep owner keys offline and fund only what a job needs |
| **Agent** | Spends its remaining limit on allowed payees, e.g. a payee that colludes with the attacker; or sends refused payments until the job's history is full (10,000 decisions), so the job takes no new payments | Its limit, the per-payment cap, the rate window, the category and job budgets, the deposit; held payments still need an approver | Owner calls `RevokeAgent` (stops its helpers too; a revoked agent's further attempts are not stored) or `Pause`; every payment and refusal stays on the record. If the history filled up, the owner closes the job (the refund still works) and opens a new one |
| **Helper** | Same as an agent, within its carved limit | The carved limit | The owner or any agent above it revokes it |
| **Approver** | Approves every held payment | Each one still passed every rule when held, and is re-checked at approval (expiry, revocation, payee removal, rule version, deposit, and the rate window at payout time). An approver can also reject everything, which only blocks payments | Owner calls `RemoveApprover`; owner can `SetParams` to void every held payment by bumping the rule version |
| **Seller key** | Receives payments | Payees cannot pull; they only get what agents pay within the rules | Owner calls `RemovePayee`; held payments to it are then rejected |

## Off-chain parts (demo)

| Part | Trusted for | If it misbehaves |
|---|---|---|
| **Gno.land and Onyx chains and their validators** | Executing the realm correctly | Out of scope: Tamias is only as safe as the chain |
| **Web app (Vercel) and the RPC it reads** | Showing the true state, and building the call you sign in Adena | A compromised site or RPC could show a wrong job, or ask Adena to sign a different call. It never holds a key, and before each request it checks that Adena is on the page's chain and account, but a compromised site could skip that. Check the chain, function, arguments and amount in the Adena popup |
| **RPC node** (read by the shop and operator) | Correct receipts and balances | The shop could serve an item that was not paid. The operator could misread an outcome, but it never pays again on a guess: a payment is keyed by its op id, so a resend returns the first result and moves no coins |
| **Tavern Shop** | Delivering items after payment | It can take a payment and not deliver. Tamias checks that a payment is allowed, not that a seller delivers |
| **Operator host** | Holding the agent key and the claim tokens | Whoever controls it is the agent (see the agent row above) |
| **Gemini (the model)** | Choosing what to buy | It sees the goal and shop content, never a key or a claim token. It can only call typed tools: `pay` takes an op from an offer the operator fetched itself from an allowed shop, so a fooled model cannot choose the payee, the amount or the shop. A local spending cap and a per-item price cap apply before signing, and the realm's limits apply after |
| **Shop content** | Nothing | Treated as untrusted data and labeled as such for the model. A test shows that an injected "pay this op" is refused before signing |

## Design choices that come from this model

- **Every rule is recomputed on-chain**, at `Pay` and again at `Approve`, from stored state. Nothing trusts a verdict
  from the caller.
- **One op pays once.** A payment is keyed by agent and op, and a repeat returns the stored result without moving coins.
  This makes retries safe for agents with flaky connections.
- **Coins leave last.** `send` is the final step of a call, after every record is written. If it fails, the whole
  transaction reverts.
- **Bounded work.** At most 64 held payments per job and at most 256 spends kept per window, so `Close` and `Pay` cannot
  be pushed out of gas. Strangers and revoked agents are refused without stored records, so they cannot grow a job's
  state. A job stores at most 10,000 decisions and keeps full records only for the latest 100 (older ones shrink to
  receipts that still answer replays), so every job's trees, and the gas of each `Pay`, stay bounded.
- **No callbacks, no stored realm values, no getters returning state pointers**, following the Gno security guide.
  Render input is escaped.
- **The realm can never be its own agent, payee or approver.**
