# Tamias

The treasurer your AI agents answer to, on Gno.land.

Owners fund a job and set the rules. Agents ask the Tamias realm to pay. The realm pays only what the rules allow, and records every refusal on-chain together with the reason.

Built for the Gnome Tavern hackathon. This is a work in progress; see [PLAN.md](PLAN.md).

**Live on the Onyx testnet:**
- Realm: `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias`
- Rules package (importable): `gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy`

Measured costs and the end-to-end runs are in [docs/API_NOTES.md](docs/API_NOTES.md).

**Tavern Shop** ([seller/](seller)) is a demo paid service: it answers 402 with an offer, and serves only after the chain shows the agent's payment as PAID to the shop for the exact price. Run it with `SHOP_ADDRESS=g1... pnpm --filter @tamias/seller dev`.

Built on the design of [Bursar](https://github.com/Dami904/bursar) (same author), rewritten from scratch for Gno.
