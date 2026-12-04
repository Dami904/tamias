# Demo video: script and shot list

About 2 minutes, recorded by the maintainer. Every number on screen comes from a real Onyx transaction; nothing is
mocked. Before recording, run `scripts/live-proof.sh` once on the realm used in the video so the hashes in
`docs/ONYX-LOG.md` match what is shown, and open the pages listed under "Tabs to have open".

## Tabs to have open

1. The web app landing page (`#/`), then the desk (`#/app`) with Adena connected as the owner key.
2. The job page in the web app (`#/app/job/<id>`) for a fresh job, and the same job on gnoweb
   (`…/tamias/v4:job/<id>`).
3. A terminal in the repo root, font large, with the operator and the Tavern Shop ready to start.
4. The Onyx block explorer, if it indexes Onyx on the day; otherwise the decision page `…:job/<id>/pay/<seq>`,
   which shows the block height and time.

## Script

| Time | Scene | On screen | Voice-over (say it plainly) |
|---|---|---|---|
| 0:00 | The problem | Landing page hero | "Put three agents on one budget and each sees 1 GNOT left. Each spends 0.4. Together they spent 1.2. Giving each a wallet doesn't fix that; checking first doesn't either. The check and the spend have to be one step that no agent can talk its way past." |
| 0:15 | The answer | Landing, scroll to the rules | "Tamias is a Gno realm. It holds the job's GNOT and pays only when every rule the owner set passes, at the moment of payment, on-chain. Twelve checks, in a fixed order; the first one that fails is the reason." |
| 0:25 | Open and fund | Desk → New job: title, budget 2, cap 1, approval above 0.5 → Adena popup → signed | "I open a job and fund it from my own wallet. Adena signs; the realm holds the coins." |
| 0:40 | Add people | Add the lead agent (limit 1.5, may delegate) and the Tavern Shop as payee | "One agent, one shop. Anyone else is refused by default." |
| 0:50 | A real buy | Terminal: the AI operator asks the shop, gets a 402 offer, pays, the shop serves | "The agent wants a report. The shop asks to be paid. The agent pays through Tamias, the shop checks the receipt on-chain and serves it. Paid once: the same op again moves nothing." |
| 1:05 | Delegation refused | Job page: the helper row, red, AGENT_LIMIT_EXCEEDED | "The agent hands a helper 0.1 of its own limit. The helper tries to spend 0.3. Refused: nothing moved, and the refusal is stored with the limit and what was left." |
| 1:20 | Approval | Inbox shows the held 0.6 → Approve → Adena → PAID | "Above 0.5 the payment waits for me. The realm re-checks every rule when I approve, not just when it was asked." |
| 1:35 | Stop and refund | Pause → agent's buy refused (JOB_NOT_ACTIVE) → Close → balance comes back | "I pause: every agent stops at once. I close: the unspent GNOT comes back to me." |
| 1:50 | Proof | gnoweb job page and a decision page with height and time | "This isn't my app's database. It's the realm's own page on gnoweb, readable by anyone, block by block." |
| 2:00 | End | Landing footer, repo link | "Tamias. Give your agents a job and a budget, not your wallet." |

## Shot notes

- Show the Adena popup each time a transaction is signed; never show a seed phrase, password or the keyring.
- Keep amounts small and round (0.2, 0.3, 0.6) so viewers can follow them.
- If a scene fails live, cut to the same step's row in `docs/ONYX-LOG.md` and say it was recorded by the script.
- Record at 1080p or higher; zoom the browser to 125% so table text is readable.
