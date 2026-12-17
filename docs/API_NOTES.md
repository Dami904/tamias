# Onyx testnet: measured behavior

Everything here was observed on `onyx-1` (RPC `https://rpc.onyx.testnets.gno.land:443`, Gno v1.8.0), not assumed.

## Deploys

- New packages are **parked as `inert`** until a package approver enables them
  (`gnokey query vm/qpkgmeta_json -data <path>` shows `"status":"inert"`, then `"live"`).
  Ours went live within minutes. Calls to a parked package fail with an internal error. Deploy early; never on submission day.
- A realm that imports a parked package can itself be deployed; both went live together.
- Fee floor: **1 ugnot per 1,000 gas wanted** (`insufficient fees` otherwise).
- `maketx run` is not allowed; use `maketx call`.
- The contributor agreement (`r/sys/cla`) is not enforced.

## Deployed (2026-12-03)

| Package | Height | Gas used |
|---|---|---|
| `gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy` | 1595813 | 17,654,240 |
| `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias` | 1595816 | 45,191,274 |

## v3 deployed (2026-12-03) — the live version

Realm only; it imports the unchanged `policy/v2`. Adds checklist fixes 2 and 11, the `[]int64` window and
sequence-based window resets.

| Package | Height | Gas used |
|---|---|---|
| `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3` | 1598554 | 48,809,096 |

Inert for under a minute, then live; the owner's balance fell by about 6.1 GNOT (fee plus storage deposit). Smoke test
on v3 job 1: PAID (13,317,248 gas), replay PAID with nothing moved (5,722,027), `PER_TX_CAP_EXCEEDED` (11,792,567),
`PENDING_APPROVAL` (14,570,983) then PAID on approval (12,048,985), stranger `AGENT_NOT_IN_JOB` (9,147,690).
`Totals(1)`: deposited 3,000,000, spent 800,000; `Solvency()` balance 2,200,000, owed 2,200,000.

Then, to rebuild the README proof on v3: the owner added the gnomcp key as an agent with a 0.3 GNOT limit (height
1600035, 7,619,505 gas); the scripted operator bought a joke (100000, PAID, served by the Tavern Shop on v3); and
gnomcp ran:

| `gno_call Pay` | Result | Gas used | Height |
|---|---|---|---|
| op `mcp-1`, 100000 | `PAID` | 16,212,393 | 1600048 |
| op `mcp-2`, 250000 | `DENIED AGENT_LIMIT_EXCEEDED` | 15,452,244 | 1600050 |
| op `mcp-1` again | `PAID`, nothing moved | 6,554,533 | 1600052 |

`Solvency()` afterwards: balance 2,000,000, owed 2,000,000.

## v2 deployed (2026-12-03)

Late approvals counted in the rate window at payout time; the paths above (v1) are retired.

| Package | Height | Gas used |
|---|---|---|
| `gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2` | 1597068 | 18,672,090 |
| `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2` | 1597071 | 46,376,411 |

Both were inert for about a minute, then live. The smoke test on v2 job 1 gave the same results as the v1 table below
(PAID, replay PAID with nothing moved, PER_TX_CAP_EXCEEDED, PENDING_APPROVAL then PAID on approval, AGENT_NOT_IN_JOB)
with gas within 1% of v1 (Pay 13,253,334; Approve 12,101,084). `Solvency` owed 2,200,000 after it. A scripted operator
purchase (joke, 100000 ugnot) then went PAID and served through the Tavern Shop pointed at v2.

## v1 retired: job 1 closed (height 1597150)

`Close(1)` on v1 used 7,129,678 gas. `Totals(1)`: deposited 3,000,000, spent 1,700,000, refunded 1,300,000, reserved 0.
The owner's balance rose by 1,260,000 (the refund minus the 40,000 fee). v1 `Solvency()` is now balance 0, owed 0.

## Smoke test (`scripts/live-smoke.sh`, job 1, v1)

| Step | Result | Gas used | Storage delta |
|---|---|---|---|
| OpenJob | id 1 | 7,157,843 | — |
| Fund 3 GNOT | ok | 7,436,176 | 20 B |
| AddAgent | ok | 7,299,273 | 2,719 B |
| AddPayee | ok | 7,521,911 | 4,396 B |
| Pay 0.2 GNOT | PAID | 13,217,082 | 4,606 B |
| Same op again | PAID (replayed, nothing moved) | 5,675,432 | 0 |
| Pay 1.5 GNOT | DENIED `PER_TX_CAP_EXCEEDED`, stored | 11,819,776 | 5,853 B |
| Pay 0.6 GNOT | PENDING_APPROVAL | 14,500,597 | 7,336 B |
| Owner Approve | PAID | 10,911,979 | −910 B |
| Stranger pays | DENIED `AGENT_NOT_IN_JOB`, not stored | 10,123,500 | 0 |

After the run: spent 0.8 GNOT, held 0, `Solvency()` owed 2.2 GNOT and the job page rendered via `vm/qrender`.
A paying call costs about 0.015 GNOT in fees at the floor price plus its storage deposit.

## Seeded job 2, "Market research · week 49" (`scripts/live-seed.sh`, older v3 deployment, Dec 4 2026)

- `OpenJob` + `AddAgent` + `AddPayee` (+ a failed `Fund`) took the owner from 4,693,900 to 3,156,400 ugnot: about
  1.5 GNOT, mostly storage deposit, not the 0.04 GNOT fees. Budget a seed by balance, not by fee.
- `Fund` asking more than the balance (3.5 GNOT of 3.16) fails in the bank keeper before the realm runs; `-send` of
  2,900,000 then succeeded (gas 7,082,826).
- While the job was unfunded, every `Pay` was refused `JOB_UNDERFUNDED` and stored with that reason; nothing moved.
- After funding: three in-policy payments `PAID` (0.4, 0.75, 0.3), 1.2 `PENDING_APPROVAL` (threshold 1), 2.0
  `PER_TX_CAP_EXCEEDED` (cap 1.5), 0.1 to the owner's address `PAYEE_NOT_ALLOWED`. `Solvency()` 3,450,000.
- The owner key ended with 216,400 ugnot, too little for an `Approve` (it writes). The agent faucet refused a second
  top-up for the owner the same day (HTTP 429, `per_address`, retry after 86,400 s), so 2 GNOT went agent → owner with
  `live-seed.sh topup`. Then `Approve(2, agent, "mr49-1796375075-6")` returned `PAID`; `Solvency()` 2,250,000.
- The v3 job page's decision table has no time column, so the web app reads each decision's own page for its
  `Time (unix)` (5 at a time, cached for the session). The realm source now adds a `When (unix)` column to the job
  and agent decision tables; the web app reads it when present.

## Agent faucet

`POST https://faucet-agent.onyx.testnets.gno.land/fund` with `{"address","chain_id":"onyx-1"}`: 50 GNOT, once per address per 24 h, no captcha.

## Tavern Shop purchase (`scripts/live-shop.mjs`, job 1)

1. `GET /item/rumour` → 402 with op `shop-rumour-14f6dcd04e873f11`, price 250000 ugnot, payee = shop, private claim token.
2. Claim before paying → 402 `not_paid`.
3. Agent `Pay` through Tamias → `PAID`, 16,367,545 gas (tx `mzvyUyRZbjFV1iPsARmoppH6LjrHOuVNCtbB6wJMcaE=`).
4. Claim → 200, item served.
5. Same claim again → 409 `already_claimed`. (Since Dec 17 the same job, agent and token get the item again, in case
   the first answer was lost; any other job or agent still gets the 409.)
6. Public op without the token → 403 `bad_claim_token`.

Notes from the run:
- `Pay` uses about 13–16M gas as a job's history grows; ask for 30M (fee 40,000 ugnot). At 15M one payment ran out of gas and reverted (nothing paid, fee spent).
- Node's `fetch` can hit `ECONNRESET` when it reuses a keep-alive socket the server closed while the client waited ~10 s for the chain. GETs are retried once.
- An agent must keep the claim token until served: an earlier run lost it after paying 0.1 GNOT, and that offer can no longer be collected.
- Reading a receipt: `abci_query` with path `vm/qeval` and data `<realm>.Receipt(job, "agent", "op")`; the reply's `ResponseBase.Data` is base64 of three lines like `("PAID" string)`.

## Operator run (`pnpm --filter @tamias/operator dev --scripted joke`, job 1)

`remaining_budget` → 850000 ugnot · `get_offer` joke → op `shop-joke-a10d146d12e764d1`, 100000 ugnot · `pay` → PAID on Onyx · `claim` → served.
The model-driven mode (Gemini) uses the same tools; the claim token stays in `operator/data/journal.json` and never reaches the model.

## Gemini-driven run (Dec 3 2026, job 1, `gemini-3.1-flash-lite`)

Goal: "Buy a joke and a rumour from the Tavern Shop, and the market report too if the budget allows."
`remaining_budget` 650000 → joke PAID + served (100000) → rumour PAID + served (250000) → `remaining_budget` 300000.
The model skipped the 600000 report because the remaining budget was too small. Spent this run: 350000 ugnot.

Gemini notes: `gemini-2.5-flash` returns 404 for new keys. `gemini-3.5-flash` and `gemini-flash-latest` returned 503
"high demand" for several minutes, and one request hung past 60 s. `GEMINI_MODEL` takes a comma-separated fallback list.
Timeouts, 429 and 5xx are retried 5 times, then the next model is tried; other errors stop the run. An earlier attempt
died on a hung model call after buying the joke (100000); that call came before `pay`, so no payment was left unknown.

## Approve return values (v2)

`Approve(job, agent, op)` returns `(state, reason)`:

| Result | Meaning | Caller should |
|---|---|---|
| `PAID`, `""` | Coins sent | Done |
| `REJECTED`, reason | A re-checked rule failed (`JOB_EXPIRED`, `AGENT_REVOKED`, `PAYEE_NOT_ALLOWED`, `STALE_POLICY`, `JOB_UNDERFUNDED`); reservation released | Done |
| `EXPIRED`, `APPROVAL_EXPIRED` | Approval time ran out; reservation released | Done |
| `PENDING_APPROVAL`, `RATE_LIMITED` | The rate window has no room at payout time. Nothing changed; an `ApprovalDeferred` event is emitted | Approve again later, before the payment's approval time runs out |

`PENDING_APPROVAL` with a reason is not a refusal: it means "retry later".

## gnomcp (0.13.1, profile `testnet` = onyx-1), v2 job 1

- It is a stdio MCP server. Reads (`gno_eval`, `gno_render`, `gno_status`, `gno_account`) worked against v2 with no setup.
- `gno_key_generate` keeps the key in gnomcp's own keystore (never shown). When calls are sent in parallel, a call
  right after the create can still say "no agent key"; send writes one at a time. `gno_faucet_fund` gave 50 GNOT.
- The owner added the gnomcp key (`g1haethu4g2a3q78ufy4qw9chy539tv33yy7dfkl`) as an agent with a 0.3 GNOT limit
  (height 1597305). gnomcp sets gas itself (simulates, then about 1.5x):

| `gno_call Pay` | Result | Gas used | Height |
|---|---|---|---|
| op `mcp-1`, 100000 | `PAID` | 16,446,148 | 1597309 |
| op `mcp-2`, 250000 | `DENIED AGENT_LIMIT_EXCEEDED` | 15,891,898 | 1597311 |
| op `mcp-1` again | `PAID`, nothing moved | 6,517,036 | 1597313 |

`Remaining` then read 200000. Every result is wrapped as `untrusted_content` and says which key signed. The skill file
is [skill/tamias/SKILL.md](../skill/tamias/SKILL.md).

## Pay gas versus job history (local gnodev, v1.8.0 gas prices)

Measured with a throwaway key on an in-memory `gnodev` chain: one job, one agent, 1000 ugnot per payment.
The Onyx store prices: about 59K gas per object read, about 130K per object written (24K flat x ~5.4 tree writes),
14-17 gas per byte. **Every struct inside a slice is its own stored object**, so cost follows object count, not bytes.

| Payment # | No window | 3600 s window, structs (v2) | 3600 s window, int64 lists (source) |
|---|---|---|---|
| 1 | 12,392,148 | 12,554,063 | 12,617,860 |
| 10 | 16,613,241 | 18,085,385 | 17,189,249 |
| 20 | 17,141,506 | 19,970,539 | 17,908,842 |
| 40 | 19,248,384 | 24,796,368 | 20,398,901 |
| 100 | — | — | 22,626,721 |
| 256 (window full) | — | — | 27,257,720 |
| 257 (`RATE_LIMITED`, recorded) | — | — | 25,157,880 |

- Without a window, gas rises in steps as the two AVL trees (`Payments` by sequence, `Ops` by agent/op) get deeper.
- With the window stored as `[]policy.Spend`, each live entry added about 120K gas per payment: neither copying the
  slice nor looping over it was the cost (removing each changed under 0.3M at 40 entries); loading and saving one
  object per entry was. Two `[]int64` lists cut the window's overhead at 40 entries from about 5.5M to about 1.2M.
- Storage per payment is flat, about 5.8 KB.

## History compaction: Pay gas and storage (local gnodev, v1.8.0 gas prices)

Same probe as above (one job, one agent, 1000 ugnot per payment, no rate window), run twice on one in-memory `gnodev`
chain setup: the committed realm before compaction, then the source with compaction (full records kept for the latest
100 decisions; older ones shrink to a receipt). The second run may predate the per-agent-tree refusal budget added
right after, which only touches the refusal path.

| Payment # | Before: gas | Before: bytes stored | With compaction: gas | With compaction: bytes stored |
|---|---|---|---|---|
| 1 | 12,465,199 | 3,745 | 12,753,108 | 3,745 |
| 100 | 20,400,917 | 5,786 | 20,689,089 | 5,786 |
| 101 (first compaction) | 20,399,626 | 5,792 | 24,275,447 | 2,719 |
| 201 | 21,456,905 | 5,792 | 27,129,453 | 2,690 |
| 300 | 22,472,397 | 5,828 | 28,023,306 | 2,711 |

- From the 101st payment on, each `Pay` stores about 2.7 KB net instead of 5.8 KB, because it frees an old record.
  At 100 ugnot per byte that is about 0.31 GNOT less storage deposit locked per payment.
- It costs about 4-6M more gas per `Pay` (about 0.005 GNOT at the fee floor): removing the old node and rewriting its
  op entry.
- With compaction the gas stays flat from about the 200th payment (27-28.7M across 201-300), since the payment tree
  no longer grows. The op index still grows; at the 10,000-decision cap it is about 5 doublings deeper than at 300,
  which by the earlier ~1.4M per doubling suggests about 35M (estimated, not measured). The live scripts ask for 40M.

## Reading from a browser (web explorer, Dec 3 2026)

Measured against `https://rpc.onyx.testnets.gno.land:443` from `http://localhost:5173`:

- **CORS:** the RPC answers any origin (`Access-Control-Allow-Origin: *`) and allows `POST` with
  `Content-Type: application/json`, so the site reads the chain directly with no proxy.
- **`abci_query vm/qrender`:** data is `"<realm>:<path>"`; the home page needs the trailing colon
  (`"<realm>:"`), without it the reply is empty. Unknown paths answer with the realm's `# Not found` page, not an
  error.
- **Replies:** HTTP 200 with `result.response.ResponseBase.Data` (base64) on success, or
  `ResponseBase.Error.value` when the realm or VM refuses (for example an undeclared name). The explorer retries only
  network errors, timeouts and HTTP errors (3 attempts, linear backoff); a realm error is shown, never retried.
- **`vm/qeval` output** is one value per line: `("PAID" string)`, `("g1…" .uverse.address)`, `(200000 int64)`.
  Inputs to `Receipt` are checked against the realm's op-id rule and the address shape before they go into the
  expression.
- **`status`:** `result.sync_info.latest_block_height` (a string) gives the current block.

## v4 deploy (Dec 4 2026)

`scripts/deploy-onyx.sh realm` for `.../tamias/v4` (realm only; it imports the unchanged `policy/v2`). The first try
failed in simulation: gas used 61,936,666 against 60,000,000 wanted, so nothing was broadcast and nothing was
charged. The script now asks for 70,000,000. The second try landed at height 1616846 (tx
`vfQhgj2/xEiV+Rc4vtk8dFmBBmWDiJyNnosEs0RhZGo=`, gas 61,936,656). It was `inert` for about 30 s, then `live`. Owner
balance before was 10,265,400 ugnot and after was 3,670,300 ugnot, so the deploy cost about 6.6 GNOT (fee plus storage
deposit). The new realm renders "No jobs yet" and is solvent at zero.

## v4 job 2: seeded job and a Gemini-driven run (Dec 4 2026)

`scripts/live-seed.sh run` opened job 2 "Market research · week 49" on v4. The steps:
- Opened the job (budget 4, per-payment cap 1.5, 3 per hour, approval above 1.0) and funded it with 2.9 GNOT.
- Added the research agent (limit 3.5) and the Tavern Shop.
- Paid 0.4, 0.75 and 0.3.
- Asked for 1.2, which is held for the owner (op `mr49-1796385607-6`, left for approval from the web desk with Adena).
- Asked for 2.0, refused with `PER_TX_CAP_EXCEEDED`.
- Sent 0.1 to an unlisted payee, refused with `PAYEE_NOT_ALLOWED`.

Then `live-seed.sh fund 2 1000000` added 1 GNOT.

The Tavern Shop then ran locally on v4, and the operator ran with Gemini (`TAMIAS_JOB=2`). The goal was: "Buy a joke and a rumour from the Tavern Shop, and the market report too if the budget allows."
- `remaining_budget` returned 850000. That is the agent's 3.5 limit minus 1.45 spent and 1.2 held.
- The joke was PAID and served (100000).
- The rumour was PAID and served (250000).
- The report (600000) was refused by the realm with `AGENT_LIMIT_EXCEEDED`: 1.8 used plus 1.2 held plus 0.6 is more than 3.5.
- Spent this run: 350000. The model reported the refusal instead of retrying.

## v5 deploy (Dec 4 2026): private home page

The change: the realm's home page shows totals only, and a new `owner/<address>` page lists one owner's jobs from a
per-owner index. That index adds 1,276 bytes of storage to each `OpenJob`, and the pinned filetests changed from
20,347 to 21,623 (Pay) and from 20,519 to 21,791 (Approve).

`deploy-onyx.sh realm` landed at height 1619357 (tx `ZiD8y/1K1iD7uDkyLXvHjYxROUcGCrvcYLrD0+iFxjQ=`). It was `inert` for
about 45 s, then live.

Live proof run 2 (14 steps) gave the same results as on v4; see `docs/ONYX-LOG.md`. Job 2 was seeded the same way
(op `mr49-1796387614-6` is held for the owner) and topped up with 1 GNOT.

The Render shop was switched to v5 by `scripts/deploy-render.mjs`, which sets `TAMIAS_REALM` and then redeploys. The
Gemini operator then bought from it: joke PAID and served, rumour PAID and served, report refused
(`AGENT_LIMIT_EXCEEDED`).

## vm/qeval for the lab (Dec 4 2026, Onyx)

Measured while building `client/src/lab.ts` ("Try to break it"):

- `vm/qeval` on a realm path evaluates any expression in the realm's package scope, unexported names included. A
  function literal works: `<realm>.func() (found bool, n int64) { j := getJob(2); if j == nil { return }; ... }()`,
  named results and a bare `return` too. About 1 s per query.
- The realm file's imports (`policy`, `time`, `strconv`) are not in scope there. Policy functions are reached by
  asking qeval on the policy package's own path, where `Request{...}`, `Explain`, `WindowFor`, `Prune` and
  `NeedsApproval` are in scope. These are pure, so running them read-only gives the same answer `Pay` would.
- Output is one `(value type)` per line: `(true bool)`, `(9 uint64)`, `("x" string)`, an address as
  `("g1…" .uverse.address)`, an empty string as `( string)` (no quotes), a nil slice as `(nil []int64)`, a slice as
  `(slice[(1 int64),(2 int64)] []int64)`.
- A named result that shares a name with a package constant shadows it (`maxPending = maxPending` reads 0). The lab
  names its results `capPending` and `capDecisions` for that reason.
- `Pay` uses its own block's time; the lab uses `latest_block_time` from `/status`, so a window entry that is about to
  expire can differ by one block.
- `abci_query` over JSON-RPC POST with base64 `data` needs only `curl` and `base64` (README "Verify it yourself").
  The GET form wants base64 too and fails on a quoted string: `illegal base64 data at input byte 3`.

## gnodev v1.8.0 for the local setup (Dec 4 2026)

- `gnodev local <dir>...` deploys each directory at its `gnomod.toml` path, including `r/g1n8f…/tamias/v5` under
  someone else's namespace, deployed by gnodev's own key.
- Examples load lazily ("packages will be loaded only upon a request"). The realm's genesis deploy is type-checked
  first and fails: `could not import gno.land/p/nt/avl/v0 (unknown import path ...)`. `-paths gno.land/p/nt/avl/v0`
  does not help (it only sets the creator). `-extra-root $GNOROOT/examples/gno.land/p/nt/avl/v0` eager-loads it and
  the realm deploys.
- `-add-account <bech32>=<coins>` premines an address. The RPC answers CORS with `Access-Control-Allow-Origin: *`, so
  the web app reads it straight from the browser.
- gnodev logs its default deployer's recovery phrase at start-up (a public test key). The compose setup never uses it.

## Mainnet deploy (gnoland-1, Dec 16 2026)

`scripts/deploy-mainnet.sh all`, run by the maintainer. Same fee floor (1 ugnot per 1,000 gas), storage price (100 ugnot
per byte) and `inert` policy as Onyx.

| Package | Height | Gas used | Storage deposit | Tx |
|---|---|---|---|---|
| `gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2` | 2325248 | 18,671,096 | 3,781,800 ugnot (37,818 B) | `KcSahqLOFJpiaY7p4c/K48ad7z3Jmezqo+pKPCkd7c0=` |
| `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5` | 2325255 | 62,852,352 | 6,654,600 ugnot (66,546 B) | `GpFluq2z9Y5a5DtFSPHgbKapLPIAgdkEhwjqxbxy5Yk=` |

- Owner balance: 50,000,000 before, 49,888,000 after sending (fees only), 39,451,600 once live. **The storage deposit is
  charged when the package is approved, not when it is sent**, on Onyx too.
- Approval: policy sent 11:56, approved 12:56 UTC (height 2326169), 60 minutes;
  realm sent 11:57, approved 13:57 UTC (height 2327092), 120 minutes. On Onyx it took under a minute.
- The chain's copy of every source file matches this repo (`vm/qfile`, blank lines ignored). `Solvency()` is 0 / 0.

## Mainnet jobs (gnoland-1, Dec 17 2026)

`scripts/live-mainnet-jobs.sh`, run by the maintainer; every transaction is in [MAINNET-LOG.md](MAINNET-LOG.md).

- Gas fee 41,000 ugnot at 40M gas wanted was accepted for every call; sends used 11,000 ugnot at 10M.
- Storage deposit per transaction, from its `StorageDepositEvent`: open a job 723,200 to 928,200 ugnot, add an agent
  about 277,000, add a payee about 444,000, a stored decision 386,200 to 692,300. A replayed op, pause and close deposit
  nothing. `Approve` released 92,600.
- Checked afterwards over RPC: all 31 transactions are in their logged blocks, job totals are (1.0, 0.3, 0, 0.7),
  (1.0, 0, 0, 1.0) and (1.0, 0.6, 0.35, 0) GNOT (deposited, spent, held, refunded), and `Solvency()` is 0.4 / 0.4 GNOT.
