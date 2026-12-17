import { mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Config } from "../src/config.js";
import type { ReceiptResult } from "../src/receipt.js";
import { createShop } from "../src/server.js";
import { OfferStore } from "../src/store.js";

const SHOP = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const AGENT = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";

type Chain = { result: ReceiptResult; calls: number; delayMs?: number };

async function start(chain: Chain) {
  const dir = mkdtempSync(join(tmpdir(), "shop-"));
  const cfg: Config = {
    port: 0,
    self: SHOP,
    realm: "gno.land/r/x/tamias",
    rpc: "http://unused",
    dataFile: join(dir, "offers.json"),
    rpcTimeoutMs: 1000,
  };
  const store = new OfferStore(cfg.dataFile);
  const server = createShop({
    cfg,
    store,
    readReceipt: async () => {
      chain.calls++;
      if (chain.delayMs) await new Promise((r) => setTimeout(r, chain.delayMs));
      return chain.result;
    },
  });
  await new Promise<void>((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base, cfg };
}

let close: (() => void) | undefined;
afterEach(() => close?.());

const paid = (amount: bigint): ReceiptResult => ({
  kind: "ok",
  receipt: { state: "PAID", payee: SHOP, amount },
});

describe("Tavern Shop flow", () => {
  it("402 offer, then serves after PAID, and again if the answer was lost", async () => {
    const chain: Chain = { result: { kind: "ok", receipt: { state: "", payee: "", amount: 0n } }, calls: 0 };
    const { server, base } = await start(chain);
    close = () => server.close();

    const offerRes = await fetch(`${base}/item/joke`);
    expect(offerRes.status).toBe(402);
    const offer = (await offerRes.json()) as {
      op: string;
      claim_token: string;
      price_ugnot: string;
      payee: string;
    };
    expect(offer.payee).toBe(SHOP);
    expect(offer.price_ugnot).toBe("100000");
    const claim = `job=1; agent=${AGENT}; op=${offer.op}; token=${offer.claim_token}`;

    // Not paid yet.
    let r = await fetch(`${base}/item/joke`, { headers: { "x-tamias-claim": claim } });
    expect(r.status).toBe(402);
    expect(((await r.json()) as { error: string }).error).toBe("not_paid");

    // Chain unreachable: 503, and the offer is still claimable afterwards.
    chain.result = { kind: "unavailable", reason: "timeout" };
    r = await fetch(`${base}/item/joke`, { headers: { "x-tamias-claim": claim } });
    expect(r.status).toBe(503);
    expect(r.headers.get("retry-after")).toBe("10");

    // Paid.
    chain.result = paid(100000n);
    r = await fetch(`${base}/item/joke`, { headers: { "x-tamias-claim": claim } });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { content: string }).content).toMatch(/gnome/);

    // Same claim again (the first answer may never have arrived): the same item,
    // without asking the chain. From another job it is refused.
    const before = chain.calls;
    r = await fetch(`${base}/item/joke`, { headers: { "x-tamias-claim": claim } });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { content: string }).content).toMatch(/gnome/);
    r = await fetch(`${base}/item/joke`, {
      headers: { "x-tamias-claim": claim.replace("job=1", "job=2") },
    });
    expect(r.status).toBe(409);
    expect(chain.calls).toBe(before);
  });

  it("someone who only saw the op on-chain cannot claim it", async () => {
    const chain: Chain = { result: paid(100000n), calls: 0 };
    const { server, base } = await start(chain);
    close = () => server.close();
    const offer = (await (await fetch(`${base}/item/joke`)).json()) as { op: string };
    const r = await fetch(`${base}/item/joke`, {
      headers: { "x-tamias-claim": `job=1; agent=${AGENT}; op=${offer.op}; token=guessed` },
    });
    expect(r.status).toBe(403);
    expect(chain.calls).toBe(0);
  });

  it("two simultaneous claims serve at most once", async () => {
    const chain: Chain = { result: paid(100000n), calls: 0, delayMs: 100 };
    const { server, base } = await start(chain);
    close = () => server.close();
    const offer = (await (await fetch(`${base}/item/joke`)).json()) as { op: string; claim_token: string };
    const claim = `job=1; agent=${AGENT}; op=${offer.op}; token=${offer.claim_token}`;
    const results = await Promise.all(
      [1, 2, 3].map(() => fetch(`${base}/item/joke`, { headers: { "x-tamias-claim": claim } })),
    );
    expect(results.filter((x) => x.status === 200)).toHaveLength(1);
  });

  it("an offer survives a restart", async () => {
    const chain: Chain = { result: paid(250000n), calls: 0 };
    const first = await start(chain);
    const offer = (await (await fetch(`${first.base}/item/rumour`)).json()) as {
      op: string;
      claim_token: string;
    };
    first.server.close();

    const store = new OfferStore(first.cfg.dataFile);
    const server = createShop({ cfg: first.cfg, store, readReceipt: async () => chain.result });
    await new Promise<void>((r) => server.listen(0, r));
    close = () => server.close();
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const r = await fetch(`${base}/item/rumour`, {
      headers: { "x-tamias-claim": `job=1; agent=${AGENT}; op=${offer.op}; token=${offer.claim_token}` },
    });
    expect(r.status).toBe(200);
  });

  it("unknown item and bad header", async () => {
    const { server, base } = await start({ result: paid(1n), calls: 0 });
    close = () => server.close();
    expect((await fetch(`${base}/item/nope`)).status).toBe(404);
    expect((await fetch(`${base}/item/joke`, { headers: { "x-tamias-claim": "garbage" } })).status).toBe(400);
  });
});

describe("calls from a browser", () => {
  it("answers the preflight and lets a page read offers and retry-after", async () => {
    const chain: Chain = { result: { kind: "unavailable", reason: "timeout" }, calls: 0 };
    const { server, base } = await start(chain);
    close = () => server.close();

    const pre = await fetch(`${base}/item/joke`, { method: "OPTIONS" });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe("*");
    expect(pre.headers.get("access-control-allow-methods")).toBe("GET");
    expect(pre.headers.get("access-control-allow-headers")).toBe("x-tamias-claim");

    const offer = await fetch(`${base}/item/joke`);
    expect(offer.headers.get("access-control-allow-origin")).toBe("*");
    expect(offer.headers.get("access-control-expose-headers")).toBe("retry-after");
    // A preflight is not a purchase: it issues nothing and reads nothing.
    expect(chain.calls).toBe(0);
  });

  it("still refuses writes", async () => {
    const chain: Chain = { result: { kind: "unavailable", reason: "timeout" }, calls: 0 };
    const { server, base } = await start(chain);
    close = () => server.close();
    expect((await fetch(`${base}/item/joke`, { method: "POST" })).status).toBe(405);
  });
});
