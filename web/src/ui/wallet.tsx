import { type ReactNode, createContext, useCallback, useContext, useState } from "react";
import { type Func, WalletError, call, connect, send } from "../chain/adena";
import { log } from "../log";

/** "unsent" is certain; "unknown" may have reached the chain. */
export type SendOutcome = "sent" | "unsent" | "unknown";

type TxState =
  | { status: "idle" }
  | { status: "busy"; what: string }
  | { status: "done"; what: string; hash: string }
  | { status: "error"; what: string; error: string };

interface Wallet {
  address: string | null;
  connecting: boolean;
  error: string | null;
  tx: TxState;
  connect: () => Promise<void>;
  /** Signs one realm call in Adena. Resolves true once it is broadcast. */
  run: (what: string, func: Func, args: string[], sendUgnot?: bigint) => Promise<boolean>;
  /** The same, telling a call that was never sent from one that may have been. */
  attempt: (what: string, func: Func, args: string[], sendUgnot?: bigint) => Promise<SendOutcome>;
  clearTx: () => void;
}

const Ctx = createContext<Wallet | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tx, setTx] = useState<TxState>({ status: "idle" });

  const doConnect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      setAddress(await connect());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setConnecting(false);
    }
  }, []);

  const attempt = useCallback(
    async (what: string, func: Func, args: string[], sendUgnot = 0n): Promise<SendOutcome> => {
      if (!address) {
        setTx({ status: "error", what, error: "Connect Adena first." });
        return "unsent";
      }
      setTx({ status: "busy", what });
      try {
        const hash = await send(call(address, func, args, sendUgnot));
        setTx({ status: "done", what, hash });
        return "sent";
      } catch (e) {
        log("warn", "tx_not_confirmed", { func, error: String(e) });
        const msg =
          e instanceof WalletError && e.kind === "refused"
            ? "You declined it in Adena. Nothing was sent."
            : e instanceof Error
              ? e.message
              : String(e);
        setTx({ status: "error", what, error: msg });
        return e instanceof WalletError && e.kind === "unknown" ? "unknown" : "unsent";
      }
    },
    [address],
  );

  const run = useCallback(
    async (what: string, func: Func, args: string[], sendUgnot = 0n) =>
      (await attempt(what, func, args, sendUgnot)) === "sent",
    [attempt],
  );

  const clearTx = useCallback(() => setTx({ status: "idle" }), []);

  return (
    <Ctx.Provider value={{ address, connecting, error, tx, connect: doConnect, run, attempt, clearTx }}>
      {children}
    </Ctx.Provider>
  );
}

export function useWallet(): Wallet {
  const w = useContext(Ctx);
  if (!w) throw new Error("useWallet outside WalletProvider");
  return w;
}
