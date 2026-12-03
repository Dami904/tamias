// Read-only chain queries (vm/qeval) and paying through a signer command.
import { execFile } from "node:child_process";
import { ADDRESS_RE, OP_RE, REALM_RE } from "./config.js";

export type Read = (expr: string) => Promise<string>;

export function rpcReader(rpc: string, fetchImpl: typeof fetch = fetch, timeoutMs = 8000): Read {
  return async (expr) => {
    const res = await fetchImpl(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "abci_query",
        params: { path: "vm/qeval", data: Buffer.from(expr).toString("base64") },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`rpc status ${res.status}`);
    const j = (await res.json()) as {
      result?: { response?: { ResponseBase?: { Error?: unknown; Data?: string } } };
    };
    const base = j.result?.response?.ResponseBase;
    if (!base || base.Error || typeof base.Data !== "string") throw new Error("rpc query failed");
    return Buffer.from(base.Data, "base64").toString("utf8");
  };
}

const check = (realm: string, job: string, agent: string, op?: string) => {
  if (!REALM_RE.test(realm) || !/^[1-9][0-9]{0,19}$/.test(job) || !ADDRESS_RE.test(agent)) {
    throw new Error("invalid query input");
  }
  if (op !== undefined && !OP_RE.test(op)) throw new Error("invalid op");
};

export async function remaining(read: Read, realm: string, job: string, agent: string): Promise<bigint> {
  check(realm, job, agent);
  const m = /^\((-?[0-9]+) int64\)/.exec((await read(`${realm}.Remaining(${job}, "${agent}")`)).trim());
  if (!m?.[1]) throw new Error("unexpected Remaining reply");
  return BigInt(m[1]);
}

export async function receiptState(
  read: Read,
  realm: string,
  job: string,
  agent: string,
  op: string,
): Promise<string> {
  check(realm, job, agent, op);
  const first = (await read(`${realm}.Receipt(${job}, "${agent}", "${op}")`)).trim().split("\n")[0] ?? "";
  const m = /^\("([A-Z_]*)" string\)$/.exec(first.trim());
  if (!m) throw new Error("unexpected Receipt reply");
  return m[1] ?? "";
}

export type PayOutcome = { known: true; state: string; reason: string } | { known: false; detail: string };

// Parses what `gnokey maketx call ... Pay` prints: ("PAID" string) then
// ("" string) or ( string), then gas lines.
export function parsePayOutput(out: string): PayOutcome {
  const lines = out.split("\n").map((l) => l.trim());
  const state = /^\("([A-Z_]+)" string\)$/.exec(lines[0] ?? "")?.[1];
  const reason = /^\("?([A-Z_]*)"? string\)$/.exec(lines[1] ?? "")?.[1];
  if (state === undefined || reason === undefined) return { known: false, detail: out.slice(-300) };
  return { known: true, state, reason };
}

export type Signer = (
  job: string,
  op: string,
  payee: string,
  amount: bigint,
  memo: string,
) => Promise<PayOutcome>;

export function commandSigner(argv: string[], timeoutMs = 120_000): Signer {
  return (job, op, payee, amount, memo) =>
    new Promise((resolve) => {
      const [cmd, ...pre] = argv;
      if (!cmd) return resolve({ known: false, detail: "no pay command configured" });
      execFile(
        cmd,
        [...pre, job, op, payee, amount.toString(), memo],
        { timeout: timeoutMs },
        (err, stdout) => {
          const parsed = parsePayOutput(stdout ?? "");
          if (parsed.known) return resolve(parsed);
          resolve({ known: false, detail: err ? `${err.message} ${parsed.detail}` : parsed.detail });
        },
      );
    });
}
