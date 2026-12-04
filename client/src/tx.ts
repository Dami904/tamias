// Builds the MsgCall for one realm function, after checking every argument
// against the rule the realm applies, so a typo can't become a different
// call. Signing is up to you: hand the message to Adena (DoContract), to
// gnokey, or to any signer that takes a vm/m_call. This module holds no key.

import { ONYX } from "./onyx.js";
import { ADDR_RE, OP_RE } from "./tamias.js";

export interface MsgCall {
  type: "/vm.m_call";
  value: { caller: string; send: string; pkg_path: string; func: string; args: string[] };
}

const ID = /^[1-9]\d{0,15}$/;
const INT = /^(0|[1-9]\d{0,15})$/;
const AMOUNT = /^[1-9]\d{0,18}$/;
const INT64_MAX = 9223372036854775807n;

/** The realm functions this client can build, with how each argument is checked. */
export const SIGNATURES = {
  OpenJob: ["text", "int", "int", "int", "int", "int", "mode", "int", "int"],
  Fund: ["id"],
  Pause: ["id"],
  Resume: ["id"],
  Close: ["id"],
  AddAgent: ["id", "addr", "int", "bool", "text"],
  AddPayee: ["id", "addr", "text", "text"],
  Pay: ["id", "op", "addr", "amount", "memo"],
  Approve: ["id", "addr", "op"],
  Reject: ["id", "addr", "op"],
} as const;

export type Func = keyof typeof SIGNATURES;

const printable = (v: string) => ![...v].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f);

function check(kind: string, v: string, i: number): void {
  const ok =
    kind === "id"
      ? ID.test(v)
      : kind === "int"
        ? INT.test(v)
        : kind === "amount"
          ? AMOUNT.test(v) && BigInt(v) <= INT64_MAX
          : kind === "addr"
            ? ADDR_RE.test(v)
            : kind === "op"
              ? OP_RE.test(v)
              : kind === "bool"
                ? v === "true" || v === "false"
                : kind === "mode"
                  ? v === "never" || v === "above" || v === "always"
                  : kind === "memo"
                    ? v.length <= 140 && printable(v)
                    : v.length > 0 && v.length <= 140 && printable(v);
  if (!ok) throw new RangeError(`argument ${i + 1} is not a valid ${kind}: ${JSON.stringify(v)}`);
}

/** Builds a checked MsgCall to the Tamias realm. `send` is ugnot and only Fund sends coins. */
export function call(
  caller: string,
  func: Func,
  args: string[],
  send = 0n,
  realm: string = ONYX.realm,
): MsgCall {
  if (!ADDR_RE.test(caller)) throw new RangeError("caller is not a g1… address");
  const sig = SIGNATURES[func];
  if (!sig) throw new RangeError(`unknown function ${String(func)}`);
  if (args.length !== sig.length) throw new RangeError(`${func} takes ${sig.length} arguments`);
  sig.forEach((k, i) => check(k, args[i] ?? "", i));
  if (send < 0n || (send > 0n && func !== "Fund")) throw new RangeError("only Fund sends coins");
  if (func === "Fund" && send === 0n) throw new RangeError("Fund needs an amount");
  return {
    type: "/vm.m_call",
    value: { caller, send: send > 0n ? `${send}ugnot` : "", pkg_path: realm, func, args },
  };
}

/** An agent's payment request. The same agent and op never pay twice: a replay returns the first answer. */
export function payMsg(
  agent: string,
  p: { job: number; op: string; payee: string; amount: bigint; memo?: string },
  realm: string = ONYX.realm,
): MsgCall {
  return call(agent, "Pay", [String(p.job), p.op, p.payee, String(p.amount), p.memo ?? ""], 0n, realm);
}

/** An approver's yes to a held payment. The realm checks again what could have changed since it was held. */
export function approveMsg(
  approver: string,
  p: { job: number; agent: string; op: string },
  realm: string = ONYX.realm,
): MsgCall {
  return call(approver, "Approve", [String(p.job), p.agent, p.op], 0n, realm);
}

/** Gas for one call: measured on Onyx at about 2-6M (Pay up to ~27M late in a job's life); headroom added. */
export function gasFor(func: Func): { gasWanted: number; gasFee: number } {
  const gasWanted =
    func === "Pay" ? 40_000_000 : func === "Approve" || func === "OpenJob" ? 30_000_000 : 15_000_000;
  // Onyx accepted 20,000 ugnot per 15M gas (scripts/live-smoke.sh).
  return { gasWanted, gasFee: Math.ceil((gasWanted * 20_000) / 15_000_000) };
}
