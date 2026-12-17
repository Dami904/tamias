import { describe, expect, it } from "vitest";
import {
  type Pending,
  RELEASE_AFTER_MS,
  ShopError,
  awaitReceipt,
  claimItem,
  gnokeyPay,
  pendingStore,
  readCatalog,
  releaseOffer,
  requestOffer,
  withBuyer,
} from "../src/chain/shop";

const REALM = "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5";
const SHOP = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const AGENT = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const BASE = "https://shop.test";
const ITEM = { sku: "joke", name: "A tavern joke", price: 100000n };

const offerBody = (over: Record<string, unknown> = {}) => ({
  error: "payment_required",
  op: "shop-joke-0011223344556677",
  claim_token: "a".repeat(48),
  price_ugnot: "100000",
  payee: SHOP,
  realm: REALM,
  ...over,
});

const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });

describe("shop catalog", () => {
  it("reads items and refuses a malformed list", async () => {
    const ok = await readCatalog(BASE, reply(200, [{ sku: "joke", name: "A joke", price_ugnot: "100000" }]));
    expect(ok).toEqual([{ sku: "joke", name: "A joke", price: 100000n }]);
    await expect(
      readCatalog(BASE, reply(200, [{ sku: "../x", name: "n", price_ugnot: "1" }])),
    ).rejects.toThrow(ShopError);
    await expect(readCatalog(BASE, reply(500, {}))).rejects.toThrow(ShopError);
  });
});

describe("shop offers", () => {
  it("takes a 402 offer that matches this realm and the listed price", async () => {
    const o = await requestOffer(BASE, ITEM, REALM, reply(402, offerBody()));
    expect(o).toEqual({
      sku: "joke",
      op: "shop-joke-0011223344556677",
      token: "a".repeat(48),
      price: 100000n,
      payee: SHOP,
    });
  });

  // The offer decides what the wallet is asked to sign, so a shop that
  // answers for another realm, another price or with junk is refused here.
  it.each([
    ["another realm", { realm: "gno.land/r/evil/tamias" }],
    ["a higher price than listed", { price_ugnot: "900000" }],
    ["a bad payee", { payee: "g1nope" }],
    ["an op the realm would refuse", { op: 'x") + y' }],
    ["a token that could break the header", { claim_token: "a; job=9" }],
  ])("refuses an offer with %s", async (_n, over) => {
    await expect(requestOffer(BASE, ITEM, REALM, reply(402, offerBody(over)))).rejects.toThrow(ShopError);
  });
});

const pending: Pending = {
  sku: "joke",
  op: "shop-joke-0011223344556677",
  token: "a".repeat(48),
  price: 100000n,
  payee: SHOP,
  job: 2,
  agent: AGENT,
};

describe("collecting a paid item", () => {
  it("sends the claim header and returns the content", async () => {
    let header = "";
    const r = await claimItem(BASE, pending, async (_u, init) => {
      header = new Headers(init?.headers).get("x-tamias-claim") ?? "";
      return new Response(JSON.stringify({ item: "A tavern joke", content: "ha" }), { status: 200 });
    });
    expect(header).toBe(`job=2; agent=${AGENT}; op=${pending.op}; token=${pending.token}`);
    expect(r).toEqual({ kind: "served", content: "ha" });
  });

  it("keeps a refusal and an unknown outcome apart", async () => {
    expect(await claimItem(BASE, pending, reply(402, { error: "not_paid" }))).toMatchObject({
      kind: "refused",
      error: "not_paid",
    });
    expect(await claimItem(BASE, pending, reply(503, { error: "chain_unavailable" }))).toMatchObject({
      kind: "unknown",
    });
    expect(
      await claimItem(BASE, pending, async () => {
        throw new TypeError("offline");
      }),
    ).toMatchObject({ kind: "unknown" });
  });
});

describe("waiting for the receipt", () => {
  it("returns the first state the chain stores", async () => {
    const states = ["", "", "PAID"];
    const r = await awaitReceipt(async () => states.shift() ?? "", { tries: 5, delayMs: 0 });
    expect(r).toBe("PAID");
  });

  // A silent chain is not a refusal: the caller keeps the same op.
  it("answers unknown, not failed, when nothing shows up or reads fail", async () => {
    expect(await awaitReceipt(async () => "", { tries: 2, delayMs: 0 })).toBe("");
    expect(
      await awaitReceipt(
        async () => {
          throw new Error("rpc down");
        },
        { tries: 2, delayMs: 0 },
      ),
    ).toBe("");
  });
});

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

describe("pending purchases", () => {
  it("survives a reload, per item, and ignores junk", () => {
    const s = memory();
    pendingStore(s, REALM).save(pending);
    expect(pendingStore(s, REALM).load("joke")).toEqual(pending);
    expect(pendingStore(s, REALM).load("rumour")).toBeNull();
    expect(pendingStore(s, "gno.land/r/other").load("joke")).toBeNull();
    s.setItem(`tamias-shop:${REALM}:joke`, "{nonsense");
    expect(pendingStore(s, REALM).load("joke")).toBeNull();
    pendingStore(s, REALM).clear("joke");
    expect(pendingStore(s, REALM).load("joke")).toBeNull();
  });
});

describe("who pays an offer", () => {
  // The realm keys an op by job and agent, so the same offer paid from a second
  // job is a second payment. Once one may have been sent, the buyer is fixed.
  it("can change until a payment may have been sent, then not", () => {
    expect(withBuyer(pending, 3, SHOP)).toMatchObject({ job: 3, agent: SHOP });
    const sent = { ...pending, sentAt: 1 };
    expect(withBuyer(sent, 2, AGENT)).toEqual(sent);
    expect(() => withBuyer(sent, 3, AGENT)).toThrow(ShopError);
    expect(() => withBuyer(sent, 2, SHOP)).toThrow(ShopError);
  });
});

describe("an offer open in two tabs", () => {
  it("follows what the other tab saved, not what this one loaded earlier", () => {
    const s = memory();
    const tabA = pendingStore(s, REALM);
    const tabB = pendingStore(s, REALM);
    tabA.save(pending);
    const stale = tabB.load("joke") as Pending;
    tabA.save({ ...pending, sentAt: 1 });
    // Tab B still shows the offer unlocked; paying it from job 3 must fail.
    expect(() => withBuyer(tabB.current(stale), 3, AGENT)).toThrow(ShopError);
  });

  it("refuses an offer the other tab dropped or replaced", () => {
    const s = memory();
    const store = pendingStore(s, REALM);
    expect(() => store.current(pending)).toThrow(ShopError);
    store.save({ ...pending, op: "shop-joke-ffffffffffffffff" });
    expect(() => store.current(pending)).toThrow(ShopError);
  });

  it("an unsent attempt only takes back its own mark", () => {
    const s = memory();
    const store = pendingStore(s, REALM);
    store.save({ ...pending, sentAt: 5 });
    expect(store.undoSent({ ...pending, sentAt: 5 }, undefined).sentAt).toBeUndefined();
    store.save({ ...pending, sentAt: 9 }); // another tab sent since
    expect(store.undoSent({ ...pending, sentAt: 5 }, undefined).sentAt).toBe(9);
    expect(store.load("joke")?.sentAt).toBe(9);
  });
});

describe("unlocking an offer whose payment never landed", () => {
  const sent = { ...pending, sentAt: 1000 };
  const later = 1000 + RELEASE_AFTER_MS;
  it("needs both time and a chain that says there is no payment", async () => {
    expect((await releaseOffer(sent, async () => "", later)).sentAt).toBeUndefined();
    await expect(releaseOffer(sent, async () => "", later - 1)).rejects.toThrow(ShopError);
    for (const state of ["PAID", "PENDING_APPROVAL", "DENIED"])
      await expect(releaseOffer(sent, async () => state, later)).rejects.toThrow(state);
  });
  it("an unreadable chain is not an unpaid offer", async () => {
    const down = async () => {
      throw new Error("rpc down");
    };
    await expect(releaseOffer(sent, down, later)).rejects.toThrow("rpc down");
  });
});

describe("paying from a terminal", () => {
  it("writes a gnokey command with the offer's own op and price, never the claim token", () => {
    const cmd = gnokeyPay(pending, { realm: REALM, rpc: "https://rpc.test:443", chainId: "onyx-1" });
    expect(cmd).toContain("-func Pay");
    expect(cmd).toContain(`-args 2 -args ${pending.op} -args ${SHOP} -args 100000`);
    expect(cmd).not.toContain(pending.token);
  });
});
