# DoraHacks submission (draft)

Paste-ready text for the Gnome Tavern submission form. Fill in the items in [brackets] before submitting on Dec 17.

## Name

Tamias

## One line

Give your AI agents a job and a budget, not your wallet: a Gno realm that holds GNOT and pays only within the
owner's rules, and writes down every "no".

## Links

- Repo: https://github.com/Dami904/tamias
- Live realm (Onyx): https://onyx.testnets.gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5
- Live proof, every scene with its tx hash: https://github.com/Dami904/tamias/blob/main/docs/ONYX-LOG.md
- Web app: https://tamias-gno.vercel.app
- Tavern Shop (demo seller): https://tamias-tavern-shop.onrender.com/catalog
- Demo video: [video URL]

## Description

Put several AI agents on one budget and control becomes a race. Three agents each see 1 GNOT left, each spends 0.4,
and together they spend 1.2. A wallet per agent doesn't fix that, and neither does checking the balance first: the
check and the spend have to be one step that no agent, seller or server can talk its way past.

Tamias is that step, as a Gno realm. An owner opens a job, funds it with GNOT and sets the rules:
- a limit for each agent, which an agent can carve into helpers but never exceed
- allowed payees and category budgets
- a per-payment cap and an exact sliding rate window
- approval above a threshold

When an agent asks to pay, the realm runs twelve checks in a fixed order, at that moment, on-chain. The coins move
only if every check passes. Otherwise the refusal is stored with the rule that failed, the limit, and what was left
under it. The job's page is its own audit log, rendered by gnoweb. Each owner sees only their own jobs: the realm's
home page lists none, and the web app shows a wallet only the jobs it owns. An op id pays at most once. When the owner closes
a job, the unspent GNOT comes back.

On Onyx today (v5):
- **Job 1** ran every demo scene as real transactions (14 hashes in ONYX-LOG):
  - a payment, and a replay that moved nothing
  - a helper refused for exceeding its carved limit, while the job still had room
  - a held payment, approved by the owner
  - a stranger refused
  - pause, then close with refund
- **Job 2** is a realistic job:
  - a Gemini-driven agent bought from the Tavern Shop, a demo seller hosted on Render that serves only after reading the paid receipt in the realm
  - the realm refused its third buy, and the agent reported the refusal instead of retrying

## The Gno parts

- `p/…/tamias/policy`: a pure package with the twelve checks, the exact sliding window and strict carving. It is
  table-tested, and other realms can import it.
- `r/…/tamias`: escrow, jobs, agents, payees, approvals, receipts and the Render pages. There are no admin or upgrade
  keys. It follows the Gno security checklist; see `docs/SECURITY.md`.
- Built on Gno's own agent tooling: a gnomcp agent paid through it on v3, and `skill/tamias/SKILL.md` teaches an agent
  the realm's calls.

## Engineering

- 236 tests: 64 Gno (unit tests and filetests that pin events, gas and storage) and 172 TypeScript.
- "Try to break it" (https://tamias-gno.vercel.app/#/lab): attacks thrown at the live demo job, answered by the
  realm's own checks through read-only queries. Every refusal code comes with `retryable` and a next action.
- CI runs `gno fmt`, `gno lint`, `gno test` and pnpm lint, typecheck, test and build on every push.
- Every guard that prevents fund loss has a test that fails if the guard is deleted. A pre-deploy audit deleted five
  of them one at a time and the suite caught each one.
- Known gaps are written down in `docs/LIMITATIONS.md`, and who is trusted is in `docs/THREAT_MODEL.md`.

## Originality

Tamias is a new build on Gno. It takes the problem and some design ideas from the author's earlier project Bursar
(Arc/EVM), which is credited in the README; no code was copied. On Gno, every rule that Bursar enforced on a server
now lives in the realm, so there is no server in the money path.

## Built with

Gno v1.8.0 (gnokey, gnoweb, gnomcp), Onyx testnet, Adena wallet, TypeScript (React + Vite web app, Node seller and
operator), Gemini for the demo agent. An AI coding assistant was used during development; the README's Attribution
section says so.

## Usage and traction

[Who has tried it, how many addresses and jobs; see PLAN.md section 10. Report only real numbers.]
