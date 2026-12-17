import { describe, expect, it } from "vitest";
import { NETWORKS, checkOverrides, pickNetwork, switchPath } from "../src/network";

describe("which network the site reads", () => {
  it("is mainnet unless asked otherwise", () => {
    expect(pickNetwork("", null)).toBe("mainnet");
    expect(pickNetwork("?job=1", null)).toBe("mainnet");
  });

  it("follows the link, then the choice made earlier in the tab", () => {
    expect(pickNetwork("?net=onyx", null)).toBe("onyx");
    expect(pickNetwork("", "onyx")).toBe("onyx");
    expect(pickNetwork("?net=mainnet", "onyx")).toBe("mainnet");
  });

  it("ignores a name it does not know", () => {
    expect(pickNetwork("?net=evil", null)).toBe("mainnet");
    expect(pickNetwork("?net=__proto__", "onyx")).toBe("onyx");
    expect(pickNetwork("", "toString")).toBe("mainnet");
  });

  it("never mixes one chain's settings with the other's", () => {
    expect(NETWORKS.mainnet.chainId).toBe("gnoland-1");
    expect(NETWORKS.onyx.chainId).toBe("onyx-1");
    expect(NETWORKS.mainnet.rpc).toBe("https://rpc.gno.land:443");
    expect(NETWORKS.onyx.rpc).toBe("https://rpc.onyx.testnets.gno.land:443");
    // The hosted shop reads Onyx, so a mainnet buyer must never be offered it.
    expect(NETWORKS.mainnet.shop).toBe("");
    expect(NETWORKS.onyx.shop).not.toBe("");
  });

  it("refuses a build that names an RPC without its chain id, or the reverse", () => {
    expect(() => checkOverrides(undefined, undefined)).not.toThrow();
    expect(() => checkOverrides("http://localhost:26657", "dev")).not.toThrow();
    expect(() => checkOverrides("https://rpc.onyx.testnets.gno.land:443", undefined)).toThrow(/CHAIN_ID/);
    expect(() => checkOverrides("", "dev")).toThrow(/RPC/);
  });

  it("switches without carrying a job number to the other chain", () => {
    expect(switchPath("/", "onyx")).toBe("/?net=onyx");
    expect(switchPath("/lab", "onyx")).toBe("/lab?net=onyx");
    expect(switchPath("/shop", "mainnet")).toBe("/shop?net=mainnet");
    // Job 3 on one chain is not job 3 on the other.
    expect(switchPath("/app/job/3", "onyx")).toBe("/app?net=onyx");
    expect(switchPath("/app/job/3/pay/2", "onyx")).toBe("/app?net=onyx");
  });
});
