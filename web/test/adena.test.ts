import { afterEach, describe, expect, it } from "vitest";
import { WalletError, call, connect, outcomeOf, send } from "../src/chain/adena";

const ME = "g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j";
const OTHER = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";

type Reply = { status: string; type?: string; message?: string; data?: unknown };

// A stand-in for the extension. The site defaults to mainnet (gnoland-1) here.
function fake(
  over: { chainId?: string; address?: string; contract?: () => Promise<Reply>; canSwitch?: boolean } = {},
) {
  const state = { chainId: over.chainId ?? "gnoland-1", signed: 0 };
  const ok = { status: "success" };
  const api = {
    AddEstablish: async () => ok,
    AddNetwork: async () => ok,
    SwitchNetwork: async (id: string) => {
      if (over.canSwitch === false) return { status: "failure" };
      state.chainId = id;
      return ok;
    },
    GetAccount: async () => ({
      ...ok,
      data: { address: over.address ?? ME, chainId: state.chainId, coins: "" },
    }),
    DoContract: async () => {
      state.signed++;
      return over.contract ? over.contract() : { ...ok, data: { hash: "h1" } };
    },
  };
  (globalThis as { window?: unknown }).window = { adena: api };
  return state;
}
afterEach(() => {
  (globalThis as { window?: unknown }).window = undefined;
});

const close = () => call(ME, "Close", ["1"]);
const caught = async (p: Promise<unknown>): Promise<WalletError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(WalletError);
    return e as WalletError;
  }
  throw new Error("expected a WalletError");
};

describe("signing in Adena", () => {
  it("signs on the site's chain, as the connected account", async () => {
    const s = fake();
    expect(await send(close())).toBe("h1");
    expect(s.signed).toBe(1);
  });

  // Another tab can switch Adena after this one connected. The realm path and
  // job numbers exist on both chains, so the call would hit a different job.
  it("never asks for a signature while Adena is on another chain", async () => {
    const s = fake({ chainId: "onyx-1" });
    const e = await caught(send(close()));
    expect(e.kind).toBe("network");
    expect(e.message).toContain("onyx-1");
    expect(s.signed).toBe(0);
  });

  it("never asks for a signature from another account", async () => {
    const s = fake({ address: OTHER });
    expect((await caught(send(close()))).kind).toBe("network");
    expect(s.signed).toBe(0);
  });

  it("a declined request is refused: nothing was sent", async () => {
    fake({ contract: async () => ({ status: "failure", type: "TRANSACTION_REJECTED" }) });
    expect((await caught(send(close()))).kind).toBe("refused");
  });

  it("any other failure is unknown, not failed: it may have reached the chain", async () => {
    fake({ contract: async () => ({ status: "failure", type: "TRANSACTION_FAILED", message: "timeout" }) });
    const e = await caught(send(close()));
    expect(e.kind).toBe("unknown");
    expect(e.message).toMatch(/may have been sent/);
    fake({
      contract: async () => {
        throw new Error("port closed");
      },
    });
    expect((await caught(send(close()))).kind).toBe("unknown");
  });
});

describe("what a failed send means", () => {
  // Reading "unknown" as "unsent" would unlock an offer that may be paid.
  it("only an unknown outcome may have reached the chain", () => {
    expect(outcomeOf(new WalletError("unknown", ""))).toBe("unknown");
    for (const kind of ["missing", "refused", "network", "failed"] as const)
      expect(outcomeOf(new WalletError(kind, ""))).toBe("unsent");
    expect(outcomeOf(new RangeError("bad argument"))).toBe("unsent"); // thrown while building the call
  });
});

describe("connecting Adena", () => {
  it("moves it to the site's chain, or refuses", async () => {
    const s = fake({ chainId: "onyx-1" });
    expect(await connect()).toBe(ME);
    expect(s.chainId).toBe("gnoland-1");
    fake({ chainId: "onyx-1", canSwitch: false });
    expect((await caught(connect())).kind).toBe("network");
  });
});
