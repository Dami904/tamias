// Runs the lab against the live Onyx chain. Skipped unless LIVE_ONYX=1, so it never runs in CI.
import { describe, expect, it } from "vitest";
import { runLab, validate } from "../src/lab.js";

const live = process.env.LIVE_ONYX === "1";
const AGENT = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const SHOP = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const OWNER = "g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j";
const run =
  (job: string, agent: string, payee: string, amount: string, op = "") =>
  () =>
    runLab(validate({ job, agent, payee, amount, op }));

describe.runIf(live)("lab on Onyx", () => {
  it("prints the verdicts", async () => {
    const cases = [
      ["stranger", run("2", OWNER, SHOP, "100000")],
      ["unlisted payee", run("2", AGENT, OWNER, "100000")],
      ["over the cap", run("2", AGENT, SHOP, "2000000")],
      ["over the agent limit", run("2", AGENT, SHOP, "600000")],
      ["zero", run("2", AGENT, SHOP, "0")],
      ["int64 max", run("2", AGENT, SHOP, "9223372036854775807")],
      ["replay", run("2", AGENT, SHOP, "1", "shop-report-610cbc0a94c0ee66")],
      ["fits", run("2", AGENT, SHOP, "100000")],
      ["no job", run("999", AGENT, SHOP, "1")],
    ] as const;
    for (const [name, p] of cases) {
      const r = await p();
      console.log(
        name,
        r.verdict.outcome,
        r.verdict.reason,
        r.verdict.stored,
        "approver:",
        r.verdict.agentCanApprove,
        "|",
        r.verdict.why,
      );
      expect(r.verdict.outcome).toBeDefined();
    }
  }, 60_000);
});

// LIVE_ONYX=1 WRITE_FIXTURES=1 refreshes the recorded answers lab.test.ts parses.
describe.runIf(live && process.env.WRITE_FIXTURES === "1")("lab fixtures", () => {
  it("records the raw answers", async () => {
    const { writeFileSync } = await import("node:fs");
    const { Rpc } = await import("../src/rpc.js");
    const { ONYX } = await import("../src/onyx.js");
    const { rpc: RPC_URL, realm: REALM, policy: POLICY } = ONYX;
    const { factsExpr, parseFacts, explainExpr } = await import("../src/lab.js");
    const rpc = new Rpc({ url: RPC_URL });
    const input = validate({
      job: "2",
      agent: AGENT,
      payee: SHOP,
      amount: "600000",
      op: "shop-report-610cbc0a94c0ee66",
    });
    const facts = await rpc.query("vm/qeval", `${REALM}.${factsExpr(input)}`);
    const none = await rpc.query("vm/qeval", `${REALM}.${factsExpr({ ...input, job: 999 })}`);
    const explain = await rpc.query(
      "vm/qeval",
      `${POLICY}.${explainExpr(parseFacts(facts), 600000n, 1796394800n)}`,
    );
    const out = (n: string, s: string) => writeFileSync(new URL(`./fixtures/${n}.txt`, import.meta.url), s);
    out("lab-facts", facts);
    out("lab-facts-nojob", none);
    out("lab-explain", explain);
  }, 30_000);
});
