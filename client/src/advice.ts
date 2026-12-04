// What to do after each answer the realm can give. `retryable` says whether a
// NEW op with the same request may pass later without anyone changing the
// rules; the same op id always returns its stored result and never pays twice.
// `waitsOn` names who (or what) has to act first. A test reads the realm's Gno
// source and fails if a code is missing here or listed without existing there.

export type WaitsOn = "nobody" | "agent" | "owner" | "approver" | "time";

export interface Advice {
  retryable: boolean;
  waitsOn: WaitsOn;
  nextAction: string;
}

const a = (retryable: boolean, waitsOn: WaitsOn, nextAction: string): Advice => ({
  retryable,
  waitsOn,
  nextAction,
});

export const ADVICE: Record<string, Advice> = {
  // The 12 checks, in the order the realm runs them.
  JOB_NOT_ACTIVE: a(
    false,
    "owner",
    "Stop paying from this job. The owner can resume a paused job; a closed job never pays again.",
  ),
  JOB_EXPIRED: a(
    false,
    "owner",
    "Stop paying from this job. The owner can move its expiry (SetExpiry) or open a new job.",
  ),
  AGENT_NOT_IN_JOB: a(
    false,
    "owner",
    "Check the job number and the signing address. Only the job's owner can add an agent.",
  ),
  AGENT_REVOKED: a(false, "nobody", "Stop. Revocation is final for this agent and every helper under it."),
  INVALID_AMOUNT: a(false, "agent", "Fix the request: the amount must be a positive whole number of ugnot."),
  PAYEE_NOT_ALLOWED: a(
    false,
    "owner",
    "Do not pay this address. If it should be paid, ask the owner to add it as a payee.",
  ),
  PER_TX_CAP_EXCEEDED: a(
    false,
    "owner",
    "Do not split the payment to get under the cap. Ask the owner to raise the cap or pay it themselves.",
  ),
  AGENT_LIMIT_EXCEEDED: a(
    false,
    "owner",
    "This agent's limit is used up. Ask the owner (or the parent agent) for a higher limit.",
  ),
  CATEGORY_BUDGET_EXCEEDED: a(
    false,
    "owner",
    "This category's budget is used up. Ask the owner to raise it; don't relabel the payment.",
  ),
  JOB_BUDGET_EXCEEDED: a(
    false,
    "owner",
    "The job's budget is used up. Ask the owner to raise it or open a new job.",
  ),
  JOB_UNDERFUNDED: a(
    true,
    "owner",
    "The rules allow it but the deposit doesn't cover it. Ask the owner to fund the job, then pay with a new op.",
  ),
  RATE_LIMITED: a(
    true,
    "time",
    "Wait for the rate window to move on, then pay with a new op. 'Left' on the receipt is the room right now.",
  ),

  // Payment states.
  PAID: a(false, "nobody", "Done. Asking again with the same op returns this receipt and moves nothing."),
  DENIED: a(false, "agent", "Refused. Read the reason; don't retry with a new op until it changes."),
  PENDING_APPROVAL: a(
    true,
    "approver",
    "Don't pay again. Read the receipt for the same op until an approver decides.",
  ),
  REJECTED: a(
    false,
    "nobody",
    "An approver said no. Don't ask again for the same thing without telling the user why.",
  ),
  EXPIRED: a(
    true,
    "agent",
    "Nobody approved it in time and the hold was released. Ask again with a new op if it is still needed.",
  ),

  // The realm's own reasons.
  STALE_POLICY: a(
    true,
    "agent",
    "The owner changed the rules after this was held, which voids it. Ask again with a new op under the new rules.",
  ),
  REJECTED_BY_APPROVER: a(
    false,
    "nobody",
    "An approver said no. Don't ask again for the same thing without telling the user why.",
  ),
  APPROVAL_EXPIRED: a(
    true,
    "agent",
    "Nobody approved it in time and the hold was released. Ask again with a new op if it is still needed.",
  ),
  JOB_CLOSED: a(
    false,
    "nobody",
    "The owner closed the job while this was held. Nothing moved and the job never pays again.",
  ),
  TOO_MANY_PENDING: a(
    true,
    "approver",
    "64 payments already wait for approval. Wait until approvers clear some, then ask with a new op.",
  ),
  HISTORY_FULL: a(
    false,
    "owner",
    "The job has stored its 10,000 decisions. Ask the owner to open a new job.",
  ),
};

const UNKNOWN: Advice = a(
  false,
  "nobody",
  "This code is not known to this client. Read the job's page on-chain before doing anything else.",
);

/**
 * Advice for a stored decision: the reason when there is one, else the state.
 * Paid and held payments go by state: a held payment can carry RATE_LIMITED
 * after a late Approve, and it is still held.
 */
export function adviceFor(state: string, reason: string): Advice {
  if (state === "PAID" || state === "PENDING_APPROVAL") return ADVICE[state] ?? UNKNOWN;
  return ADVICE[reason] ?? (reason ? UNKNOWN : (ADVICE[state] ?? UNKNOWN));
}
