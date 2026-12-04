# Onyx log

Real transactions on the Onyx testnet (`onyx-1`), produced by `scripts/live-proof.sh`, which runs every scene of the
demo against the deployed realm and prints one row per transaction. Nothing here is edited by hand except the notes
under each run. Look up any hash on an Onyx explorer, or read the job's page on gnoweb.

## Run 2: v5, job 1 (Dec 4 2026, current)

v5 keeps every rule of v4. It also stops listing jobs on the realm's home page (see the README's privacy note).
The same script gave the same results:

Realm `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5` · run `proof-1796387549` · 2026-12-04 12:32 UTC

| # | Step | Result | Reason | Tx hash |
|---|---|---|---|---|
| 1 | Owner opens a job: budget 2, cap 1 per payment, 2 per hour, approval above 0.5 | job 1 |  | `OKB6K9Oej+tKX8+bede8447GXFUCiJXZn5lpYi++8Es=` |
| 2 | Owner funds it with 2 GNOT | ok |  | `kmoj4rcpBdsrshksJh/WiAOttxxUhdfxhKzqJJAz4CM=` |
| 3 | Owner adds the lead agent (limit 1.5, may delegate) | ok |  | `owis/JCOA355qBQxHMWLM0VtruFw/flnxl3ekBU934E=` |
| 4 | Owner allow-lists the Tavern Shop | ok |  | `pNtd2gErJjoQeEIyfhSR/wu/UHXSgi0jdpC6N7YgH8Q=` |
| 5 | Agent buys a report for 0.2 | PAID |  | `2by08DC7co/kVJ35gzWQfP9Ys3FMm16h7/lIkqbfIYI=` |
| 6 | Agent replays the same op id (nothing moves) | PAID |  | `bHO5r1TWk28DhEw3/RCAQy3/eslvI3RAGY0AduSIWdI=` |
| 7 | Agent spawns a helper with a 0.1 limit | ok |  | `CdJ3Lq1Pa+HTRi+GnDdS86XZ8txAdkqteDtO3RYNQVY=` |
| 8 | Helper tries a 0.3 buy | DENIED | AGENT_LIMIT_EXCEEDED | `Zg7nBe+4372UkY6dnjnIyyrGo3UjvVFT1btFluxmIY0=` |
| 9 | Agent asks for 0.6 (above the 0.5 threshold) | PENDING_APPROVAL |  | `bETVRzPZDnK9iF8I2TMT3WqQKo1cSmCOCFWVv436Ra0=` |
| 10 | Owner approves it | PAID |  | `KlRVNg6KlK0DemOll9FBmC+sFaECdBga9INJ7jHh7TE=` |
| 11 | A stranger (the shop's own key) tries to pay | DENIED | AGENT_NOT_IN_JOB | `8W2oaEvt5JZcP2pU6PTfohgJEffOcZ3GhkmwW+bFoM0=` |
| 12 | Owner pauses the job | ok |  | `H9uIBwbnxIjrZbSrSJ5LRjzOoq2SdQjXzAu3LyB+hys=` |
| 13 | Agent tries to buy while paused | DENIED | JOB_NOT_ACTIVE | `XzMHsI+6cBm7Uzdz7W+1ntcAw/oY/4n/aaREjEzTfE0=` |
| 14 | Owner closes the job (unspent deposit refunded) | ok |  | `pfrFDLTOd6s1LDggy4Hb1qJxIYLFXjZ4+cAJHqOVDPg=` |

After the run: `Totals(1)` is `(2000000, 800000, 0, 1200000)`: deposited, spent, held, refunded. `Solvency()` is
`(0, 0)`. Across `Close`, the owner's balance went from 35,493,600 to 36,653,600 ugnot, which is the 1,200,000 refund
minus the 40,000 fee.

**The hosted shop, v5 job 2.** The Tavern Shop runs on Render (tamias-tavern-shop.onrender.com). The Gemini-driven
operator, run with `TAMIAS_JOB=2` and `SHOP_ORIGINS` pointing at the shop:
- The joke (0.1) was PAID and served.
- The rumour (0.25) was PAID and served.
- The report (0.6) was refused by the realm with `AGENT_LIMIT_EXCEEDED`.

Ops `shop-joke-f23bdc0deb7e07e1` and `shop-rumour-46263d41e8bdf581`. The shop served each item only after reading
`Receipt` from the realm.

Page: <https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1>

## Run 1: v4, job 1 (Dec 4 2026, older deployment)

Realm `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v4` · run `proof-1796385469` · 2026-12-04 11:57 UTC

| # | Step | Result | Reason | Tx hash |
|---|---|---|---|---|
| 1 | Owner opens a job: budget 2, cap 1 per payment, 2 per hour, approval above 0.5 | job 1 |  | `3uVEVhy8PknZCOUA6CAVQ3svQZwhQ1WIvrQ/Zmw27Ro=` |
| 2 | Owner funds it with 2 GNOT | ok |  | `XlArzQ3YsK90wT4egETt+oYxpu5c2rWW7+KJO61yw7U=` |
| 3 | Owner adds the lead agent (limit 1.5, may delegate) | ok |  | `i63+w6jnfqVOPFji1yzw1Rdtc4CW9lhrbLFJh+oxbrU=` |
| 4 | Owner allow-lists the Tavern Shop | ok |  | `ky3hahiQgTrcQzUHCWN55il9fovUfoGaYA/+d7+CQAI=` |
| 5 | Agent buys a report for 0.2 | PAID |  | `PigpxbZb12J1zGTtv62dYXfReEf7OktvrcsCFOkjP0M=` |
| 6 | Agent replays the same op id (nothing moves) | PAID |  | `BSi/9IXBFfYoiI01E4U1h2fSexICrXj9C587FZ8GlYY=` |
| 7 | Agent spawns a helper with a 0.1 limit | ok |  | `sXS2Xkafc3stg0o9K3UwVGqn3PaXf4SnfBIWd1FGH50=` |
| 8 | Helper tries a 0.3 buy | DENIED | AGENT_LIMIT_EXCEEDED | `VWS0To8w7VDvdhzykhDeOq6++N6z6Lt1k4xZgk9rGvU=` |
| 9 | Agent asks for 0.6 (above the 0.5 threshold) | PENDING_APPROVAL |  | `qLF9q6GIlbrF5JSo/dz/z9bi/8cQbOSNK8OSeCtMw8w=` |
| 10 | Owner approves it | PAID |  | `znBw3k6qhzVwhJHtsD8gRS8gjoLP6mR+aXwQtH2zHOk=` |
| 11 | A stranger (the shop's own key) tries to pay | DENIED | AGENT_NOT_IN_JOB | `K3jKTZnsuKWgSjOLMnOIK/E2+6sYNfqoQqx2WZVTvHY=` |
| 12 | Owner pauses the job | ok |  | `dDXDQqg74Vo8jxZkWBmyiEtu0WC/LjN/Eio1/TzDel4=` |
| 13 | Agent tries to buy while paused | DENIED | JOB_NOT_ACTIVE | `VAM2c9qj2Sd/9Q/+3fbW8BSeGkt4B6Xl9EcGI/CYrps=` |
| 14 | Owner closes the job (unspent deposit refunded) | ok |  | `JkGpX41jlcf42rNZSLD62OU9iJgqCjjWKQCKbUzkYHc=` |

After the run (queried with `vm/qeval`):

```
Totals(1):   (2000000 int64) (800000 int64) (0 int64) (1200000 int64)   deposited, spent, reserved, refunded
Solvency():  (0 int64) (0 int64)                                         realm balance, owed to jobs
Receipt(1, agent, proof-1796385469-1): ("PAID" string) ("g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq" .uverse.address) (200000 int64)
```

The owner's balance went from 50,205,100 to 51,365,100 ugnot across `Close`. That is the 1,200,000 unspent deposit
minus the call's 40,000 fee. Notes:

- Step 6 replays step 5's op id. It returns the stored `PAID` and moves nothing. Spent is 0.8 (0.2 + 0.6), not 1.0.
- Step 8: the helper's limit (0.1) was carved out of the lead agent's 1.5. Its 0.3 buy is refused even though the job
  had room. The refusal is stored with its reason and shown on the job page.
- Step 11: the shop's own key is not an agent of the job. Its refusal is an event only (see `docs/LIMITATIONS.md`).
- Keys: owner `g1n8f2…97j`, lead agent `g1087r…mka`, helper `g1huzx…jus` (made for this run and funded by the agent
  faucet), Tavern Shop `g1dsg6…4cq`.

Page: <https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v4:job/1>

## v5 job 2: expiry moved (Dec 4 2026)

`scripts/live-seed.sh expiry 2 1803859200`, signed by the owner. Job 2 was due to stop paying on Dec 18 2026 (unix
1797597215), the day the hackathon closes; it now pays until Mar 1 2027, so the demo job and the lab keep working
during judging.

| Call | Tx hash |
|---|---|
| `SetExpiry(2, 1803859200)` | `sJBFNQcQ4qnb796Ahm+BBc3gdlmSMMgmBuSg2dgFVFA=` |

Read back: `getJob(2).ExpiresAt` = `(1803859200 int64)`. `SetExpiry` does not bump the policy version, so the payment
held for approval (op `mr49-1796387614-6`, 1.2 GNOT) stays valid.
