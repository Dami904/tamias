<p align="center"><img src="web/public/tamias-mark.svg" alt="Tamias logo: a treasury pillar on a green seal" width="120"></p>

<h1 align="center">Tamias</h1>

<p align="center"><b>The treasurer your AI agents answer to, on Gno.land.</b></p>

<p align="center">One job. One budget. Every agent. Enforced on-chain.</p>

<p align="center">
  <a href="https://github.com/Dami904/tamias/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Dami904/tamias/actions/workflows/ci.yml/badge.svg"></a>
  <a href="#tests"><img alt="tests: 282 passing" src="https://img.shields.io/badge/tests-282%20passing-brightgreen"></a>
  <a href="LICENSE"><img alt="license: MIT" src="https://img.shields.io/badge/license-MIT-green"></a>
  <a href="https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"><img alt="live on Gno.land mainnet" src="https://img.shields.io/badge/live-Gno.land%20mainnet-blue"></a>
  <a href="https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"><img alt="live on Onyx testnet" src="https://img.shields.io/badge/live-Onyx%20testnet-blue"></a>
  <a href="https://github.com/gnolang/gno/releases/tag/v1.8.0"><img alt="Gno v1.8.0" src="https://img.shields.io/badge/Gno-v1.8.0-black"></a>
  <a href="https://tamias-gno.vercel.app"><img alt="live app" src="https://img.shields.io/badge/app-tamias--gno.vercel.app-black"></a>
  <a href="https://www.npmjs.com/package/tamias-client"><img alt="npm: tamias-client" src="https://img.shields.io/npm/v/tamias-client?label=tamias-client"></a>
  <a href="https://youtu.be/XhIVLR_0HrQ"><img alt="demo video" src="https://img.shields.io/badge/demo-video-red"></a>
</p>

**Giving an AI agent a wallet is easy. Being able to say, afterwards, exactly what it was allowed to spend, what it
tried to spend, and why each "no" was a no — and to be sure no rule was skipped — is the hard part.**

Tamias is a Gno realm that holds GNOT for a job and pays it out for AI agents only within the rules the job's owner
set: per-agent limits, allowed payees, category budgets, a per-payment cap, an exact sliding rate window and human
approvals above a threshold. Every check runs on-chain at the moment of payment. Every refusal from a known agent is
stored on-chain with its reason, the limit that failed and what was left under it, so the job's page is its own audit
log.

**[Live app](https://tamias-gno.vercel.app)** · **[Live on mainnet](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5)** · **[Live on testnet](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5)** · [Demo video](#demo-video) · [What it does](#what-tamias-does) · [Judge in 60 seconds](#judge-in-60-seconds) · [Verify in 30 seconds](#verify-it-yourself-in-30-seconds) · [Live proof](#live-proof-three-jobs-on-mainnet) ·
[How a payment works](#how-a-payment-works) · [How it decides](#how-it-decides) · [Limitations](#limitations)

**Live on [Gno.land mainnet](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5) and the [Onyx testnet](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5).**
Four jobs ran on mainnet on Dec 17 2026 with real GNOT: 13 payment decisions, 6 of them refusals. Three were
scripted, each step with its [transaction](#live-proof-three-jobs-on-mainnet); [job 4](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/4), in the demo video, was
run from Adena. Onyx carries the longer history: seven jobs, the hosted shop, an AI
agent buying from it, and owner actions signed in Adena. All of it is our own runs. Built for
[Gnome Tavern](https://dorahacks.io/).

## What Tamias does

You fund a job with GNOT and set its rules. Your agents get a **seat** in the job, never a wallet, and every payment
they ask for is checked, counted against every limit and paid (or refused) in the same transaction:

```text
paid + held for approval  ≤  the job's budget        in the realm, at every Pay and Approve
paid + held               ≤  what the owner deposited
agent use + helper limits ≤  the agent's own limit
```

- **One budget, many agents.** Three agents that each see 1.0 GNOT left cannot each spend 0.4 and get past a 1.0
  budget: the check and the payment are one step, so the second and third see what the first left.
- **Delegation never creates money.** A helper's whole limit is carved out of its parent's at once, and every payment
  is checked against every limit up the tree.
- **You approve the big ones.** Above your threshold a payment waits for an approver, and `Approve` runs the rules again
  at the moment the coins leave.
- **A retry never pays twice.** One op id, one result: the realm returns the stored answer and moves nothing.
- **Every refusal is evidence.** A known agent's "no" is stored with its reason, the limit that failed and what was
  left under it. The job's page is its own audit log.
- **Money comes back.** Closing a job refunds its unspent deposit to the owner, and a closed job pays nothing.
- **Works with any agent.** Through [gnomcp](skill/tamias/SKILL.md), plain `gnokey`, or
  [`tamias-client`](#use-it-from-code-tamias-client) in code.

**Tamias decides, the realm holds the coins, Gno.land records.**

## Demo video


https://github.com/user-attachments/assets/5523f192-13c5-4b51-9211-2b9c471a8ca0



<p align="center"><a href="https://youtu.be/XhIVLR_0HrQ"><img src="https://img.youtube.com/vi/XhIVLR_0HrQ/maxresdefault.jpg" alt="Tamias demo video: an owner sets the rules, an agent buys, a helper is refused, a large purchase is approved, the job is closed" width="640"></a></p>

| Time | Scene |
|---|---|
| [0:00](https://youtu.be/XhIVLR_0HrQ?t=0) | The problem: agents sharing a budget overspend it |
| [0:23](https://youtu.be/XhIVLR_0HrQ?t=23) | The fix: the realm holds the money and asks twelve questions |
| [0:38](https://youtu.be/XhIVLR_0HrQ?t=38) | Open a job with 1 GNOT, approval above 0.5, sign in Adena |
| [0:48](https://youtu.be/XhIVLR_0HrQ?t=48) | Fund it, add the agent and the shop |
| [0:59](https://youtu.be/XhIVLR_0HrQ?t=59) | The AI agent buys a joke and is paid |
| [1:13](https://youtu.be/XhIVLR_0HrQ?t=73) | A helper asks for more than its share and is refused, on-chain |
| [1:28](https://youtu.be/XhIVLR_0HrQ?t=88) | A 0.6 GNOT purchase waits for the owner, who approves it |
| [1:44](https://youtu.be/XhIVLR_0HrQ?t=104) | The owner closes the job: 1 GNOT in, 0.7 spent, 0.3 refunded |

The footage is real. It was recorded on **Gno.land mainnet** with real GNOT, with [job 4](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/4) as the job. It is
closed now, so you can open its page and check the numbers. The voice is text-to-speech and parts of the screen
recording are sped up. The job's steps are a screen recording; the scrolls of the home page and gnoweb were captured
from the live pages and framed in the same browser window.

## Judge in 60 seconds

The v5 realm, built from this repo's source, is live on both chains.

**On mainnet** ([realm](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5)), four jobs show its work:
- [Job 1, Tavern restock](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1): two payments, one repeated request that paid nothing, then closed with 0.7 GNOT refunded.
- [Job 2, Research sprint](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2): four refusals for four different reasons, then closed with its whole deposit refunded.
- [Job 3, Market watch](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/3): a payment held and approved by the owner, a refusal, and one payment still waiting for the owner.
- [Job 4, restock](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/4) is the job in the [demo video](#demo-video), signed from Adena: a Gemini-driven agent bought a joke, a helper was refused, a 0.6 payment was approved. It is closed: 1 GNOT in, 0.7 spent, 0.3 refunded.

**On the Onyx testnet** ([realm](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5)):
- [Job 1](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1) is the [Onyx live proof](#live-proof-on-the-onyx-testnet). It ran every demo scene and is now closed and refunded.
- [Job 7](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/7) is a second job signed from Adena end to end. It is closed: 2 GNOT in, 0.7 spent, 1.3 refunded.
- [Job 2](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) is a realistic job that is still open. A Gemini-driven agent bought from the Tavern Shop there. A 1.2 GNOT payment was held for the owner; its approval window closed on Dec 5, so it can no longer be approved.

These are real chain state, rendered by gnoweb, not snapshots.

**Web app:** [tamias-gno.vercel.app](https://tamias-gno.vercel.app) reads either chain straight from its RPC in your
browser, with a **mainnet / testnet** switch in the header (mainnet by default). Owner actions are signed in Adena; on
mainnet, jobs 1 to 3 were signed with `gnokey` and job 4 in Adena. **Tavern Shop**, the demo seller, runs on Onyx:
[tamias-gno.vercel.app/shop?net=onyx](https://tamias-gno.vercel.app/shop?net=onyx). Take an offer, pay it from your own
job (Adena, or the shown `gnokey` command), and the item unlocks only once the chain shows `PAID`. Its API
([tamias-tavern-shop.onrender.com](https://tamias-tavern-shop.onrender.com/catalog)) is on Render's free plan, so the
first request after it has been idle takes about a minute.

| | |
|---|---|
| Tests | **282 passing**: 64 Gno (50 unit + 14 filetests), 218 TypeScript |
| Rules checked on every payment | 12, in a fixed order; the first failure is the reason |
| Mainnet proof | 31 transactions from one script (29 realm calls, 2 transfers to fund keys), each with its hash in [docs/MAINNET-LOG.md](docs/MAINNET-LOG.md) |
| Demo scenes proven on Onyx v5 | 14 transactions, each with its hash, in [docs/ONYX-LOG.md](docs/ONYX-LOG.md) |
| Who has paid through it | on mainnet, our agent and helper keys: run by script, and a Gemini-driven agent in job 4; on Onyx also a Gemini-driven agent buying from the hosted shop (v4, v5) and an MCP agent via gnomcp (v3) |
| Admin or upgrade keys | none |

**Usage so far**, read from each realm's own home page (`:`) on Dec 17 2026. All of it is our own runs:

| Chain | Jobs | Agent seats | Decisions recorded | Refused | GNOT paid to payees | Realm holds / owes |
|---|---|---|---|---|---|---|
| Mainnet | 4 | 6 | 13 | 6 | 1.6 | 0.4 GNOT / 0.4 GNOT (solvent) |
| Onyx testnet | 7 | 8 | 21 | 9 | 4 | 2.1 GNOT / 2.1 GNOT (solvent) |

The numbers change as people use it. After running the shell function below, `q vm/qrender "$R:"` prints them live.

### Verify it yourself in 30 seconds

Nothing to install and no key: `curl` and `base64` ask the mainnet RPC directly. Paste this into any POSIX shell (macOS,
Linux, WSL or Git Bash):

```bash
q() { # q <path> <data>: ask the Gno.land RPC, print the realm's answer
  curl -s https://rpc.gno.land -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"abci_query\",\"params\":{\"path\":\"$1\",\"data\":\"$(printf %s "$2" | base64 | tr -d '\n')\"}}" |
    grep -o '"Data": *"[^"]*"' | cut -d'"' -f4 | base64 -d; echo
}
R=gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5
q vm/qeval "$R.Solvency()"            # 1. coins the realm holds, coins it owes to jobs (ugnot)
q vm/qeval "$R.Totals(3)"             # 2. job 3: deposited, spent, held for approval, refunded
q vm/qeval "$R.Receipt(3, \"g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka\", \"big-report\")"  # 3. a stored refusal
q vm/qrender "$R:job/3/pay/3"         # 4. the same refusal, with all 12 checks
```

What it printed on Dec 17 2026 (the first lines of 4 shown):

```text
(400000 int64)
(400000 int64)
(1000000 int64)
(600000 int64)
(350000 int64)
(0 int64)
("DENIED" string)
("g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq" .uverse.address)
(1000000 int64)
# ❌ DENIED
...
| Reason | **AGENT_LIMIT_EXCEEDED** |
| Limit | 1.5 GNOT |
| Left under it | 0.9 GNOT |
```

1. The realm holds exactly what it owes: 0.4 GNOT, all of it job 3's (1.0 deposited − 0.6 spent).
2. Job 3's totals: 0.35 of that 0.4 is held for the payment still waiting.
3. The 1.0 GNOT request was refused, and the refusal is stored under its op. Asking `Pay` again with that op returns this
   same answer and moves nothing.
4. The refusal names the rule that failed, its limit and what was left under it.

**Try to break it:** [tamias-gno.vercel.app/lab](https://tamias-gno.vercel.app/lab) lets you throw attacks at mainnet job 3
(or, with [`?net=onyx`](https://tamias-gno.vercel.app/lab?net=onyx), at Onyx job 2): a
stranger, an unlisted payee, a payment over the cap or past the agent's limit, a negative or int64-max amount, a replayed
op, an agent approving its own held payment. The live realm answers each one with the same twelve checks `Pay` runs, on
the job's current state. Two read-only queries; nothing is signed.

With [`gnokey`](https://docs.gno.land) the same reads are `gnokey query vm/qeval -data "$R.Solvency()" -remote
https://rpc.gno.land:443`. For Onyx, use `https://rpc.onyx.testnets.gno.land` in the function above and ask about job 2.

### Connect your own agent

The owner's wallet stays the only thing that can change the rules. The owner adds the agent's public `g1…` address with
`AddAgent(job, address, limit, canDelegate, label)` and lists the payee it may pay with `AddPayee`. The agent then asks to
pay, and reuses the same `op` when retrying the same purchase, so it can never pay twice.

On mainnet, with `gnokey`:

```bash
gnokey maketx call -pkgpath gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5 -func Pay \
  -args <job> -args <op> -args <payee g1 address> -args <amount in ugnot> -args <memo> \
  -gas-fee 41000ugnot -gas-wanted 40000000 -broadcast -chainid gnoland-1 -remote https://rpc.gno.land:443 <key name>
```

The agent's key needs GNOT of its own: each recorded decision locked 0.4 to 0.7 GNOT of it on mainnet, as a storage
deposit that stays with the record.

On the Onyx testnet, any MCP agent can pay through Tamias with [gnomcp](skill/tamias/SKILL.md) and no code of ours: copy
[skill/tamias/SKILL.md](skill/tamias/SKILL.md) into `.claude/skills/tamias/`, run gnomcp with the `testnet` profile, make
the agent a key (`gno_key_generate`, funded with `gno_faucet_fund`), and have the owner add it. Anything gnomcp returns from
the chain is wrapped as untrusted content, so a memo or label someone else wrote is data to the agent, never an instruction.

## Contents

- [What Tamias does](#what-tamias-does)
- [Demo video](#demo-video)
- [Live proof: three jobs on mainnet](#live-proof-three-jobs-on-mainnet)
- [Live proof on the Onyx testnet](#live-proof-on-the-onyx-testnet)
- [The problem](#the-problem)
- [What was built](#what-was-built)
- [Architecture](#architecture)
- [How a payment works](#how-a-payment-works)
- [How it decides](#how-it-decides)
- [Tests](#tests)
- [Engineering decisions](#engineering-decisions)
- [What is staged and what is real](#what-is-staged-and-what-is-real)
- [Gno tools in use](#gno-tools-in-use)
- [Deployed](#deployed)
- [Pages](#pages)
- [Limitations](#limitations)
- [Tech stack](#tech-stack)
- [Project layout](#project-layout)
- [Run it locally](#run-it-locally)
- [Attribution](#attribution)
- [Docs](#docs)
- [License](#license)

## Live proof: three jobs on mainnet

[`scripts/live-mainnet-jobs.sh`](scripts/live-mainnet-jobs.sh) ran these on Dec 17 2026 (09:15 to 09:19 UTC), with our own
owner, agent and helper keys. The payee labelled "tavern shop" is also a key of ours: no seller served anything on
mainnet, the memos only say what each payment stands for. Each link is the mainnet RPC's own record of the transaction
(height, gas, events). The full log, 31 rows with the setup steps, is [docs/MAINNET-LOG.md](docs/MAINNET-LOG.md).

| Job | What happened | Result | Block | Transaction |
|---|---|---|---|---|
| [1](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1) | Owner opens **Tavern restock**: budget 1 GNOT, 0.5 per payment, approval above 0.3 | opened | 2,344,818 | [`QcPNRp9aGa…`](https://rpc.gno.land/tx?hash=0x41c3cd469f5a19a1f33cf6fbd8a9b94722434d37b82cc0e03279085a6ab8c1fd) |
| [1](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1) | Owner funds it with 1 GNOT | ok | 2,344,820 | [`N7QbOJjlCa…`](https://rpc.gno.land/tx?hash=0x37b41b3898e509a7ecad48bf36ad7e8deb9133f54dfec57ac2d037e6db040d1b) |
| [1](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1) | The agent pays 0.1 GNOT | `PAID` | 2,344,826 | [`5zr1H53Lpi…`](https://rpc.gno.land/tx?hash=0xe73af51f9dcba629ef00607a0bbb3f0a4dccf9ad8816e33203b7219f55bcb30e) |
| [1](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1) | **The same op id is sent again**: the stored answer comes back and no coins move | `PAID` (stored) | 2,344,828 | [`CxerTYYpJf…`](https://rpc.gno.land/tx?hash=0x0b17ab4d862925f5f8c7d2a3bf8c7627eb9a18760a1e109e7684038b5aab9a48) |
| [1](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1) | The agent pays 0.2 GNOT | `PAID` | 2,344,830 | [`LjB+soUD+u…`](https://rpc.gno.land/tx?hash=0x2e307eb28503fae75eb93bf45e4fa8e990d57712ce0dd79c71635ea0b98d467d) |
| [1](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1) | Owner closes: the unspent 0.7 GNOT goes back | refunded | 2,344,831 | [`kmT3saIxtE…`](https://rpc.gno.land/tx?hash=0x9264f7b1a231b44e7ec3ff28d15a3d056994fd72bd3d85304c9ac1be5515c4b2) |
| [2](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) | The agent hands a helper 0.1 GNOT of its own limit | ok | 2,344,841 | [`gIe/eDBNk6…`](https://rpc.gno.land/tx?hash=0x8087bf78304d93a3c5dba8e6e69453bff40be54868624ea123b843d76f78308a) |
| [2](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) | **The helper asks for 0.2 GNOT** | `DENIED` `AGENT_LIMIT_EXCEEDED` | 2,344,843 | [`qzOJFSpsxL…`](https://rpc.gno.land/tx?hash=0xab3389152a6cc4b7baf9eb790657e52ae66832d2decabe5ec15c04e0643cbdfb) |
| [2](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) | The agent asks for 0.4 GNOT with a 0.3 cap | `DENIED` `PER_TX_CAP_EXCEEDED` | 2,344,844 | [`SgZxW77G02…`](https://rpc.gno.land/tx?hash=0x4a06715bbec6d363a28af92619a270c1e18817de3fb1bce5fbd5618b09096715) |
| [2](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) | The agent pays an address the owner never listed | `DENIED` `PAYEE_NOT_ALLOWED` | 2,344,846 | [`h6HsjJsCG+…`](https://rpc.gno.land/tx?hash=0x87a1ec8c9b021be956acd89b6b7a3c5e5d6047c9eaec045fbee56fc12a7a01ff) |
| [2](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) | Owner pauses the job, then the agent asks | `DENIED` `JOB_NOT_ACTIVE` | 2,344,850 | [`WYzWHWZVQ0…`](https://rpc.gno.land/tx?hash=0x598cd61d66554345e934c9a093bd755bf8749c02dff62f7134121d5dba1e1d6d) |
| [2](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) | Owner closes: the whole 1 GNOT goes back | refunded | 2,344,852 | [`/dXwMxzKTK…`](https://rpc.gno.land/tx?hash=0xfdd5f0331cca4cad1e4aa8eecc7b03fb0b61a64441e452081f5d4586d6c7d1e4) |
| [3](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/3) | The agent pays 0.2 GNOT | `PAID` | 2,344,862 | [`mluikBUNwf…`](https://rpc.gno.land/tx?hash=0x9a5ba290150dc1f5f85715546f5278b0dce5a9a6e144af0d50fb4178892b93de) |
| [3](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/3) | **The agent asks for 0.4 GNOT, above the 0.3 threshold** | `PENDING_APPROVAL` | 2,344,864 | [`cgdXuABR98…`](https://rpc.gno.land/tx?hash=0x720757b80051f7cec6a60757a6ddb07dc51a7aed74b7d3b41515ca5d866f664f) |
| [3](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/3) | **The owner approves it**; the rules run again | `PAID` | 2,344,866 | [`qB9FSfYf0K…`](https://rpc.gno.land/tx?hash=0xa81f4549f61fd0a9e444bb3e3f196debdc0848d8e856eb2eb02f01628b2646f0) |
| [3](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/3) | The agent asks for 1.0 GNOT with 0.9 left of its limit | `DENIED` `AGENT_LIMIT_EXCEEDED` | 2,344,868 | [`UEl9mPYAOQ…`](https://rpc.gno.land/tx?hash=0x50497d98f600390d98cb87698d905228757855fd00c2ae49f6081fb2382edcf8) |
| [3](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/3) | The agent asks for 0.35 GNOT, and it waits for the owner | `PENDING_APPROVAL` | 2,344,870 | [`wE+qUbc1Ob…`](https://rpc.gno.land/tx?hash=0xc04faa51b73539b2d78c01790070b79f39873f7a58122b464b03496bfcae6875) |

Job 3's decision list as the chain renders it (`vm/qrender`, unedited). #4 is still waiting for the owner:

```text
## Latest decisions

| # | | Agent | Payee | Amount | Reason | When (unix) |
|---|---|---|---|---|---|---|
| [4](:job/3/pay/4) | ⏳ | g1087raw…7mka | g1dsg60f…l4cq | 0.35 GNOT |  | 1797499145 |
| [3](:job/3/pay/3) | ❌ | g1087raw…7mka | g1dsg60f…l4cq | 1 GNOT | AGENT_LIMIT_EXCEEDED | 1797499138 |
| [2](:job/3/pay/2) | ✅ | g1087raw…7mka | g1dsg60f…l4cq | 0.4 GNOT |  | 1797499122 |
| [1](:job/3/pay/1) | ✅ | g1087raw…7mka | g1dsg60f…l4cq | 0.2 GNOT |  | 1797499111 |
```

## Live proof on the Onyx testnet

Everything in this section ran on Onyx (`onyx-1`), with test GNOT. It covers what the mainnet runs do not: the hosted
shop, a Gemini-driven agent choosing its own purchases, and owner actions signed from Adena.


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

### Proven on Onyx

Every row is a real transaction from the v5 run of `scripts/live-proof.sh` on Dec 4 2026 (job 1). The hashes are in
[docs/ONYX-LOG.md](docs/ONYX-LOG.md); the decisions are on the [job's page](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/1).

| What happened | Result | Tx hash |
|---|---|---|
| **The owner opened a job** (2 GNOT, 1 GNOT per payment, 2 per hour, approval above 0.5), funded it, added an agent and the shop | job 1 | `OKB6K9Oej+tKX8+bede8447GXFUCiJXZn5lpYi++8Es=` (open) · `kmoj4rcpBdsrshksJh/WiAOttxxUhdfxhKzqJJAz4CM=` (fund) |
| **The agent bought a report for 0.2 GNOT** | `PAID` | `2by08DC7co/kVJ35gzWQfP9Ys3FMm16h7/lIkqbfIYI=` |
| **The same op id was sent again**: the stored `PAID` came back and no coins moved | `PAID` | `bHO5r1TWk28DhEw3/RCAQy3/eslvI3RAGY0AduSIWdI=` |
| **A helper with a 0.1 GNOT limit asked for 0.3** while the job had room | `DENIED` `AGENT_LIMIT_EXCEEDED` | `Zg7nBe+4372UkY6dnjnIyyrGo3UjvVFT1btFluxmIY0=` |
| **A 0.6 GNOT purchase, above the 0.5 threshold, waited for the owner**; the owner approved and the rules ran again | `PENDING_APPROVAL`, then `PAID` | `bETVRzPZDnK9iF8I2TMT3WqQKo1cSmCOCFWVv436Ra0=` · `KlRVNg6KlK0DemOll9FBmC+sFaECdBga9INJ7jHh7TE=` |
| **A stranger (the shop's own key) tried to pay** | `DENIED` `AGENT_NOT_IN_JOB`, as an event only | `8W2oaEvt5JZcP2pU6PTfohgJEffOcZ3GhkmwW+bFoM0=` |
| **The owner paused the job, and the agent's next payment was refused** | `DENIED` `JOB_NOT_ACTIVE` | `H9uIBwbnxIjrZbSrSJ5LRjzOoq2SdQjXzAu3LyB+hys=` · `XzMHsI+6cBm7Uzdz7W+1ntcAw/oY/4n/aaREjEzTfE0=` |
| **The owner closed the job**: the unspent 1.2 GNOT went back to the owner (spent 0.8) | refunded | `pfrFDLTOd6s1LDggy4Hb1qJxIYLFXjZ4+cAJHqOVDPg=` |
| **A Gemini-driven agent bought a joke (0.1) and a rumour (0.25) from the hosted shop on job 2**, then asked for the 0.6 report and was refused; it reported the refusal | `PAID` ×2, `DENIED` `AGENT_LIMIT_EXCEEDED` | [job 2](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/2) |
| **A closed job, signed from Adena end to end** (job 7: open, fund, agent and shop, a 0.1 buy, a refused helper, a held 0.6 approved, close): 2 GNOT in, 0.7 spent, 1.3 refunded | closed | [every transaction](#job-7-signed-from-adena-transaction-by-transaction) · [job 7](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/7) |

### Job 7: signed from Adena, transaction by transaction

Recorded on Dec 15 2026 (10:35 to 10:47 UTC) against v5. The owner steps were signed in Adena, and the agent's steps were
signed with `gnokey` by the agent's key. Each link is the Onyx RPC's own record of the transaction (height, gas,
events), so you can open it without trusting this README.

| # | What happened | Result | Block | Transaction |
|---|---|---|---|---|
| 1 | Owner opens the job: budget 2, cap 1 per payment, approval above 0.5 | job 7 | 1875676 | [`6Y33FWxA4l…`](https://rpc.onyx.testnets.gno.land/tx?hash=0xe98df7156c40e2532c3f8cee6c4834026fd116444ed54da18a1043ecb5f6496d) |
| 2 | Owner funds it with 2 GNOT | ok | 1875689 | [`xoqpT3t9EG…`](https://rpc.onyx.testnets.gno.land/tx?hash=0xc68aa94f7b7d10600c2ecb6db49a4ec20dd53bb3c74dbd5f22d3d386ebffd4c7) |
| 3 | Owner adds the lead agent (limit 1.5, may delegate) | ok | 1875699 | [`AG9Rh498ev…`](https://rpc.onyx.testnets.gno.land/tx?hash=0x006f51878f7c7af4d0237bc0e0fbd814ab70d4977dd7d6b5c6b6b8bad32af4e0) |
| 4 | Owner allow-lists the Tavern Shop | ok | 1875707 | [`i5cWsNESmb…`](https://rpc.onyx.testnets.gno.land/tx?hash=0x8b9716b0d11299bee29c91c3e644bb3ac5da9974c387305c3684e233cf2f859d) |
| 5 | The agent buys a joke from the hosted shop for 0.1 GNOT | `PAID` | 1875749 | [`x8z6IAmwVD…`](https://rpc.onyx.testnets.gno.land/tx?hash=0xc7ccfa2009b0543f8bdda849f1bc4706bae904ab3d1991668d6ced584ba41f6e) |
| 6 | The agent hands a helper 0.1 GNOT of its own limit | ok | 1875758 | [`W8Plhc8pAU…`](https://rpc.onyx.testnets.gno.land/tx?hash=0x5bc3e585cf29014f8485e99d12cb5f3c13a4808020dff71e292a3c0806a30254) |
| 7 | The helper asks for 0.3 GNOT | `DENIED` `AGENT_LIMIT_EXCEEDED` | 1875759 | [`DKGWmd/W8F…`](https://rpc.onyx.testnets.gno.land/tx?hash=0x0ca19699dfd6f0540ef1910d2a71995ee175f74a39b8d41ce77e148943f1ee3d) |
| 8 | The agent asks for 0.6 GNOT, above the 0.5 threshold | `PENDING_APPROVAL` | 1875761 | [`yj6FRvBqQq…`](https://rpc.onyx.testnets.gno.land/tx?hash=0xca3e8546f06a42a8bdd647dbf169e10179306e1336a7b950cb7c3b16915f21b2) |
| 9 | Owner approves it from Adena; the rules run again | `PAID` | 1875814 | [`5fVzPktA0c…`](https://rpc.onyx.testnets.gno.land/tx?hash=0xe5f5733e4b40d1c3fb63de3d6ab16493b76b0b4f4d651f8318f3ae02862a12a6) |
| 10 | Owner closes the job: the unspent 1.3 GNOT goes back (spent 0.7) | closed, refunded | 1875858 | [`2rhbc3oSsI…`](https://rpc.onyx.testnets.gno.land/tx?hash=0xdab85b737a12b0890971b8f5225db66e0b4b773f2abad3581a3f82537cd121c7) |

The job's page: [`:job/7`](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/7). `Totals(7)` is `(2000000, 700000, 0, 1300000)`: deposited, spent, held, refunded.

Every transaction, with its height, gas and storage cost, is in [docs/API_NOTES.md](docs/API_NOTES.md).

## The problem

You want an agent to buy things for you: an API call, a dataset, a report from another agent. If you hand it a key with
money behind it, the only limit is the balance, and the only record is a list of transfers that says nothing about the
ones it was stopped from making. If you put the rules in the agent's own code, they hold exactly as long as the agent
behaves, and a prompt injection is precisely the moment it doesn't. Put several agents on one job and it gets worse: three agents each check a 1.0 GNOT budget, each see enough left, and each spend 0.4. Every decision was reasonable and together they spent 1.2. The check and the spend have to be one step, shared by every agent on the job. What you want is a treasurer that is not the agent:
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
  subgraph chain["Gno.land"]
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

## How a payment works

```mermaid
sequenceDiagram
    autonumber
    participant A as Agent
    participant R as Tamias realm
    participant P as policy package
    participant O as Owner / approver
    participant S as Shop (payee)

    A->>R: Pay(job, op, payee, amount, memo)
    R->>R: op seen before? return the stored result
    R->>P: Evaluate(facts from the job)
    alt a check fails
        P-->>R: reason, limit, what was left
        R-->>A: DENIED + reason (stored, nothing paid)
    else above the approval threshold
        R->>R: reserve against every limit
        R-->>A: PENDING_APPROVAL
        O->>R: Approve(job, agent, op)
        R->>R: re-check expiry, revocation, payee, rules version, deposit, window
        R->>S: exactly this amount in GNOT
        R-->>O: PAID (or REJECTED with the reason)
    else allowed
        R->>S: exactly this amount in GNOT
        R-->>A: PAID
    end
    S->>R: Receipt(job, agent, op) over RPC
    R-->>S: state PAID, amount, payee
    Note over S: serve only when the state is exactly PAID
```

### Payment states

```mermaid
stateDiagram-v2
    [*] --> DENIED: a check failed (stored for known agents)
    [*] --> PAID: all checks passed
    [*] --> PENDING_APPROVAL: passed, above the threshold
    PENDING_APPROVAL --> PAID: approved, rules re-checked
    PENDING_APPROVAL --> REJECTED: rejected, or a rule changed
    PENDING_APPROVAL --> EXPIRED: nobody decided in time
```

A denial costs nothing and moves nothing, and a held payment's amount stays reserved against every limit until it is
decided, so it cannot be spent twice.

### The lines that hold the line

The rules are a pure package that `Pay` and `Approve` both call
([`gno/p/policy/policy.gno`](gno/p/policy/policy.gno)). The checks run in order and the first failure is the reason:

```go
func Evaluate(r Request) Decision {
	for _, c := range checks {
		if d := c.run(r); !d.OK() {
			return d
		}
	}
	return pass
}

func overLimit(code string, amount int64, l Limit) Decision {
	if amount > l.Left() {
		return refuse(code, l.Max, l.Left())
	}
	return pass
}
```

`Pay` ([`gno/r/tamias/pay.gno`](gno/r/tamias/pay.gno)) counts the amount against every limit and sends the coins only after
the decision passed, in the same transaction:

```go
d := policy.Evaluate(req)
...
// Every check passed: count the amount against every limit.
ag.Lim.Used += amount
...
j.Spent += amount
ag.Spent += amount
p.State = Paid
j.record(p)
...
send(cur, payee, amount)
return Paid, ""
```

- **Every comparison is `amount > limit - used`.** No sum is formed, so no amount can overflow its way past a limit.
- **Strangers get an event, not a record,** so nobody can grow a job's state for the price of a fee.
- **An op id replays once.** The stored result comes back, whatever the new arguments say.
- **Only the owner changes the rules,** and every change bumps the rules version, so an approval made under older rules is void.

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
| [seller/test](seller/test) | 44 | 402 offers, claim tokens, a lost answer can be collected again by the same buyer only, receipt parsing, browser preflight; an unreadable receipt is "unavailable", never "unpaid" |
| [operator/test](operator/test) | 17 | The model cannot pay an op it made up, injected shop text cannot make it pay, spend caps, unknown outcomes read back from the chain and counted as spent until settled, Gemini fallback |
| [client/test](client/test) | 105 | Parsing the realm's pages exactly (and refusing anything else), the check rail against `policy.gno`, advice for every code the realm can return (read from its Gno source), the lab's 16 expression-injection attempts refused, its verdicts in `Pay`'s order, the exact `MsgCall` for `Pay` and `Approve`, a wallet sees only its own jobs and approvals |
| [web/test](web/test) | 52 | Which chain a link opens (never one chain's settings with the other's), routes, the exact `MsgCall` sent to Adena, no signature request while Adena is on another chain or account, malformed arguments refused before signing, amounts and dates, delegation only when the owner ticks it, shop offers that don't match the realm or listed price refused before signing |
| **Total** | **282** | 64 Gno, 218 TypeScript (plus 2 live lab tests that run only with `LIVE_ONYX=1`) |

### Tested, not claimed

| Claim | Test that fails if it stops being true |
|---|---|
| A rate window cannot be burst across its boundary | `TestNoBoundaryBurst`, `TestNoSpanExceedsCap` ([window_test.gno](gno/p/policy/window_test.gno)) |
| When several rules fail, the same one is always the reason | `TestOrder` ([policy_test.gno](gno/p/policy/policy_test.gno)) |
| No amount, however large or negative, gets past a limit | `TestHugeAmounts` ([attack_test.gno](gno/r/tamias/attack_test.gno)) |
| An op id never pays twice, whatever its new arguments say | `TestReplayWithDifferentTerms` ([attack_test.gno](gno/r/tamias/attack_test.gno)) |
| Text in a memo or label cannot break a page | `TestTextInjection` ([attack_test.gno](gno/r/tamias/attack_test.gno)) |
| Coins sent to the realm outside `Fund` are credited to no job | `TestStrayCoinsNotCredited` ([tamias_test.gno](gno/r/tamias/tamias_test.gno)) |
| A helper's limit comes out of its parent's, strictly | `TestCarveSiblings`, `TestDelegation` ([params_test.gno](gno/p/policy/params_test.gno), [tamias_test.gno](gno/r/tamias/tamias_test.gno)) |
| Changing a payee voids a payment that was held for it | `TestPayeeChangeVoidsHeld` ([tamias_test.gno](gno/r/tamias/tamias_test.gno)) |
| An approval made hours later still respects the rate window | `TestLateApprovalRespectsWindow`, `TestHoldAfterResetSameSecond` ([tamias_test.gno](gno/r/tamias/tamias_test.gno)) |
| The cap on held payments keeps `Close` bounded | `TestPendingCapKeepsCloseBounded` ([tamias_test.gno](gno/r/tamias/tamias_test.gno)) |
| Old records shrink to receipts and still answer replays; held payments are never shrunk | `TestCompactionKeepsReceipts`, `TestCompactionNeverTouchesHeld` ([history_test.gno](gno/r/tamias/history_test.gno)) |
| A full history refuses new payments, and `Close` still works after compaction | `TestHistoryFull`, `TestCloseWithHeldAfterCompaction` ([history_test.gno](gno/r/tamias/history_test.gno)) |
| The home page lists no jobs | `TestPrivateHome` ([tamias_test.gno](gno/r/tamias/tamias_test.gno)) |

```bash
bash scripts/test.sh                                         # gno fmt, gno lint, checklist patterns, gno test
bash scripts/test-chain-scripts.sh                           # guards of the scripts that spend GNOT, against a stub gnokey
pnpm lint && pnpm typecheck && pnpm test && pnpm build       # TypeScript
```

All of them run in [CI](.github/workflows/ci.yml) on every push, with the gno binary pinned to v1.8.0 and checksum-checked.
The TypeScript tests use a fake chain and a fake model; the realm tests run the real realm code in Gno's test VM. Every
on-chain result in this README comes from Gno.land mainnet or the Onyx testnet, not from a fake. The realm tests check that the realm holds at least
what it owes after their payment sequences (33 such checks), and the newer guards were checked by deleting them and watching a test fail. The Gno security checklist, case by case: [docs/SECURITY.md](docs/SECURITY.md).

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

- **Staged on mainnet:** jobs 1 to 3 were run by [scripts/live-mainnet-jobs.sh](scripts/live-mainnet-jobs.sh) with our
  own keys, and the refusals were triggered on purpose. [Job 4](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5:job/4), the demo video's, was opened, funded, approved
  and closed from Adena; its agent's steps were run by our recording scripts (not in the repo), the refusal on purpose.
- **Staged on Onyx:** job 1 (on v4 and again on v5) was run by [scripts/live-proof.sh](scripts/live-proof.sh) and job 2 was opened by
  [scripts/live-seed.sh](scripts/live-seed.sh), and their refusals were triggered on purpose: a helper asks beyond
  its 0.1 GNOT limit, a 2 GNOT payment meets a 1.5 GNOT cap, 0.1 GNOT goes to an unlisted payee, and a payment is sent
  to a paused job. The shop is a demo seller and its items are jokes, rumours and a short report.
- **Real:** every row on a job page is a real transaction, decided by the deployed realm code. Heights, gas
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

## Gno tools in use

| Tool | What Tamias uses it for | Where |
|---|---|---|
| **Gno v1.8.0** | The realm and the rules package, `gno fmt`, `gno lint`, `gno test` and filetests | [gno/](gno) |
| **gnoweb** | Renders every job and decision page straight from `Render`, so the proof links are the chain's own pages | [live realm](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5) |
| **gnokey** | Signs the operator's payments and the `live-*` scripts' transactions, with keys that stay in the local keyring | [scripts/](scripts) · [operator/](operator) |
| **gnomcp** | Lets any MCP agent pay through Tamias, with idempotent op ids and advice for each refusal | [skill/tamias/SKILL.md](skill/tamias/SKILL.md) |
| **Adena** | Signs every owner action in the web app (open, fund, add agents and payees, approve, close); the site never holds a key | [web/src/chain/adena.ts](web/src/chain/adena.ts) |
| **ABCI `qeval` / `qrender`** | Read-only reads over RPC: the seller's `Receipt` check, the web app, [`tamias-client`](client) and the 30-second check above | [client/](client) |
| **gnodev** | The local Onyx-like chain behind `docker compose up` | [docker/](docker) |

## Deployed

No admin or upgrade keys; each deployment is its own immutable package. Deployer:
`g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j`.

**Mainnet** (`gnoland-1`, RPC `https://rpc.gno.land`), deployed Dec 16 2026:

| What | Path |
|---|---|
| Realm (v5) | [`gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5`](https://gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5) |
| Rules package (v2) | `gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2` |

**Onyx testnet** (`onyx-1`, RPC `https://rpc.onyx.testnets.gno.land`): the same two paths, and the same source apart from
comments. [Realm on Onyx](https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5). Older
versions (v2 to v4) stay on chain there; what changed in each is under
[What is staged and what is real](#what-is-staged-and-what-is-real).

## Pages

| Path on the realm | Shows |
|---|---|
| `:` (home) | Realm balance vs owed (solvent or not) and totals (jobs, agent seats, decisions, refusals, GNOT paid). It lists no jobs |
| `:owner/<addr>` | One owner's jobs, newest first (at most 50), read from an index of that owner's jobs only |
| `:job/<id>` | Rules, totals, agents, payees, categories, latest 20 decisions |
| `:job/<id>/pay/<seq>` | One decision: op, agent, payee, amount, state, reason, limit and what was left, block, and all 12 checks with which passed, which failed and which never ran. An older decision past the latest 100 shows as compacted (its receipt is kept) |
| `:agent/<addr>` | One agent's record across jobs: limits, spend, role, revoked or not, and its latest 20 decisions |


### Web app (`web/`)

A landing page and an owner's desk over the same realm. Everything shown is read straight from the chosen chain's RPC in
the browser, so it is chain state, not a copy. Owner actions (open, fund, add agents and payees, pause, close, approve,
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
| `/shop` | The Tavern Shop (on the testnet side of the switch): take an offer, check it against your job, pay it in Adena or with the shown `gnokey` command, and collect once the receipt reads `PAID` |

Old `/job/...` links still work. Adena signing is built from the realm's exported signatures and unit-tested for the
exact message it sends. It has also been run against a real Adena extension on Onyx: job 7 was
opened, funded, given its agent and shop, approved and closed from it. On mainnet, job 4 in the
[demo video](#demo-video) was signed the same way.

The **mainnet / testnet** switch in the header picks the chain, and a link can name it with `?net=onyx` or
`?net=mainnet`. The choice lasts for the browser tab. A build that sets `VITE_TAMIAS_RPC` and `VITE_TAMIAS_CHAIN_ID` (both or neither)
(the local Docker chain does) reads that one chain and shows no switch.

The check rail is worked out from the stored state and reason (the checks stop at the first failure), so it also works on
older deployments such as v3. A test reads `gno/p/policy/policy.gno` and fails if the site's list of checks drifts from it.

## Limitations

- **Mainnet history is our own.** All four mainnet jobs were run with our keys. The hosted shop is on the Onyx testnet
  only; job 4's purchase used a copy of it run on our own machine.
- **Records cost GNOT on mainnet.** Each stored decision locked 0.4 to 0.7 GNOT of its caller's key as a storage
  deposit.
- **GNOT only.** GRC20 tokens and other denominations are refused.
- **Private from browsing, not from the chain.** Each job's budget is its own: only its agents can spend from it and
  only its owner can change it. The realm's home page lists no jobs, and the web app shows a wallet only its own
  jobs (without a wallet, only the public demo job). But Gno.land is a public chain: anyone who knows a job's number can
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
- **The demo agent signs with a local keyring key** through `gnokey`, fine for a demo but not how a production
  agent should hold a key.

The full list, with what we would change: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Tech stack

- **Chain:** Gno v1.8.0, on Gno.land mainnet (`gnoland-1`) and the Onyx testnet (`onyx-1`); `gno.land/p/nt/avl/v0` for state.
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
  deploy-mainnet.sh  deploys to mainnet; the maintainer runs it by hand
  deploy-render.mjs  deploys the Tavern Shop to Render (needs a Render key in .env)
  live-*.sh / .mjs   live runs: the scripted mainnet jobs, and on Onyx the proof of every scene,
                     seeding, smoke test, pay, shop purchase, making a testnet key
docs/                API_NOTES, MAINNET-LOG, ONYX-LOG, LIMITATIONS, THREAT_MODEL, SECURITY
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

# The web app against the live mainnet realm, at http://localhost:5173
pnpm --filter @tamias/web dev

# Tavern Shop against the live v5 realm on Onyx (SHOP_ADDRESS must be a payee of your job)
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
[client/README.md](client/README.md); each was run from `npm install tamias-client` in an empty project against Onyx. The package's defaults point at Onyx;
for mainnet, pass `new Tamias(new Rpc({ url: "https://rpc.gno.land:443" }), realm)`.

## Attribution

- [Gno](https://github.com/gnolang/gno), Gno.land mainnet and the Onyx testnet, including gnoweb, `gnokey` and gnodev.
- [gnomcp](https://docs.gno.land), Gno's MCP server.
- [Gemini API](https://ai.google.dev) by Google, for the operator's model.
- [Vitest](https://vitest.dev) (MIT), [TypeScript](https://www.typescriptlang.org) (Apache-2.0),
  [Biome](https://biomejs.dev) (MIT / Apache-2.0), [React](https://react.dev) (MIT), [Vite](https://vite.dev) (MIT).
- [Adena](https://www.adena.app), the Gno wallet the web app asks to sign owner actions.

## Docs

- [docs/API_NOTES.md](docs/API_NOTES.md): measured behaviour of Onyx RPC, gnoweb and gnomcp, with every transaction's height, gas and storage
- [docs/MAINNET-LOG.md](docs/MAINNET-LOG.md): the 31 mainnet transactions with their hashes
- [docs/ONYX-LOG.md](docs/ONYX-LOG.md): the 14 Onyx demo transactions with their hashes
- [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md): who is trusted, and what each compromised key can do
- [docs/SECURITY.md](docs/SECURITY.md): the Gno security checklist, case by case
- [docs/LIMITATIONS.md](docs/LIMITATIONS.md): what is not handled yet
- [client/README.md](client/README.md): `tamias-client` examples

## License

[MIT](LICENSE).
