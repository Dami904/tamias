import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type Facts,
  LabInputError,
  decide,
  explainExpr,
  factsExpr,
  parseExplain,
  parseFacts,
  parseValues,
  validate,
} from "../src/lab.js";

const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}.txt`, import.meta.url), "utf8");
const AGENT = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const SHOP = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const ok = { job: "2", agent: AGENT, payee: SHOP, amount: "600000", op: "" };

describe("lab input", () => {
  it("accepts what the realm accepts", () => {
    expect(validate({ ...ok, op: "shop-report-610cbc0a94c0ee66" })).toEqual({
      job: 2,
      agent: AGENT,
      payee: SHOP,
      amount: 600000n,
      op: "shop-report-610cbc0a94c0ee66",
    });
    expect(validate({ ...ok, amount: "-5" }).amount).toBe(-5n);
    expect(validate({ ...ok, amount: "9223372036854775807" }).amount).toBe(9223372036854775807n);
  });

  // Each of these would change the meaning of the qeval expression if it got through.
  it.each([
    ["job", "2) }(); panic(1); func() { (2"],
    ["job", "0"],
    ["job", "1e3"],
    ["agent", `${AGENT}"), address("x`],
    ["agent", 'g1"+string(getJob(1).Owner)+"'],
    ["agent", AGENT.toUpperCase()],
    ["payee", `${SHOP}\n`.repeat(2)],
    ["amount", "1; panic(1)"],
    ["amount", "0x10"],
    ["amount", "1e6"],
    ["amount", "9223372036854775808"],
    ["amount", "-9223372036854775809"],
    ["op", 'x"); return }(); func() { ("'],
    ["op", "a b"],
    ["op", "x".repeat(65)],
    ["op", "\\u0022"],
  ] as const)("refuses %s = %j", (field, bad) => {
    const raw = { ...ok, [field]: bad };
    expect(() => validate(raw)).toThrow(LabInputError);
    try {
      validate(raw);
    } catch (e) {
      expect((e as LabInputError).field).toBe(field);
    }
  });

  it("puts only checked values into the realm expression", () => {
    const e = factsExpr(validate({ ...ok, op: "op-1" }));
    // Every string literal is one of the inputs, and nothing else is quoted.
    const literals = [...e.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
    expect(new Set(literals)).toEqual(new Set([AGENT, SHOP, "op-1"]));
    expect(e).toContain("getJob(2)");
    expect(e).toContain(`j.receipt(address("${AGENT}"), "op-1")`);
    expect(factsExpr(validate(ok))).not.toContain("receipt(");
  });
});

describe("qeval values", () => {
  it("parses strings, empty strings, ints, bools, addresses, nil and slices", () => {
    expect(
      parseValues(
        [
          '("DENIED" string)',
          "( string)",
          "(-5 int64)",
          "(9 uint64)",
          "(true bool)",
          '("g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq" .uverse.address)',
          "(nil []int64)",
          '(slice[("a" string),( string)] []string)',
          "(slice[(1 int64),(2 int64)] []int64)",
        ].join("\n"),
      ),
    ).toEqual(["DENIED", "", -5n, 9n, true, SHOP, [], ["a", ""], [1n, 2n]]);
  });

  it("refuses anything else", () => {
    expect(() => parseValues("(1 int64) trailing")).toThrow();
    expect(() => parseValues("(slice[(1 int64) []int64)")).toThrow();
    expect(() => parseValues("nope")).toThrow();
  });

  it("reads the recorded facts of job 2 on Onyx", () => {
    const f = parseFacts(fx("lab-facts"));
    expect(f).toMatchObject({
      found: true,
      agentKnown: true,
      agentMax: 3500000n,
      agentUsed: 3000000n,
      perTxCap: 1500000n,
    });
    expect(f).toMatchObject({ mode: "above", threshold: 1000000n, capPending: 64n, capDecisions: 10000n });
    expect(f).toMatchObject({
      opFound: true,
      opState: "DENIED",
      opReason: "AGENT_LIMIT_EXCEEDED",
      agentIsApprover: false,
    });
    expect(f.recentAmount).toHaveLength(6);
    expect(parseFacts(fx("lab-facts-nojob")).found).toBe(false);
  });

  it("refuses facts of the wrong shape", () => {
    expect(() => parseFacts("(true bool)")).toThrow(/expected 31 facts/);
    const lines = fx("lab-facts").trim().split("\n");
    lines[2] = '("1803859200" string)';
    expect(() => parseFacts(lines.join("\n"))).toThrow(/expiresAt/);
  });

  it("reads the recorded Explain: only the agent limit failed", () => {
    const x = parseExplain(fx("lab-explain"));
    expect(x.checks).toHaveLength(12);
    expect(x.checks.filter((c) => c.reason !== "").map((c) => [c.code, c.max, c.left])).toEqual([
      ["AGENT_LIMIT_EXCEEDED", 3500000n, 500000n],
    ]);
    expect(x.hold).toBe(false);
  });
});

describe("lab policy expression", () => {
  const facts = () => parseFacts(fx("lab-facts"));

  it("builds the Request from the facts, numbers only", () => {
    const e = explainExpr(facts(), 600000n, 1796394800n);
    expect(e).toContain("Amount: 600000");
    expect(e).toContain("Agent: Limit{Max: 3500000, Used: 3000000}");
    expect(e).toContain("Prune([]Spend{{At: 1796387634, Amount: 400000}");
    expect([...e.matchAll(/"([^"]*)"/g)].map((m) => m[1])).toEqual(["above"]);
  });

  it("refuses chain values that don't fit", () => {
    const f: Facts = { ...facts(), mode: 'never", 0, 0); panic("x' };
    expect(() => explainExpr(f, 1n, 1n)).toThrow(/mode/);
    expect(() => explainExpr(facts(), 2n ** 63n, 1n)).toThrow(/int64/);
  });
});

describe("lab verdict, in Pay's order", () => {
  const facts = () => parseFacts(fx("lab-facts"));
  const pass = (hold = false) => ({
    checks: parseExplain(fx("lab-explain")).checks.map((c) => ({ ...c, reason: "" })),
    hold,
  });
  const input = validate(ok);

  it("a used op replays before any check", () => {
    const v = decide(facts(), null, validate({ ...ok, op: "shop-report-610cbc0a94c0ee66" }));
    expect(v).toMatchObject({ outcome: "REPLAY", reason: "AGENT_LIMIT_EXCEEDED" });
  });

  it("the first failing check is the reason, stored for a known agent", () => {
    const v = decide({ ...facts(), opFound: false }, parseExplain(fx("lab-explain")), input);
    expect(v).toMatchObject({ outcome: "DENIED", reason: "AGENT_LIMIT_EXCEEDED", stored: true });
  });

  it("a stranger's or a revoked agent's refusal is an event only", () => {
    const x = parseExplain(fx("lab-explain"));
    expect(decide({ ...facts(), agentKnown: false }, x, input).stored).toBe(false);
    expect(decide({ ...facts(), agentRevoked: true }, x, input).stored).toBe(false);
    expect(decide({ ...facts(), refusalRoom: false }, x, input).stored).toBe(false);
  });

  it("passing every check pays, or holds under the approval rule", () => {
    expect(decide(facts(), pass(), input).outcome).toBe("PAID");
    expect(decide(facts(), pass(true), input).outcome).toBe("PENDING_APPROVAL");
  });

  it("a full queue or history refuses after the checks pass", () => {
    expect(decide({ ...facts(), pending: 64n }, pass(true), input).reason).toBe("TOO_MANY_PENDING");
    expect(decide({ ...facts(), pending: 64n }, pass(false), input).outcome).toBe("PAID");
    expect(decide({ ...facts(), seq: 10000n }, pass(), input)).toMatchObject({
      reason: "HISTORY_FULL",
      stored: false,
    });
  });

  it("no job, no record", () => {
    expect(decide(parseFacts(fx("lab-facts-nojob")), null, input).outcome).toBe("NO_JOB");
  });
});
