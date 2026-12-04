import { describe, expect, it } from "vitest";
import { ONYX } from "../src/onyx.js";
import { approveMsg, call, gasFor, payMsg } from "../src/tx.js";

const AGENT = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const SHOP = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const OWNER = "g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j";

describe("transactions", () => {
  it("builds an agent's Pay to the live realm, sending no coins", () => {
    expect(payMsg(AGENT, { job: 2, op: "buy-42", payee: SHOP, amount: 250_000n, memo: "report" })).toEqual({
      type: "/vm.m_call",
      value: {
        caller: AGENT,
        send: "",
        pkg_path: ONYX.realm,
        func: "Pay",
        args: ["2", "buy-42", SHOP, "250000", "report"],
      },
    });
    expect(payMsg(AGENT, { job: 2, op: "buy-43", payee: SHOP, amount: 1n }).value.args[4]).toBe("");
  });

  it("builds an approver's Approve, and another realm when asked", () => {
    const m = approveMsg(OWNER, { job: 2, agent: AGENT, op: "mr49-1796387614-6" }, "gno.land/r/x/tamias");
    expect(m.value).toMatchObject({
      func: "Approve",
      pkg_path: "gno.land/r/x/tamias",
      args: ["2", AGENT, "mr49-1796387614-6"],
    });
  });

  it.each([
    ["a zero amount", { amount: 0n }],
    ["a negative amount", { amount: -1n }],
    ["an amount past int64", { amount: 2n ** 63n }],
    ["an op the realm would refuse", { op: 'x"); panic("' }],
    ["an empty op", { op: "" }],
    ["a payee that isn't an address", { payee: "g1nope" }],
    ["a memo with a newline", { memo: "a\nb" }],
    ["a memo over 140 characters", { memo: "m".repeat(141) }],
    ["job 0", { job: 0 }],
  ])("refuses %s", (_, bad) => {
    const p = { job: 2, op: "buy-1", payee: SHOP, amount: 1n, memo: "", ...bad };
    expect(() => payMsg(AGENT, p)).toThrow(RangeError);
  });

  it("only Fund sends coins", () => {
    expect(() => call(AGENT, "Pay", ["2", "op", SHOP, "1", ""], 5n)).toThrow(/only Fund/);
    expect(call(OWNER, "Fund", ["2"], 1_000_000n).value.send).toBe("1000000ugnot");
  });

  it("asks Pay for the 40M gas the live scripts use", () => {
    expect(gasFor("Pay")).toEqual({ gasWanted: 40_000_000, gasFee: 53_334 });
    expect(gasFor("Pause")).toEqual({ gasWanted: 15_000_000, gasFee: 20_000 });
  });
});
