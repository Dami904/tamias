// The shop's decision for one claim, as a pure function so every rule is
// unit-tested. The server does the I/O around it.
import { timingSafeEqual } from "node:crypto";
import type { Receipt } from "./receipt.js";
import { type Offer, hashToken } from "./store.js";

const sameHash = (a: string, b: string): boolean =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export type Claim = { job: string; agent: string; op: string; token: string };

export type Verdict =
  | { ok: true; again?: true } // again: this buyer already collected it
  | { ok: false; status: number; error: string; detail?: string; retryAfterSecs?: number };

// Checks that need no chain read. Run before querying the receipt.
export function precheck(offer: Offer | undefined, claim: Claim, sku: string): Verdict {
  if (!offer) return { ok: false, status: 404, error: "unknown_offer" };
  if (offer.sku !== sku) return { ok: false, status: 400, error: "offer_is_for_another_item" };
  if (!sameHash(hashToken(claim.token), offer.tokenHash))
    return { ok: false, status: 403, error: "bad_claim_token" };
  if (offer.claimedAt !== undefined) {
    // The answer may have been lost on the way, so the buyer who paid can ask again.
    if (claim.job === offer.claimedJob && claim.agent === offer.claimedAgent)
      return { ok: true, again: true };
    return { ok: false, status: 409, error: "already_claimed" };
  }
  return { ok: true };
}

// Judges the receipt the chain returned. Serve only on PAID, to this shop,
// for exactly the offered price.
export function judgeReceipt(offer: Offer, receipt: Receipt, self: string): Verdict {
  switch (receipt.state) {
    case "PAID":
      break;
    case "":
      return { ok: false, status: 402, error: "not_paid", detail: "no payment found for this agent and op" };
    case "PENDING_APPROVAL":
      return { ok: false, status: 402, error: "pending_approval", retryAfterSecs: 30 };
    default:
      return { ok: false, status: 402, error: "payment_not_completed", detail: receipt.state };
  }
  if (receipt.payee !== self) return { ok: false, status: 402, error: "paid_to_someone_else" };
  if (receipt.amount !== BigInt(offer.price)) {
    return {
      ok: false,
      status: 402,
      error: "wrong_amount",
      detail: `paid ${receipt.amount}, price ${offer.price}`,
    };
  }
  return { ok: true };
}

// Parses `X-Tamias-Claim: job=1; agent=g1...; op=...; token=...`.
export function parseClaimHeader(h: string | undefined): Claim | undefined {
  if (!h || h.length > 512) return undefined;
  const kv = new Map<string, string>();
  for (const part of h.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) return undefined;
    kv.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  const job = kv.get("job");
  const agent = kv.get("agent");
  const op = kv.get("op");
  const token = kv.get("token");
  if (!job || !agent || !op || !token) return undefined;
  return { job, agent, op, token };
}
