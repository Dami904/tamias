import { describe, expect, it } from "vitest";
import { call, gasFor } from "../src/chain/adena";
import { realmVersion } from "../src/config";
import { gnot, share, stamp } from "../src/ui/format";
import { fromHash, href, parseRoute } from "../src/ui/route";

describe("routes", () => {
  it("reads every page", () => {
    expect(parseRoute("/")).toEqual({ name: "landing" });
    expect(parseRoute("")).toEqual({ name: "landing" });
    expect(parseRoute("/app")).toEqual({ name: "desk" });
    expect(parseRoute("/app/")).toEqual({ name: "desk" });
    expect(parseRoute("/app/inbox")).toEqual({ name: "inbox" });
    expect(parseRoute("/app/new")).toEqual({ name: "new" });
    expect(parseRoute("/app/job/3")).toEqual({ name: "job", id: 3, seq: null });
    expect(parseRoute("/app/job/1/pay/6")).toEqual({ name: "job", id: 1, seq: 6 });
    expect(parseRoute("/agent/g1abc")).toEqual({ name: "agent", address: "g1abc" });
    expect(parseRoute("/lab")).toEqual({ name: "lab" });
    expect(parseRoute("/shop")).toEqual({ name: "shop" });
    expect(parseRoute("/lab/x")).toEqual({ name: "notfound", path: "lab/x" });
    expect(parseRoute("/verify?job=1&op=a-b")).toEqual({ name: "verify", params: { job: "1", op: "a-b" } });
  });

  it("keeps the first version's links working", () => {
    expect(parseRoute("/job/1")).toEqual({ name: "job", id: 1, seq: null });
    expect(parseRoute("/job/1/pay/6")).toEqual({ name: "job", id: 1, seq: 6 });
  });

  it("turns old #/ links into paths, and leaves in-page anchors alone", () => {
    expect(fromHash("#/lab")).toBe("/lab");
    expect(fromHash("#/app/job/2/pay/6")).toBe("/app/job/2/pay/6");
    expect(fromHash("#/verify?job=1&op=a")).toBe("/verify?job=1&op=a");
    expect(fromHash("#/")).toBe("/");
    expect(fromHash("#exhibit")).toBeNull();
    expect(fromHash("#questions")).toBeNull();
    expect(fromHash("")).toBeNull();
  });

  it("refuses ids that aren't positive whole numbers", () => {
    for (const h of [
      "/app/job/0",
      "/app/job/-1",
      "/app/job/1e3",
      "/app/job/x",
      "/app/job/1/pay/0",
      "/nope",
    ]) {
      expect(parseRoute(h).name).toBe("notfound");
    }
  });

  it("builds links that parse back", () => {
    expect(href.landing()).toBe("/");
    expect(href.lab()).toBe("/lab");
    expect(parseRoute(href.decision(2, 9))).toEqual({ name: "job", id: 2, seq: 9 });
    const v = href.verify({ job: "1", agent: "g1x", op: "smoke-1" });
    expect(parseRoute(v)).toEqual({ name: "verify", params: { job: "1", agent: "g1x", op: "smoke-1" } });
  });
});

describe("realm version", () => {
  it("reads the version from the realm path", () => {
    expect(realmVersion("gno.land/r/g1abc/tamias/v5")).toBe("v5");
    expect(realmVersion("gno.land/r/g1abc/tamias/v12")).toBe("v12");
    expect(realmVersion("gno.land/r/g1abc/tamias")).toBe("");
  });
});

describe("decision times", () => {
  it("prints UTC day and minute, and nothing while unknown", () => {
    expect(stamp(1796316191)).toBe("3 Dec, 16:43"); // pay6 on job 1: 2026-12-03T16:43:11Z
    expect(stamp(null)).toBe("");
    expect(stamp(0)).toBe("");
  });
});

describe("amounts", () => {
  it("prints ugnot as exact GNOT", () => {
    expect(gnot(0n)).toBe("0");
    expect(gnot(1n)).toBe("0.000001");
    expect(gnot(1_500_000n)).toBe("1.5");
    expect(gnot(1_234_567_000_000n)).toBe("1,234,567");
    expect(gnot(-250_000n)).toBe("-0.25");
  });

  it("keeps shares in [0, 1]", () => {
    expect(share(1n, 0n)).toBe(0);
    expect(share(5n, 4n)).toBe(1);
    expect(share(1n, 4n)).toBe(0.25);
  });
});

describe("wallet calls", () => {
  const me = "g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j";
  const agent = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";

  it("builds the exact MsgCall the realm expects", () => {
    const m = call(me, "Approve", ["1", agent, "mcp-1"]);
    expect(m).toEqual({
      type: "/vm.m_call",
      value: {
        caller: me,
        send: "",
        pkg_path: "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5",
        func: "Approve",
        args: ["1", agent, "mcp-1"],
      },
    });
    expect(call(me, "Fund", ["1"], 2_000_000n).value.send).toBe("2000000ugnot");
  });

  it("refuses a malformed argument before Adena ever sees it", () => {
    expect(() => call(me, "Approve", ["1", "g1nope", "op"])).toThrow(RangeError);
    expect(() => call(me, "Approve", ["0", agent, "op"])).toThrow(RangeError);
    expect(() => call(me, "Approve", ["1", agent, 'x"); panic("'])).toThrow(RangeError);
    expect(() => call(me, "OpenJob", ["t", "1", "1", "0", "0", "0", "sometimes", "0", "0"])).toThrow(
      RangeError,
    );
    expect(() => call(me, "Pause", [])).toThrow(RangeError);
    expect(() => call("g1bad", "Pause", ["1"])).toThrow(RangeError);
  });

  it("only Fund carries coins, and Fund always does", () => {
    expect(() => call(me, "Pause", ["1"], 5n)).toThrow(RangeError);
    expect(() => call(me, "Fund", ["1"])).toThrow(RangeError);
  });

  it("pays Onyx's measured gas price", () => {
    expect(gasFor("Pause")).toEqual({ gasWanted: 15_000_000, gasFee: 20_000 });
    expect(gasFor("Approve").gasFee).toBe(40_000);
  });
});
