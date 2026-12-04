// "Try to break it": asks the live realm what it would do with a payment,
// without signing anything. Two read-only vm/qeval queries:
//   1. the realm (unexported helpers, the same ones Pay uses) returns the
//      job's facts for this agent, payee and op;
//   2. the policy package runs Explain and NeedsApproval on a Request built
//      from those facts at the latest block time.
// Then decide() walks Pay's steps in Pay's order (gno/r/tamias/pay.gno).
//
// Everything put into an expression is checked first: user input against the
// realm's own rules (address shape, op characters, int64 range), and values
// read back from the chain against their types. Nothing else can reach the
// expression, so a field can't smuggle code into the query.

import { ONYX } from "./onyx.js";
import { Rpc } from "./rpc.js";
import { ADDR_RE, OP_RE } from "./tamias.js";
const INT_RE = /^-?\d{1,19}$/;
const MODE_RE = /^[a-z]{0,16}$/;
export const INT64_MAX = 9223372036854775807n;
export const INT64_MIN = -9223372036854775808n;

export class LabInputError extends Error {
  constructor(
    readonly field: keyof LabRaw,
    message: string,
  ) {
    super(message);
    this.name = "LabInputError";
  }
}

/** What the visitor typed. */
export interface LabRaw {
  job: string;
  agent: string;
  payee: string;
  amount: string;
  op: string;
}

export interface LabInput {
  job: number;
  agent: string;
  payee: string;
  amount: bigint;
  op: string; // "" for none
}

/** Checks every field against the rule the realm applies, or throws LabInputError. */
export function validate(raw: LabRaw): LabInput {
  const job = raw.job.trim();
  if (!/^\d{1,9}$/.test(job) || Number(job) < 1) throw new LabInputError("job", "A job number: 1 or more.");
  const agent = raw.agent.trim();
  if (!ADDR_RE.test(agent))
    throw new LabInputError("agent", "A gno.land address: g1 and 38 more characters.");
  const payee = raw.payee.trim();
  if (!ADDR_RE.test(payee))
    throw new LabInputError("payee", "A gno.land address: g1 and 38 more characters.");
  const amount = raw.amount.trim();
  if (!INT_RE.test(amount))
    throw new LabInputError("amount", "A whole number of ugnot (1 GNOT = 1,000,000).");
  const n = BigInt(amount);
  if (n > INT64_MAX || n < INT64_MIN) {
    throw new LabInputError("amount", "Outside int64: a transaction carrying it would not even decode.");
  }
  const op = raw.op.trim();
  if (op !== "" && !OP_RE.test(op)) {
    throw new LabInputError("op", "1-64 letters, digits and . _ : - (the realm's rule for op ids).");
  }
  return { job: Number(job), agent, payee, amount: n, op };
}

// ---------- vm/qeval output ----------

export type Val = string | bigint | boolean | Val[];

/** Parses vm/qeval output: one `(value type)` per line; values may be strings, ints, bools or slices of them. */
export function parseValues(out: string): Val[] {
  return out
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((line) => {
      const [v, end] = value(line, 0);
      if (end !== line.length) throw new Error(`unexpected eval output: ${JSON.stringify(line)}`);
      return v;
    });
}

// One `(value type)` starting at i; returns the value and the index after ')'.
function value(s: string, start: number): [Val, number] {
  if (s[start] !== "(") throw new Error(`expected '(' at ${start} in ${JSON.stringify(s)}`);
  let i = start + 1;
  let v: Val;
  if (s[i] === " ") {
    v = ""; // an empty string prints with no quotes: "( string)"
  } else if (s.startsWith("nil ", i)) {
    i += 3;
    v = []; // a nil slice
  } else if (s.startsWith("slice[", i)) {
    i += 6;
    const items: Val[] = [];
    while (s[i] !== "]") {
      const [item, next] = value(s, i);
      items.push(item);
      i = s[next] === "," ? next + 1 : next;
      if (i >= s.length) throw new Error("unterminated slice");
    }
    i++;
    v = items;
  } else if (s[i] === '"') {
    let j = i + 1;
    while (j < s.length && s[j] !== '"') j += s[j] === "\\" ? 2 : 1;
    if (j >= s.length) throw new Error("unterminated string");
    v = JSON.parse(s.slice(i, j + 1)) as string;
    i = j + 1;
  } else {
    const m = /^(true|false|-?\d+)/.exec(s.slice(i));
    if (!m?.[1]) throw new Error(`unexpected value at ${i} in ${JSON.stringify(s)}`);
    v = m[1] === "true" ? true : m[1] === "false" ? false : BigInt(m[1]);
    i += m[1].length;
  }
  if (s[i] !== " ") throw new Error(`expected a type at ${i}`);
  const close = s.indexOf(")", i);
  if (close < 0) throw new Error("unterminated value");
  return [v, close + 1];
}

// ---------- query 1: the job's facts, from the realm ----------

export interface Facts {
  found: boolean;
  active: boolean;
  expiresAt: bigint;
  agentKnown: boolean;
  agentRevoked: boolean;
  agentMax: bigint;
  agentUsed: bigint;
  refusalRoom: boolean; // the agent's tree may still store refusals
  payeeAllowed: boolean;
  hasCategory: boolean;
  categoryMax: bigint;
  categoryUsed: bigint;
  perTxCap: bigint;
  budget: bigint;
  budgetUsed: bigint;
  deposited: bigint;
  windowMax: bigint;
  windowSecs: bigint;
  windowCount: bigint;
  recentAt: bigint[];
  recentAmount: bigint[];
  mode: string;
  threshold: bigint;
  pending: bigint;
  seq: bigint;
  capPending: bigint;
  capDecisions: bigint;
  agentIsApprover: boolean;
  opFound: boolean;
  opState: string;
  opReason: string;
}

const FACT_TYPES = [
  ["found", "bool"],
  ["active", "bool"],
  ["expiresAt", "int64"],
  ["agentKnown", "bool"],
  ["agentRevoked", "bool"],
  ["agentMax", "int64"],
  ["agentUsed", "int64"],
  ["refusalRoom", "bool"],
  ["payeeAllowed", "bool"],
  ["hasCategory", "bool"],
  ["categoryMax", "int64"],
  ["categoryUsed", "int64"],
  ["perTxCap", "int64"],
  ["budget", "int64"],
  ["budgetUsed", "int64"],
  ["deposited", "int64"],
  ["windowMax", "int64"],
  ["windowSecs", "int64"],
  ["windowCount", "int"],
  ["recentAt", "[]int64"],
  ["recentAmount", "[]int64"],
  ["mode", "string"],
  ["threshold", "int64"],
  ["pending", "int"],
  ["seq", "uint64"],
  ["capPending", "int"],
  ["capDecisions", "int"],
  ["agentIsApprover", "bool"],
  ["opFound", "bool"],
  ["opState", "string"],
  ["opReason", "string"],
] as const;

/** The realm expression (after "<realm>.") that reads the facts Pay would use. Input must come from validate(). */
export function factsExpr(i: LabInput): string {
  const results = FACT_TYPES.map(([n, t]) => `${n} ${t}`).join(", ");
  return [
    `func() (${results}) {`,
    `j := getJob(${i.job}); if j == nil { return }; found = true;`,
    "active = j.Status == Active; expiresAt = j.ExpiresAt;",
    `ag := j.agent(address("${i.agent}")); agentKnown = ag != nil;`,
    "if ag != nil { agentRevoked = j.revoked(ag); agentMax = ag.Lim.Max; agentUsed = ag.Lim.Used; refusalRoom = j.root(ag).Refused < maxRefusals };",
    `py := j.payee(address("${i.payee}")); payeeAllowed = py != nil && !py.Removed;`,
    "if py != nil { if c := j.category(py.Category); c != nil && c.Lim.Max > 0 { hasCategory = true; categoryMax = c.Lim.Max; categoryUsed = c.Lim.Used } };",
    "perTxCap = j.Params.PerTxCap; budget = j.Params.Budget; budgetUsed = j.Spent + j.Reserved; deposited = j.Deposited;",
    "windowMax = j.Params.WindowMax; windowSecs = j.Params.WindowSecs; windowCount = j.Params.WindowCount;",
    "recentAt = []int64{}; recentAmount = []int64{};",
    "for _, s := range j.recent() { recentAt = append(recentAt, s.At); recentAmount = append(recentAmount, s.Amount) };",
    "mode = j.Params.ApprovalMode; threshold = j.Params.Threshold; pending = j.Pending.Size(); seq = j.Seq;",
    `capPending = maxPending; capDecisions = maxDecisions; agentIsApprover = j.isApprover(address("${i.agent}"));`,
    i.op === "" ? "" : `opState, opReason, _, _, opFound = j.receipt(address("${i.agent}"), "${i.op}");`,
    "return }()",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Checks each value has the type the query declared, and names it. */
export function parseFacts(out: string): Facts {
  const vals = parseValues(out);
  if (vals.length !== FACT_TYPES.length)
    throw new Error(`expected ${FACT_TYPES.length} facts, got ${vals.length}`);
  const f: Record<string, Val> = {};
  FACT_TYPES.forEach(([name, type], k) => {
    const v = vals[k] as Val;
    const ok =
      type === "bool"
        ? typeof v === "boolean"
        : type === "string"
          ? typeof v === "string"
          : type === "[]int64"
            ? Array.isArray(v) && v.every((x) => typeof x === "bigint")
            : typeof v === "bigint";
    if (!ok) throw new Error(`fact ${name}: expected ${type}`);
    f[name] = v;
  });
  const facts = f as unknown as Facts;
  if (facts.recentAt.length !== facts.recentAmount.length) throw new Error("window lists differ in length");
  if (!MODE_RE.test(facts.mode)) throw new Error("unexpected approval mode");
  return facts;
}

// ---------- query 2: the 12 checks, from the policy package ----------

export interface CheckOutcome {
  code: string;
  reason: string; // "" when it passed
  max: bigint;
  left: bigint;
}

const int = (n: bigint) => {
  if (n > INT64_MAX || n < INT64_MIN) throw new Error("value outside int64");
  return n.toString();
};

/** The policy expression (after "<policy>.") for Explain and NeedsApproval. */
export function explainExpr(f: Facts, amount: bigint, now: bigint): string {
  if (!MODE_RE.test(f.mode)) throw new Error("unexpected approval mode");
  const spends = f.recentAt
    .map((at, k) => `{At: ${int(at)}, Amount: ${int(f.recentAmount[k] ?? 0n)}}`)
    .join(", ");
  const r = [
    `Now: ${int(now)}`,
    `Amount: ${int(amount)}`,
    `JobActive: ${f.active}`,
    `ExpiresAt: ${int(f.expiresAt)}`,
    `AgentKnown: ${f.agentKnown}`,
    `AgentRevoked: ${f.agentRevoked}`,
    `Agent: Limit{Max: ${int(f.agentMax)}, Used: ${int(f.agentUsed)}}`,
    `PayeeAllowed: ${f.payeeAllowed}`,
    `PerTxCap: ${int(f.perTxCap)}`,
    `HasCategory: ${f.hasCategory}`,
    `Category: Limit{Max: ${int(f.categoryMax)}, Used: ${int(f.categoryUsed)}}`,
    `Budget: Limit{Max: ${int(f.budget)}, Used: ${int(f.budgetUsed)}}`,
    `Deposited: ${int(f.deposited)}`,
    `Window: WindowFor(Params{WindowMax: ${int(f.windowMax)}, WindowSecs: ${int(f.windowSecs)}, WindowCount: ${int(f.windowCount)}}, Prune([]Spend{${spends}}, ${int(f.windowSecs)}, ${int(now)}))`,
  ].join(", ");
  return [
    "func() (codes []string, reasons []string, maxes []int64, lefts []int64, hold bool) {",
    `r := Request{${r}};`,
    "for _, x := range Explain(r) { codes = append(codes, x.Code); reasons = append(reasons, x.Decision.Reason); maxes = append(maxes, x.Decision.Max); lefts = append(lefts, x.Decision.Left) };",
    `hold = NeedsApproval("${f.mode}", ${int(f.threshold)}, ${int(amount)}); return }()`,
  ].join(" ");
}

export function parseExplain(out: string): { checks: CheckOutcome[]; hold: boolean } {
  const [codes, reasons, maxes, lefts, hold] = parseValues(out);
  const strs = (v: Val | undefined) =>
    Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null;
  const ints = (v: Val | undefined) =>
    Array.isArray(v) && v.every((x) => typeof x === "bigint") ? (v as bigint[]) : null;
  // A nil slice prints as nil, not as an empty slice; Explain always returns 12.
  const c = strs(codes);
  const r = strs(reasons);
  const m = ints(maxes);
  const l = ints(lefts);
  if (!c || !r || !m || !l || typeof hold !== "boolean" || c.length !== 12 || r.length !== 12) {
    throw new Error("unexpected Explain output");
  }
  return {
    checks: c.map((code, k) => ({ code, reason: r[k] ?? "", max: m[k] ?? 0n, left: l[k] ?? 0n })),
    hold,
  };
}

// ---------- the verdict: Pay's steps, in Pay's order ----------

export type LabOutcome = "NO_JOB" | "REPLAY" | "DENIED" | "PENDING_APPROVAL" | "PAID";

export interface Verdict {
  outcome: LabOutcome;
  reason: string;
  /** For a refusal: kept on the job's page, or only in the transaction's events. */
  stored: boolean;
  /** One sentence on which step of Pay decided it. */
  why: string;
  checks: CheckOutcome[];
  /** Approve signed by this agent would panic: it is not an approver. */
  agentCanApprove: boolean;
}

export function decide(f: Facts, x: { checks: CheckOutcome[]; hold: boolean } | null, i: LabInput): Verdict {
  const base = { checks: x?.checks ?? [], agentCanApprove: f.agentIsApprover };
  if (!f.found) {
    return {
      ...base,
      outcome: "NO_JOB",
      reason: "",
      stored: false,
      why: `There is no job ${i.job}: Pay panics and nothing is recorded.`,
    };
  }
  if (i.op && f.opFound) {
    return {
      ...base,
      outcome: "REPLAY",
      reason: f.opReason,
      stored: true,
      why: `This agent already used op "${i.op}": Pay returns the stored ${f.opState}${f.opReason ? ` (${f.opReason})` : ""} before any check runs, and moves nothing.`,
    };
  }
  if (!x) throw new Error("checks missing");
  const failed = x.checks.find((c) => c.reason !== "");
  const full = f.seq >= f.capDecisions;
  if (failed) {
    const eventOnly = !f.agentKnown || f.agentRevoked || full || !f.refusalRoom;
    return {
      ...base,
      outcome: "DENIED",
      reason: failed.reason,
      stored: !eventOnly,
      why: eventOnly
        ? "Refused. A stranger or revoked agent gets no stored record, so it can't grow the job: the refusal is only in the transaction's events."
        : "Refused at the first failing check. The refusal is stored on the job's page with its limit and what was left.",
    };
  }
  if (x.hold && f.pending >= f.capPending) {
    return {
      ...base,
      outcome: "DENIED",
      reason: "TOO_MANY_PENDING",
      stored: !full,
      why: `Every check passes, but ${f.capPending} payments already wait for approval.`,
    };
  }
  if (full) {
    return {
      ...base,
      outcome: "DENIED",
      reason: "HISTORY_FULL",
      stored: false,
      why: "Every check passes, but the job has stored all the decisions it may.",
    };
  }
  if (x.hold) {
    return {
      ...base,
      outcome: "PENDING_APPROVAL",
      reason: "",
      stored: true,
      why: "Every check passes; the job's approval rule holds it, and the amount is reserved until an approver decides.",
    };
  }
  return {
    ...base,
    outcome: "PAID",
    reason: "",
    stored: true,
    why: "Every check passes: a real Pay with these values would move the coins now.",
  };
}

export interface LabRun {
  verdict: Verdict;
  facts: Facts;
  height: number;
  time: string;
}

export interface LabOptions {
  rpc?: Rpc;
  realm?: string;
  policy?: string;
}

/** Runs both queries against the live chain (Onyx unless told otherwise). Reads only; nothing is signed. */
export async function runLab(input: LabInput, opts: LabOptions = {}): Promise<LabRun> {
  const rpc = opts.rpc ?? new Rpc({ url: ONYX.rpc });
  const realm = opts.realm ?? ONYX.realm;
  const policy = opts.policy ?? ONYX.policy;
  const block = await rpc.latestBlock();
  const now = BigInt(Math.floor(Date.parse(block.time) / 1000));
  if (now <= 0n) throw new Error("status: no block time");
  const facts = parseFacts(await rpc.query("vm/qeval", `${realm}.${factsExpr(input)}`));
  const replay = input.op !== "" && facts.opFound;
  const x =
    facts.found && !replay
      ? parseExplain(await rpc.query("vm/qeval", `${policy}.${explainExpr(facts, input.amount, now)}`))
      : null;
  return { verdict: decide(facts, x, input), facts, height: block.height, time: block.time };
}
