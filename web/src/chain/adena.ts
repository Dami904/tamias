import { CHAIN_ID, REALM, RPC_URL } from "../config";
import { log } from "../log";
import { ADDR_RE, OP_RE } from "./tamias";

// Signing goes through the Adena wallet extension (window.adena): the site
// builds a MsgCall, Adena shows it to the person, and only they can sign.
// The site never sees a key. Every message is built by `call`, which checks
// the arguments first, so a typo can't become a different call.

export interface MsgCall {
  type: "/vm.m_call";
  value: { caller: string; send: string; pkg_path: string; func: string; args: string[] };
}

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

const UGNOT = /^[1-9]\d{0,15}$/;
const INT = /^(0|[1-9]\d{0,15})$/;

/** The realm functions this site can call, with how each argument is checked. */
const SIGNATURES = {
  OpenJob: ["text", "int", "int", "int", "int", "int", "mode", "int", "int"],
  Fund: ["id"],
  Pause: ["id"],
  Resume: ["id"],
  Close: ["id"],
  AddAgent: ["id", "addr", "int", "bool", "text"],
  AddPayee: ["id", "addr", "text", "text"],
  Approve: ["id", "addr", "op"],
  Reject: ["id", "addr", "op"],
} as const;

export type Func = keyof typeof SIGNATURES;

function check(kind: string, v: string, i: number): void {
  const ok =
    kind === "id"
      ? UGNOT.test(v)
      : kind === "int"
        ? INT.test(v)
        : kind === "addr"
          ? ADDR_RE.test(v)
          : kind === "op"
            ? OP_RE.test(v)
            : kind === "bool"
              ? v === "true" || v === "false"
              : kind === "mode"
                ? v === "never" || v === "above" || v === "always"
                : v.length > 0 && v.length <= 140 && ![...v].some((c) => c.charCodeAt(0) < 0x20);
  if (!ok) throw new RangeError(`argument ${i + 1} is not a valid ${kind}: ${JSON.stringify(v)}`);
}

/** Builds a checked MsgCall to the Tamias realm. `send` is ugnot (Fund only). */
export function call(caller: string, func: Func, args: string[], send = 0n): MsgCall {
  if (!ADDR_RE.test(caller)) throw new RangeError("caller is not a g1… address");
  const sig = SIGNATURES[func];
  if (args.length !== sig.length) throw new RangeError(`${func} takes ${sig.length} arguments`);
  sig.forEach((k, i) => check(k, args[i] ?? "", i));
  if (send < 0n || (send > 0n && func !== "Fund")) throw new RangeError("only Fund sends coins");
  if (func === "Fund" && send === 0n) throw new RangeError("Fund needs an amount");
  return {
    type: "/vm.m_call",
    value: { caller, send: send > 0n ? `${send}ugnot` : "", pkg_path: REALM, func, args },
  };
}

/** Gas for one call: measured on Onyx at about 2-6M; Approve and OpenJob get headroom. */
export function gasFor(func: Func): { gasWanted: number; gasFee: number } {
  const gasWanted = func === "Approve" || func === "OpenJob" ? 30_000_000 : 15_000_000;
  // Onyx accepted 20,000 ugnot per 15M gas (scripts/live-smoke.sh).
  return { gasWanted, gasFee: Math.ceil((gasWanted * 20_000) / 15_000_000) };
}

function adena(): AdenaApi {
  const a = window.adena;
  if (!a) throw new WalletError("missing", "Adena isn't installed in this browser.");
  return a;
}

/** Connects Adena and makes sure it is on Onyx; returns the account address. */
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
      await a.AddNetwork({ chainId: CHAIN_ID, chainName: "Gno.land Onyx", rpcUrl: RPC_URL });
      const again = await a.SwitchNetwork(CHAIN_ID);
      if (again.status !== "success") {
        throw new WalletError("network", `Switch Adena to ${CHAIN_ID} (Onyx) and try again.`);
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
