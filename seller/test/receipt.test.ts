import { describe, expect, it } from "vitest";
import { fetchReceipt, parseReceipt, qevalExpr } from "../src/receipt.js";

const REALM = "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5";
const AGENT = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const SHOP = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const q = { realm: REALM, job: "1", agent: AGENT, op: "shop-joke-abc" };

// Exactly what Onyx returned for job 1 in the smoke test.
const LIVE = `("PAID" string)\n("${SHOP}" .uverse.address)\n(200000 int64)`;

const rpcReply = (data: string, error: unknown = null) =>
  new Response(
    JSON.stringify({
      result: { response: { ResponseBase: { Error: error, Data: Buffer.from(data).toString("base64") } } },
    }),
    { status: 200 },
  );

describe("parseReceipt", () => {
  it("parses a live PAID receipt", () => {
    expect(parseReceipt(LIVE)).toEqual({ state: "PAID", payee: SHOP, amount: 200000n });
  });
  it("parses an unknown payment as empty state", () => {
    const r = parseReceipt(`("" string)\n( .uverse.address)\n(0 int64)`);
    expect(r.state).toBe("");
    expect(r.amount).toBe(0n);
  });
  it("rejects anything else rather than guessing", () => {
    expect(() => parseReceipt("PAID")).toThrow();
    expect(() => parseReceipt(`("PAID" string)\n("${SHOP}" .uverse.address)`)).toThrow();
    expect(() => parseReceipt(`("paid" string)\n("${SHOP}" .uverse.address)\n(1 int64)`)).toThrow();
  });
});

describe("qevalExpr", () => {
  it("builds the call", () => {
    expect(qevalExpr(q)).toBe(`${REALM}.Receipt(1, "${AGENT}", "shop-joke-abc")`);
  });
  it.each([
    ["op with a quote", { ...q, op: 'x", "y' }],
    ["op with a paren", { ...q, op: "x)" }],
    ["job expression", { ...q, job: "1+1" }],
    ["job zero", { ...q, job: "0" }],
    ["agent not bech32", { ...q, agent: "g1bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" }],
    ["realm with code", { ...q, realm: `${REALM}.Close(1)//` }],
  ])("refuses %s", (_name, bad) => {
    expect(() => qevalExpr(bad)).toThrow();
  });
});

describe("fetchReceipt failure modes", () => {
  it("ok", async () => {
    const r = await fetchReceipt("http://rpc", q, { fetchImpl: async () => rpcReply(LIVE) });
    expect(r).toEqual({ kind: "ok", receipt: { state: "PAID", payee: SHOP, amount: 200000n } });
  });
  it("network error is unavailable, not unpaid", async () => {
    const r = await fetchReceipt("http://rpc", q, {
      fetchImpl: async () => {
        throw new TypeError("fetch failed");
      },
    });
    expect(r.kind).toBe("unavailable");
  });
  it("timeout is unavailable", async () => {
    const r = await fetchReceipt("http://rpc", q, {
      timeoutMs: 20,
      fetchImpl: (_u, init) =>
        new Promise((_res, rej) => init.signal?.addEventListener("abort", () => rej(init.signal?.reason))),
    });
    expect(r.kind).toBe("unavailable");
  });
  it("5xx is unavailable", async () => {
    const r = await fetchReceipt("http://rpc", q, {
      fetchImpl: async () => new Response("", { status: 502 }),
    });
    expect(r.kind).toBe("unavailable");
  });
  it("chain error is an error", async () => {
    const r = await fetchReceipt("http://rpc", q, { fetchImpl: async () => rpcReply("", { msg: "boom" }) });
    expect(r.kind).toBe("error");
  });
  it("garbage data is an error, never paid", async () => {
    const r = await fetchReceipt("http://rpc", q, { fetchImpl: async () => rpcReply("PAID") });
    expect(r.kind).toBe("error");
  });
});
