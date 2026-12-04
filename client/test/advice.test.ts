import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADVICE, adviceFor } from "../src/advice.js";

const gno = (p: string) => readFileSync(new URL(`../../gno/${p}`, import.meta.url), "utf8");
const between = (src: string, from: string, to: string) =>
  src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const strings = (block: string) => [...block.matchAll(/=\s*"([A-Z_]+)"/g)].map((m) => m[1] ?? "");

describe("advice", () => {
  // Every code an agent or owner can read back from the realm: the 12 policy
  // refusals, the payment states, and the realm's own reasons.
  const policy = strings(between(gno("p/policy/policy.gno"), "// Refusal codes", "// Approval modes"));
  const state = gno("r/tamias/state.gno");
  const states = strings(between(state, "// Payment states.", ")"));
  const reasons = strings(between(state, "// Reasons used outside the policy package.", ")"));

  it("finds the codes in the Gno source", () => {
    expect(policy).toHaveLength(12);
    expect(states).toContain("PENDING_APPROVAL");
    expect(reasons).toContain("HISTORY_FULL");
  });

  it.each([...policy, ...states, ...reasons])("has advice for %s", (code) => {
    const a = ADVICE[code];
    expect(a, code).toBeDefined();
    expect(typeof a?.retryable).toBe("boolean");
    expect(a?.nextAction.length).toBeGreaterThan(20);
  });

  it("lists nothing the realm can't return", () => {
    const known = new Set([...policy, ...states, ...reasons]);
    for (const code of Object.keys(ADVICE)) expect(known.has(code), code).toBe(true);
  });

  it("the agent skill lists every code", () => {
    const skill = readFileSync(new URL("../../skill/tamias/SKILL.md", import.meta.url), "utf8");
    for (const code of [...policy, ...states, ...reasons]) expect(skill, code).toContain(`\`${code}\``);
  });

  it("never tells an agent to split a capped payment", () => {
    for (const code of ["PER_TX_CAP_EXCEEDED", "AGENT_LIMIT_EXCEEDED", "JOB_BUDGET_EXCEEDED"]) {
      expect(ADVICE[code]).toMatchObject({ retryable: false, waitsOn: "owner" });
    }
  });

  it("a rate limit clears with time, a held payment with an approver", () => {
    expect(ADVICE.RATE_LIMITED).toMatchObject({ retryable: true, waitsOn: "time" });
    expect(ADVICE.PENDING_APPROVAL).toMatchObject({ retryable: true, waitsOn: "approver" });
  });

  it("reads the reason first, then the state, for a stored decision", () => {
    expect(adviceFor("DENIED", "RATE_LIMITED")).toBe(ADVICE.RATE_LIMITED);
    expect(adviceFor("REJECTED", "STALE_POLICY")).toBe(ADVICE.STALE_POLICY);
    expect(adviceFor("PAID", "")).toBe(ADVICE.PAID);
    expect(adviceFor("DENIED", "SOMETHING_NEW").retryable).toBe(false);
    // A late Approve can leave a payment held with RATE_LIMITED: it is still held, don't pay again.
    expect(adviceFor("PENDING_APPROVAL", "RATE_LIMITED")).toBe(ADVICE.PENDING_APPROVAL);
  });
});
