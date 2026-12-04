# tamias-client

Read and verify [Tamias](https://github.com/Dami904/tamias) on Gno.land from TypeScript or JavaScript. Tamias is a
Gno realm that holds a job's GNOT and pays AI agents only within the owner's rules. Every refusal is stored on-chain
with its reason.

This package only reads. It holds no key and signs nothing. It can also build a checked `MsgCall` for a wallet or
signer to sign.

```bash
npm install tamias-client
```

No dependencies. Runs in Node 20+ and in browsers. It talks to the live deployment on the Onyx testnet unless you pass
another RPC, realm or policy path.

## Did this payment happen?

A seller checks the receipt before it hands anything over:

```ts
import { Tamias } from "tamias-client";

const tamias = new Tamias();
const r = await tamias.receipt(2, "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka", "shop-report-610cbc0a94c0ee66");
// { state: "DENIED", payee: "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq", amount: 600000n }
```

Deliver only on `state === "PAID"`, to your own address, for the price you asked.

## What should the agent do next?

Every state and reason the realm can return maps to a plain next step. A test in the repository reads the realm's
Gno source and fails if a code is missing here.

```ts
import { adviceFor } from "tamias-client";

adviceFor("DENIED", "RATE_LIMITED");
// { retryable: true, waitsOn: "time", nextAction: "Wait for the rate window to move on, then pay with a new op. …" }
adviceFor("DENIED", "PER_TX_CAP_EXCEEDED");
// { retryable: false, waitsOn: "owner", nextAction: "Do not split the payment to get under the cap. …" }
```

`retryable` means a *new* op may pass later without anyone changing the rules. The same op always returns its stored
result and never pays twice.

## Would this payment pass? (read-only)

`runLab` asks the live realm what `Pay` would do, using the same twelve checks on the job's current state. It makes
two read-only queries and signs nothing.

```ts
import { runLab, validate } from "tamias-client";

const run = await runLab(
  validate({
    job: "2",
    agent: "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka",
    payee: "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq",
    amount: "600000", // ugnot
    op: "",
  }),
);
run.verdict.outcome; // "DENIED"
run.verdict.reason; // "AGENT_LIMIT_EXCEEDED"
run.verdict.checks.filter((c) => c.reason); // [{ code: "AGENT_LIMIT_EXCEEDED", max: 3500000n, left: 500000n, … }]
```

`validate` checks every field against the realm's own rules before it goes into a query. It throws `LabInputError`
and names the field.

## Build a payment for a signer

```ts
import { gasFor, payMsg } from "tamias-client";

const msg = payMsg("g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka", {
  job: 2,
  op: "buy-42", // your id for this payment: the same agent and op never pay twice
  payee: "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq",
  amount: 250_000n, // ugnot
  memo: "report", // public, up to 140 characters
});
// Adena:  await window.adena.DoContract({ messages: [msg], ...gasFor("Pay") })
```

`payMsg` and `approveMsg` throw `RangeError` on any argument the realm would refuse. A bad op id, a zero or
out-of-range amount, or an address with the wrong shape never reaches a signer.

## Everything else

| Export | What it does |
|---|---|
| `Tamias` | `job(id)`, `decision(job, seq)`, `receipt(job, agent, op)`, `visibleJobs(owner)`, `held(owner)` |
| `CHECKS`, `checkResults` | The 12 checks in the realm's order, and which ones passed, failed or never ran for a stored decision |
| `ADVICE`, `adviceFor` | Retryable, who it waits on, and what to do, for every code |
| `runLab`, `validate`, `decide` | The read-only "would this pay?" run |
| `call`, `payMsg`, `approveMsg`, `gasFor` | Checked `MsgCall`s for the realm's functions |
| `Rpc`, `RpcError` | The JSON-RPC reader. Retries only reads, with backoff. `error.transient` says whether to try again |
| `setLogger` | Send the client's structured events (failed reads, attempts) to your own logger |
| `ONYX` | The live RPC, realm, policy package and chain id |

Point it elsewhere with `new Tamias(new Rpc({ url }), realm)`, or `runLab(input, { rpc, realm, policy })`.

MIT licensed. Source and tests: [github.com/Dami904/tamias](https://github.com/Dami904/tamias/tree/main/client).
