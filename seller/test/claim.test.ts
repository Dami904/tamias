import { describe, expect, it } from "vitest";
import { judgeReceipt, parseClaimHeader, precheck } from "../src/claim.js";
import { type Offer, hashToken } from "../src/store.js";

const SHOP = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const OTHER = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const offer: Offer = {
  op: "shop-joke-1",
  sku: "joke",
  price: "100000",
  tokenHash: hashToken("secret"),
  issuedAt: 0,
};
const claim = { job: "1", agent: OTHER, op: "shop-joke-1", token: "secret" };

describe("precheck", () => {
  it("passes a fresh offer with the right token", () => {
    expect(precheck(offer, claim, "joke").ok).toBe(true);
  });
  it("unknown offer", () => {
    expect(precheck(undefined, claim, "joke")).toMatchObject({ status: 404, error: "unknown_offer" });
  });
  it("offer for another item", () => {
    expect(precheck(offer, claim, "report")).toMatchObject({ status: 400 });
  });
  it("wrong token: someone who only saw the op on-chain", () => {
    expect(precheck(offer, { ...claim, token: "guess" }, "joke")).toMatchObject({
      status: 403,
      error: "bad_claim_token",
    });
  });
  it("already claimed: the same buyer may collect again, nobody else", () => {
    const claimed = { ...offer, claimedAt: 1, claimedJob: "1", claimedAgent: OTHER };
    expect(precheck(claimed, claim, "joke")).toEqual({ ok: true, again: true });
    for (const other of [{ job: "2" }, { agent: SHOP }])
      expect(precheck(claimed, { ...claim, ...other }, "joke")).toMatchObject({ status: 409 });
    expect(precheck(claimed, { ...claim, token: "guess" }, "joke")).toMatchObject({ status: 403 });
  });
});

describe("judgeReceipt", () => {
  const paid = { state: "PAID", payee: SHOP, amount: 100000n };
  it("serves on PAID to this shop for the price", () => {
    expect(judgeReceipt(offer, paid, SHOP).ok).toBe(true);
  });
  it.each([
    ["no payment", { ...paid, state: "" }, "not_paid"],
    ["held for approval", { ...paid, state: "PENDING_APPROVAL" }, "pending_approval"],
    ["refused", { ...paid, state: "DENIED" }, "payment_not_completed"],
    ["rejected", { ...paid, state: "REJECTED" }, "payment_not_completed"],
    ["expired", { ...paid, state: "EXPIRED" }, "payment_not_completed"],
    ["paid to someone else", { ...paid, payee: OTHER }, "paid_to_someone_else"],
    ["paid too little", { ...paid, amount: 99999n }, "wrong_amount"],
    ["paid too much", { ...paid, amount: 100001n }, "wrong_amount"],
  ])("refuses %s", (_n, receipt, error) => {
    expect(judgeReceipt(offer, receipt, SHOP)).toMatchObject({ ok: false, status: 402, error });
  });
});

describe("parseClaimHeader", () => {
  it("parses", () => {
    expect(parseClaimHeader(`job=1; agent=${OTHER}; op=shop-joke-1; token=secret`)).toEqual(claim);
  });
  it.each([undefined, "", "job=1", "nonsense", `job=1; agent=${OTHER}; op=x`, "x".repeat(600)])(
    "rejects %j",
    (h) => {
      expect(parseClaimHeader(h)).toBeUndefined();
    },
  );
});
