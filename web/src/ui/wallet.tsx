import { type ReactNode, createContext, useCallback, useContext, useState } from "react";
import { type Func, WalletError, call, connect, send } from "../chain/adena";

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

  const run = useCallback(
    async (what: string, func: Func, args: string[], sendUgnot = 0n) => {
      if (!address) {
        setTx({ status: "error", what, error: "Connect Adena first." });
        return false;
      }
      setTx({ status: "busy", what });
      try {
        const hash = await send(call(address, func, args, sendUgnot));
        setTx({ status: "done", what, hash });
        return true;
      } catch (e) {
        const msg =
          e instanceof WalletError && e.kind === "refused"
            ? "You declined it in Adena. Nothing was sent."
            : e instanceof Error
              ? e.message
              : String(e);
        setTx({ status: "error", what, error: msg });
        return false;
      }
    },
    [address],
  );

  const clearTx = useCallback(() => setTx({ status: "idle" }), []);

  return (
    <Ctx.Provider value={{ address, connecting, error, tx, connect: doConnect, run, clearTx }}>
      {children}
    </Ctx.Provider>
  );
}

export function useWallet(): Wallet {
  const w = useContext(Ctx);
  if (!w) throw new Error("useWallet outside WalletProvider");
  return w;
}
