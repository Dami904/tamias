// The 12 checks, in the order the realm's policy package runs them
// (gno/p/policy/policy.gno). A test reads that file and fails if this list
// drifts from it.
export const CHECKS = [
  { code: "JOB_NOT_ACTIVE", means: "The job is active, not paused or closed" },
  { code: "JOB_EXPIRED", means: "The job has not expired" },
  { code: "AGENT_NOT_IN_JOB", means: "The caller is an agent of this job" },
  { code: "AGENT_REVOKED", means: "Neither the agent nor any agent above it is revoked" },
  { code: "INVALID_AMOUNT", means: "The amount is positive" },
  { code: "PAYEE_NOT_ALLOWED", means: "The payee is on the job's list" },
  { code: "PER_TX_CAP_EXCEEDED", means: "Within the per-payment cap" },
  { code: "AGENT_LIMIT_EXCEEDED", means: "Within what is left of the agent's limit" },
  { code: "CATEGORY_BUDGET_EXCEEDED", means: "Within what is left of the category budget" },
  { code: "JOB_BUDGET_EXCEEDED", means: "Within what is left of the job budget" },
  { code: "JOB_UNDERFUNDED", means: "Covered by the deposit not yet committed" },
  { code: "RATE_LIMITED", means: "Room in the rate window" },
] as const;

export type CheckResult = "passed" | "failed" | "skipped";

export type State = "PAID" | "DENIED" | "PENDING_APPROVAL" | "REJECTED" | "EXPIRED";

/**
 * Every check's result for a stored decision. The checks stop at the first
 * failure, which is the stored reason, so for a refusal the earlier checks
 * passed and the later ones never ran. Anything stored that was not refused
 * passed all 12 (a refusal outside the list, such as TOO_MANY_PENDING, came
 * after all 12 passed).
 */
export function checkResults(state: State, reason: string): CheckResult[] {
  const failAt = state === "DENIED" ? CHECKS.findIndex((c) => c.code === reason) : -1;
  return CHECKS.map((_, i) => {
    if (failAt < 0 || i < failAt) return "passed";
    return i === failAt ? "failed" : "skipped";
  });
}

/** One sentence on what happened after the checks. */
export function afterChecks(state: State, reason: string, decidedBy: string | undefined): string {
  switch (state) {
    case "DENIED":
      return CHECKS.some((c) => c.code === reason)
        ? "Refused. Nothing moved, and the refusal is stored on-chain."
        : `Refused with ${reason} after every check passed. Nothing moved.`;
    case "PAID":
      return decidedBy
        ? "Held for approval, then approved. Expiry, revocation, payee, rules version, deposit and rate window were checked again when the coins left."
        : "Paid in the same transaction.";
    case "PENDING_APPROVAL":
      return "Held: the amount is reserved and waits for an approver.";
    case "REJECTED":
      return `Held, then rejected: ${reason}. The reservation was released.`;
    case "EXPIRED":
      return "Held, then not approved in time. The reservation was released.";
  }
}
