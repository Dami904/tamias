import { ADDR_RE, type Func as ClientFunc, type MsgCall, call as buildCall, gasFor } from "tamias-client";
import { CHAIN_ID, NETWORK_LABEL, REALM, RPC_URL } from "../config";
import { log } from "../log";

// Signing goes through the Adena wallet extension (window.adena): the site
// builds a MsgCall, Adena shows it to the person, and only they can sign.
// The site never sees a key. Every message is built by `call`, which checks
// the arguments first, so a typo can't become a different call.

interface AdenaReply<T = unknown> {
  status: "success" | "failure";
  code?: number;
  type?: string;
  message?: string;
  data?: T;
}

interface AdenaApi {
  AddEstablish(name: string): Promise<AdenaReply>;
  GetAccount(): Promise<AdenaReply<{ address: string; chainId: string; coins: string }>>;
  AddNetwork(n: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaReply>;
  SwitchNetwork(chainId: string): Promise<AdenaReply>;
  DoContract(tx: {
    messages: MsgCall[];
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }): Promise<AdenaReply<{ hash?: string }>>;
}

declare global {
  interface Window {
    adena?: AdenaApi;
  }
}

export class WalletError extends Error {
  constructor(
    readonly kind: "missing" | "refused" | "network" | "failed",
    message: string,
  ) {
    super(message);
    this.name = "WalletError";
  }
}

/** The realm functions this site signs: owner and approver actions, and Pay on the shop page. */
export type Func = ClientFunc;

/** Builds a checked MsgCall to this site's realm. `send` is ugnot (Fund only). */
export function call(caller: string, func: Func, args: string[], send = 0n): MsgCall {
  return buildCall(caller, func, args, send, REALM);
}

export { gasFor };

function adena(): AdenaApi {
  const a = window.adena;
  if (!a) throw new WalletError("missing", "Adena isn't installed in this browser.");
  return a;
}

/** Connects Adena and makes sure it is on the site's chain; returns the account address. */
export async function connect(): Promise<string> {
  const a = adena();
  const est = await a.AddEstablish("Tamias");
  if (est.status !== "success" && est.type !== "ALREADY_CONNECTED") {
    throw new WalletError("refused", est.message ?? "The connection was declined in Adena.");
  }
  let acct = await a.GetAccount();
  if (acct.status !== "success" || !acct.data) {
    throw new WalletError("refused", acct.message ?? "Adena didn't share an account.");
  }
  if (acct.data.chainId !== CHAIN_ID) {
    const sw = await a.SwitchNetwork(CHAIN_ID);
    if (sw.status !== "success") {
      await a.AddNetwork({ chainId: CHAIN_ID, chainName: `Gno.land ${NETWORK_LABEL}`, rpcUrl: RPC_URL });
      const again = await a.SwitchNetwork(CHAIN_ID);
      if (again.status !== "success") {
        throw new WalletError("network", `Switch Adena to ${CHAIN_ID} (${NETWORK_LABEL}) and try again.`);
      }
    }
    acct = await a.GetAccount();
  }
  const address = acct.data?.address ?? "";
  if (!ADDR_RE.test(address)) throw new WalletError("failed", "Adena returned an unexpected address.");
  return address;
}

/** Asks Adena to sign and broadcast one call. Resolves with the tx hash. */
export async function send(msg: MsgCall): Promise<string> {
  const func = msg.value.func as Func;
  const { gasWanted, gasFee } = gasFor(func);
  log("info", "tx_requested", { func, args: msg.value.args, send: msg.value.send });
  const r = await adena().DoContract({ messages: [msg], gasFee, gasWanted, memo: "" });
  if (r.status !== "success") {
    log("error", "tx_failed", { func, code: r.code, type: r.type, message: r.message });
    throw new WalletError(
      r.type === "TRANSACTION_REJECTED" ? "refused" : "failed",
      r.message ?? "The call failed.",
    );
  }
  log("info", "tx_sent", { func, hash: r.data?.hash });
  return r.data?.hash ?? "";
}
