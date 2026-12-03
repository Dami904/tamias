// Reads a Tamias payment receipt from the chain.
//
// Failure modes are kept apart on purpose (see docs/API_NOTES.md):
// - "unavailable": timeout, network error or a 5xx. Nothing is known about
//   the payment; the caller must NOT treat it as unpaid and must not consume
//   the offer. The agent retries later.
// - "error": the chain answered with an error for this query. Also not proof
//   of anything; surfaced to the agent.
// - "ok": the chain's answer. state is "" when there is no such payment.

export type Receipt = { state: string; payee: string; amount: bigint };

export type ReceiptResult =
  | { kind: "ok"; receipt: Receipt }
  | { kind: "unavailable"; reason: string }
  | { kind: "error"; reason: string };

export const ADDRESS_RE = /^g1[02-9ac-hj-np-z]{38}$/; // bech32 charset, 40 chars
export const OP_RE = /^[A-Za-z0-9._:-]{1,64}$/; // same rule as the realm
export const JOB_RE = /^[1-9][0-9]{0,19}$/;
export const REALM_RE = /^gno\.land\/r\/[a-z0-9_/]+$/;

export type ReceiptQuery = { realm: string; job: string; agent: string; op: string };

// Builds the qeval expression. Every part is validated against a strict
// pattern first, so nothing a caller sends can change the expression.
export function qevalExpr(q: ReceiptQuery): string {
  if (!REALM_RE.test(q.realm)) throw new Error("invalid realm path");
  if (!JOB_RE.test(q.job)) throw new Error("invalid job id");
  if (!ADDRESS_RE.test(q.agent)) throw new Error("invalid agent address");
  if (!OP_RE.test(q.op)) throw new Error("invalid op");
  return `${q.realm}.Receipt(${q.job}, "${q.agent}", "${q.op}")`;
}

// Parses the three result lines of Receipt, e.g.
//   ("PAID" string)
//   ("g1..." .uverse.address)
//   (200000 int64)
// An unknown payment comes back as ("" string) ( .uverse.address) (0 int64)
// or similar; anything that does not parse is an error, never "paid".
export function parseReceipt(text: string): Receipt {
  const lines = text
    .trim()
    .split("\n")
    .map((l) => l.trim());
  if (lines.length !== 3) throw new Error(`expected 3 result lines, got ${lines.length}`);
  const state = /^\("([A-Z_]*)" string\)$/.exec(lines[0] ?? "")?.[1];
  const payeeM = /^\("?(g1[0-9a-z]{38})?"? \.uverse\.address\)$/.exec(lines[1] ?? "");
  const amount = /^\((-?[0-9]+) int64\)$/.exec(lines[2] ?? "")?.[1];
  if (state === undefined || payeeM === null || amount === undefined) {
    throw new Error(`unexpected receipt format: ${JSON.stringify(text.slice(0, 200))}`);
  }
  return { state, payee: payeeM[1] ?? "", amount: BigInt(amount) };
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export async function fetchReceipt(
  rpc: string,
  q: ReceiptQuery,
  opts: { timeoutMs?: number; fetchImpl?: FetchLike } = {},
): Promise<ReceiptResult> {
  const expr = qevalExpr(q);
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "abci_query",
    params: { path: "vm/qeval", data: Buffer.from(expr, "utf8").toString("base64") },
  });
  const f = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await f(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
    });
  } catch (e) {
    return { kind: "unavailable", reason: `rpc unreachable: ${(e as Error).name}` };
  }
  if (res.status >= 500) return { kind: "unavailable", reason: `rpc status ${res.status}` };
  if (!res.ok) return { kind: "error", reason: `rpc status ${res.status}` };

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return { kind: "unavailable", reason: "rpc returned invalid json" };
  }
  const base = (json as { result?: { response?: { ResponseBase?: { Error?: unknown; Data?: unknown } } } })
    ?.result?.response?.ResponseBase;
  if (!base) return { kind: "unavailable", reason: "rpc response missing result" };
  if (base.Error) return { kind: "error", reason: "chain returned an error for the receipt query" };
  if (typeof base.Data !== "string") return { kind: "error", reason: "receipt data missing" };
  try {
    return { kind: "ok", receipt: parseReceipt(Buffer.from(base.Data, "base64").toString("utf8")) };
  } catch (e) {
    return { kind: "error", reason: (e as Error).message };
  }
}
