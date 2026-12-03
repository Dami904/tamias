# Tamias

The treasurer your AI agents answer to, on Gno.land.

Owners fund a job and set the rules. Agents ask the Tamias realm to pay. The realm pays only what the rules allow, and records every refusal on-chain together with the reason.

Built for the Gnome Tavern hackathon. This is a work in progress; see [PLAN.md](PLAN.md).

**Live on the Onyx testnet:**
- Realm: `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2`
- Rules package (importable): `gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2`

The first deployment (the same paths without `/v2`) is retired: it does not count late approvals in the rate window.

Measured costs and the end-to-end runs are in [docs/API_NOTES.md](docs/API_NOTES.md). Who is trusted and what each
compromised key can do: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md). What is not handled yet:
[docs/LIMITATIONS.md](docs/LIMITATIONS.md). The Gno review checklist and attack tests: [docs/SECURITY.md](docs/SECURITY.md).

**Tavern Shop** ([seller/](seller)) is a demo paid service: it answers 402 with an offer, and serves only after the chain shows the agent's payment as PAID to the shop for the exact price. Run it with `SHOP_ADDRESS=g1... pnpm --filter @tamias/seller dev`.

**Operator** ([operator/](operator)) is an AI agent that shops and pays through Tamias with its own key. The model only gets typed tools (`catalog`, `get_offer`, `remaining_budget`, `pay`, `claim`): `pay` takes an op from an offer the operator fetched itself, so the model never picks a payee or an amount; claim tokens never reach the model; shop text is marked untrusted; only configured shops are contacted; a local spend cap sits on top of the realm's limits. Run `pnpm --filter @tamias/operator dev --scripted joke` (no model) or set `GEMINI_API_KEY` and run `pnpm --filter @tamias/operator dev "Buy a joke and a rumour"`.

**Any MCP agent** can use Tamias through gnomcp, Gno's own MCP server: [skill/tamias/SKILL.md](skill/tamias/SKILL.md) is a Claude Code skill (copy it to `.claude/skills/tamias/`) covering reads, paying with idempotent op ids, and what each refusal means. Verified on Onyx: paid, refused on-chain with `AGENT_LIMIT_EXCEEDED`, and a replay that moved nothing.

Built on the design of [Bursar](https://github.com/Dami904/bursar) (same author), rewritten from scratch for Gno.
