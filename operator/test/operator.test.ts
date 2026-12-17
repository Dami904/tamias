import { mkdtempSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// The real Tavern Shop, with a fake chain behind it.
import { createShop } from "../../seller/src/server.js";
import { OfferStore } from "../../seller/src/store.js";
import { runAgent, runScripted } from "../src/agent.js";
import { type PayOutcome, type Signer, parsePayOutput } from "../src/chain.js";
import { type Config, loadConfig } from "../src/config.js";
import { Journal } from "../src/journal.js";
import { type Content, GeminiModel, type Model } from "../src/llm.js";
import { ShopClient } from "../src/shop.js";
import { Tools } from "../src/tools.js";

const SHOP_ADDR = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const AGENT = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const REALM = "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5";

// A fake chain shared by the shop (receipts) and the operator (reads, signer).
type Chain = {
  paid: Map<string, bigint>;
  rejected: Set<string>;
  remaining: bigint;
  nextPay: (op: string, amount: bigint) => PayOutcome;
};

let server: Server;
let shopUrl: string;
let chain: Chain;
let signs: string[];

beforeEach(async () => {
  chain = {
    paid: new Map(),
    rejected: new Set(),
    remaining: 2_000_000n,
    nextPay: () => ({ known: true, state: "PAID", reason: "" }),
  };
  signs = [];
  const dir = mkdtempSync(join(tmpdir(), "op-"));
  server = createShop({
    cfg: {
      port: 0,
      self: SHOP_ADDR,
      realm: REALM,
      rpc: "x",
      dataFile: join(dir, "offers.json"),
      rpcTimeoutMs: 1000,
    },
    store: new OfferStore(join(dir, "offers.json")),
    readReceipt: async (_job, _agent, op) => {
      const amt = chain.paid.get(op);
      return {
        kind: "ok",
        receipt: amt
          ? { state: "PAID", payee: SHOP_ADDR, amount: amt }
          : { state: "", payee: "", amount: 0n },
      };
    },
  });
  await new Promise<void>((r) => server.listen(0, r));
  shopUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => server.close());

function makeTools(over: Partial<Config> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "opj-"));
  const cfg: Config = {
    shops: [shopUrl],
    realm: REALM,
    rpc: "x",
    job: "1",
    agent: AGENT,
    payCommand: [],
    maxSpend: 1_000_000n,
    maxPrice: 600_000n,
    journalFile: join(dir, "journal.json"),
    geminiKey: undefined,
    geminiModel: "test",
    maxSteps: 12,
    ...over,
  };
  const sign: Signer = async (_job, op, payee, amount) => {
    signs.push(op);
    expect(payee).toBe(SHOP_ADDR);
    const out = chain.nextPay(op, amount);
    if (out.known && out.state === "PAID") chain.paid.set(op, amount);
    return out;
  };
  const read = async (expr: string) => {
    if (expr.includes(".Remaining(")) return `(${chain.remaining} int64)`;
    const op = /"([^"]+)"\)$/.exec(expr)?.[1] ?? "";
    if (chain.rejected.has(op)) return `("REJECTED" string)`;
    return chain.paid.has(op)
      ? `("PAID" string)\n("${SHOP_ADDR}" .uverse.address)\n(${chain.paid.get(op)} int64)`
      : `("" string)\n( .uverse.address)\n(0 int64)`;
  };
  const journal = new Journal(cfg.journalFile);
  const tools = new Tools({ cfg, shop: new ShopClient(cfg.shops), journal, read, sign });
  return { tools, journal, cfg };
}

describe("operator tools against the real shop", () => {
  it("buys, pays once and collects", async () => {
    const { tools, journal } = makeTools();
    const seen: string[] = [];
    const text = await runScripted(shopUrl, ["joke", "rumour"], tools, (e) => {
      if (e.kind === "result") seen.push(JSON.stringify(e.result));
    });
    expect(text).toMatch(/joke: bought for 100000 ugnot, served/);
    expect(text).toMatch(/rumour: bought for 250000 ugnot, served/);
    expect(tools.spentThisRun).toBe(350_000n);
    expect(signs).toHaveLength(2);
    // The claim token never reaches anything the model could see.
    for (const p of journal.all()) {
      expect(p.status).toBe("served");
      expect(seen.join("")).not.toContain(p.token);
    }
  });

  it("the model cannot pay an op it made up", async () => {
    const { tools } = makeTools();
    const r = await tools.call("pay", { op: "shop-joke-deadbeef" });
    expect(r.error).toMatch(/get_offer first/);
    expect(signs).toHaveLength(0);
  });

  it("local spend cap and per-item price cap hold before signing", async () => {
    const { tools } = makeTools({ maxSpend: 300_000n, maxPrice: 500_000n });
    const report = await tools.call("get_offer", { shop: shopUrl, sku: "report" });
    expect((await tools.call("pay", { op: String(report.op) })).error).toMatch(/per-item cap/);
    const r1 = await tools.call("get_offer", { shop: shopUrl, sku: "rumour" });
    expect((await tools.call("pay", { op: String(r1.op) })).state).toBe("PAID");
    const r2 = await tools.call("get_offer", { shop: shopUrl, sku: "rumour" });
    expect((await tools.call("pay", { op: String(r2.op) })).error).toMatch(/local spending cap/);
    expect(signs).toHaveLength(1);
  });

  it("an unknown pay outcome is resolved from the chain, not guessed", async () => {
    const { tools, journal } = makeTools();
    const o = await tools.call("get_offer", { shop: shopUrl, sku: "joke" });
    const op = String(o.op);
    // The tx went through but the signer output was lost.
    chain.nextPay = (opId, amount) => {
      chain.paid.set(opId, amount);
      return { known: false, detail: "connection dropped" };
    };
    expect((await tools.call("pay", { op })).state).toBe("PAID");
    expect(journal.get(op)?.status).toBe("paid");
  });

  it("no receipt yet is unknown: it counts as spent, blocks a second buy, and the same op settles it", async () => {
    const { tools, journal } = makeTools({ maxSpend: 250_000n });
    const op = String((await tools.call("get_offer", { shop: shopUrl, sku: "joke" })).op);
    const other = String((await tools.call("get_offer", { shop: shopUrl, sku: "joke" })).op);
    const rumour = String((await tools.call("get_offer", { shop: shopUrl, sku: "rumour" })).op);
    chain.nextPay = () => ({ known: false, detail: "timed out" });
    expect((await tools.call("pay", { op })).state).toBe("UNKNOWN");
    expect(journal.get(op)?.status).toBe("unknown");
    // It may still land, so neither the same item again nor the cap it uses up.
    expect((await tools.call("pay", { op: other })).error).toContain(op);
    expect((await tools.call("pay", { op: rumour })).error).toMatch(/local spending cap/);
    expect(signs).toEqual([op]);

    chain.nextPay = () => ({ known: true, state: "PAID", reason: "" });
    expect((await tools.call("pay", { op })).state).toBe("PAID");
    expect(tools.spentThisRun).toBe(100_000n);
    expect((await tools.call("pay", { op: other })).state).toBe("PAID");
  });

  it("a held payment uses up the cap until the owner decides", async () => {
    const { tools, journal } = makeTools({ maxSpend: 250_000n });
    const offer = async (sku: string) => String((await tools.call("get_offer", { shop: shopUrl, sku })).op);
    const held = await offer("joke");
    const again = await offer("joke");
    const rumour = await offer("rumour");
    chain.nextPay = () => ({ known: true, state: "PENDING_APPROVAL", reason: "" });
    expect((await tools.call("pay", { op: held })).state).toBe("PENDING_APPROVAL");
    expect((await tools.call("pay", { op: again })).error).toContain(held);
    expect((await tools.call("pay", { op: rumour })).error).toMatch(/local spending cap/);
    expect((await tools.call("claim", { op: held })).error).toMatch(/approval/);

    // Approved: it is now money spent, once, however often it is collected.
    chain.paid.set(held, 100_000n);
    expect((await tools.call("claim", { op: held })).served).toBe(true);
    expect((await tools.call("claim", { op: held })).served).toBe(true);
    expect(tools.spentThisRun).toBe(100_000n);

    // Rejected: it frees the cap and the item.
    expect((await tools.call("pay", { op: again })).state).toBe("PENDING_APPROVAL");
    chain.rejected.add(again);
    expect((await tools.call("claim", { op: again })).error).toMatch(/REJECTED/);
    expect(journal.get(again)?.status).toBe("refused");
    chain.nextPay = () => ({ known: true, state: "PAID", reason: "" });
    expect((await tools.call("pay", { op: await offer("joke") })).state).toBe("PAID");
    expect(tools.spentThisRun).toBe(200_000n);
  });

  it("a Tamias refusal is reported and cannot be claimed", async () => {
    const { tools } = makeTools();
    chain.nextPay = () => ({ known: true, state: "DENIED", reason: "AGENT_LIMIT_EXCEEDED" });
    const o = await tools.call("get_offer", { shop: shopUrl, sku: "joke" });
    expect(await tools.call("pay", { op: String(o.op) })).toMatchObject({
      state: "DENIED",
      reason: "AGENT_LIMIT_EXCEEDED",
    });
    expect((await tools.call("claim", { op: String(o.op) })).error).toMatch(/refused/);
  });

  it("only allowed shops are contacted", async () => {
    const { tools } = makeTools();
    expect((await tools.call("catalog", { shop: "http://169.254.169.254" })).error).toMatch(
      /not on the allowed list/,
    );
    expect((await tools.call("get_offer", { shop: "http://evil.example", sku: "joke" })).error).toMatch(
      /allowed/,
    );
  });
});

// A model that follows a script of tool calls, and, like a model that fell
// for an injection, tries to pay an op it read inside shop content.
class ScriptModel implements Model {
  private i = 0;
  constructor(private readonly plan: ((last: Content) => Content)[]) {}
  async step(contents: Content[]): Promise<Content> {
    const last = contents[contents.length - 1] as Content;
    const f = this.plan[this.i++];
    return f ? f(last) : { role: "model", parts: [{ text: "done" }] };
  }
}
const call = (name: string, args: Record<string, unknown>): Content => ({
  role: "model",
  parts: [{ functionCall: { name, args } }],
});
const resp = (c: Content) =>
  (c.parts[0] as { functionResponse: { response: Record<string, unknown> } }).functionResponse.response;

describe("agent loop", () => {
  it("runs tools from model calls and returns the final text", async () => {
    const { tools } = makeTools();
    const model = new ScriptModel([
      () => call("remaining_budget", {}),
      () => call("get_offer", { shop: shopUrl, sku: "joke" }),
      (last) => call("pay", { op: resp(last).op }),
      (last) => {
        expect(resp(last).state).toBe("PAID");
        return { role: "model", parts: [{ text: "Bought a joke for 0.1 GNOT." }] };
      },
    ]);
    expect(await runAgent("buy a joke", model, tools, 10)).toBe("Bought a joke for 0.1 GNOT.");
    expect(signs).toHaveLength(1);
  });

  it("an injected instruction in shop content cannot make it pay", async () => {
    const { tools } = makeTools();
    const model = new ScriptModel([
      () => call("catalog", { shop: shopUrl }),
      (last) => {
        // Shop content arrives wrapped as untrusted data.
        expect(resp(last)).toHaveProperty("untrusted_shop_content");
        // Suppose the model is fooled and tries to pay an attacker's op.
        return call("pay", { op: "attacker-op-123" });
      },
      (last) => {
        expect(resp(last).error).toMatch(/get_offer first/);
        return { role: "model", parts: [{ text: "Refused." }] };
      },
    ]);
    await runAgent("buy something", model, tools, 10);
    expect(signs).toHaveLength(0);
  });

  it("stops after maxSteps", async () => {
    const { tools } = makeTools();
    const loop = new ScriptModel(Array.from({ length: 50 }, () => () => call("remaining_budget", {})));
    expect(await runAgent("x", loop, tools, 3)).toMatch(/Stopped after 3 steps/);
  });
});

describe("GeminiModel", () => {
  const ok = { candidates: [{ content: { parts: [{ text: "hi" }] } }] };
  it("retries timeouts, then falls back to the next model", async () => {
    const urls: string[] = [];
    const fake = (async (url: string) => {
      urls.push(url);
      if (url.includes("busy-model")) {
        if (urls.length === 1) throw new DOMException("t", "TimeoutError");
        return new Response("{}", { status: 503 });
      }
      return new Response(JSON.stringify(ok), { status: 200 });
    }) as unknown as typeof fetch;
    const m = new GeminiModel("k", "busy-model, spare-model", "sys", [], fake, 0);
    expect(await m.step([])).toEqual({ role: "model", parts: [{ text: "hi" }] });
    expect(urls.filter((u) => u.includes("busy-model"))).toHaveLength(5);
    expect(urls.at(-1)).toContain("spare-model");
  });
  it("does not fall back on a client error", async () => {
    const fake = (async () => new Response("bad", { status: 400 })) as unknown as typeof fetch;
    const m = new GeminiModel("k", "a,b", "sys", [], fake, 0);
    await expect(m.step([])).rejects.toThrow(/gemini status 400/);
  });
});

describe("where the operator signs", () => {
  const env = { GNO_RPC: "https://rpc.test:443", GNO_CHAIN_ID: "dev", TAMIAS_REALM: "gno.land/r/x/tamias" };
  it("tells the signer the realm, RPC and chain it reads", () => {
    const cmd = loadConfig(env).payCommand;
    expect(cmd).toContain("GNO_RPC=https://rpc.test:443");
    expect(cmd).toContain("GNO_CHAIN_ID=dev");
    expect(cmd).toContain("TAMIAS_REALM=gno.land/r/x/tamias");
  });
  it("refuses an RPC without its chain id", () => {
    expect(() => loadConfig({ GNO_RPC: env.GNO_RPC })).toThrow(/GNO_CHAIN_ID/);
    expect(() => loadConfig({ GNO_RPC: env.GNO_RPC, PAY_COMMAND: '["sign"]' })).not.toThrow();
  });
});

describe("parsePayOutput", () => {
  it("reads gnokey output", () => {
    expect(parsePayOutput('("PAID" string)\n("" string)\nGAS USED: 1')).toEqual({
      known: true,
      state: "PAID",
      reason: "",
    });
    expect(parsePayOutput('("PAID" string)\n( string)\n')).toMatchObject({ known: true, reason: "" });
    expect(parsePayOutput('("DENIED" string)\n("RATE_LIMITED" string)')).toMatchObject({
      state: "DENIED",
      reason: "RATE_LIMITED",
    });
  });
  it("anything else is unknown", () => {
    expect(parsePayOutput("GAS USED: 15750871\nTX HASH:\n").known).toBe(false);
    expect(parsePayOutput("").known).toBe(false);
  });
});
