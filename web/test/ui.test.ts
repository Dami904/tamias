import { describe, expect, it } from "vitest";
import { gnot, share } from "../src/ui/format";
import { href, parseRoute } from "../src/ui/route";

describe("routes", () => {
  it("reads every page", () => {
    expect(parseRoute("")).toEqual({ name: "home" });
    expect(parseRoute("#/")).toEqual({ name: "home" });
    expect(parseRoute("#/job/3")).toEqual({ name: "job", id: 3 });
    expect(parseRoute("#/job/1/pay/6")).toEqual({ name: "decision", job: 1, seq: 6 });
    expect(parseRoute("#/agent/g1abc")).toEqual({ name: "agent", address: "g1abc" });
    expect(parseRoute("#/verify?job=1&op=a-b")).toEqual({ name: "verify", params: { job: "1", op: "a-b" } });
  });

  it("refuses ids that aren't positive whole numbers", () => {
    for (const h of ["#/job/0", "#/job/-1", "#/job/1e3", "#/job/x", "#/job/1/pay/0", "#/nope"]) {
      expect(parseRoute(h).name).toBe("notfound");
    }
  });

  it("builds links that parse back", () => {
    expect(parseRoute(href.decision(2, 9))).toEqual({ name: "decision", job: 2, seq: 9 });
    const v = href.verify({ job: "1", agent: "g1x", op: "smoke-1" });
    expect(parseRoute(v)).toEqual({ name: "verify", params: { job: "1", agent: "g1x", op: "smoke-1" } });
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
