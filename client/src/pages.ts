import type { State } from "./checks.js";
import { codeText, gnotCell, linkText, parseGnot, tableAfter, unescapeMd } from "./markdown.js";

export type Outcome = "paid" | "refused" | "held" | "expired";

export interface JobSummary {
  id: number;
  title: string;
  owner: string; // shortened, as the home page shows it
  status: string;
  budget: bigint;
  spent: bigint;
  refusals: number;
}

export interface Totals {
  jobs: number;
  agents: number;
  decisions: number;
  refusals: number;
  paid: bigint;
}

export interface Home {
  balance: bigint;
  owed: bigint;
  totals: Totals;
  /** Listed only by realms before v5; v5's home page lists no jobs. */
  jobs: JobSummary[];
}

/** One owner's jobs, from the realm's owner/<address> page (v5). */
export interface OwnerJobs {
  owner: string;
  jobs: JobSummary[];
}

export interface AgentRow {
  address: string;
  label: string;
  limit: bigint;
  used: bigint;
  spent: bigint;
  note: string; // "", "revoked" or "helper of g1…"
}

export interface DecisionRow {
  seq: number;
  outcome: Outcome;
  agent: string; // shortened
  payee: string; // shortened
  amount: bigint;
  reason: string;
  /** Block time, unix seconds; null until known (v3 pages have no When column). */
  time: number | null;
}

export interface Job {
  id: number;
  title: string;
  owner: string;
  status: string;
  rulesVersion: number;
  budget: bigint;
  deposited: bigint;
  spent: bigint;
  held: bigint;
  refunded: bigint;
  rules: string[];
  agents: AgentRow[];
  payees: { address: string; label: string; category: string }[];
  categories: { name: string; budget: bigint | null; used: bigint }[];
  decisions: DecisionRow[];
}

export interface Decision {
  jobId: number;
  seq: number;
  state: State;
  op: string;
  agent: string;
  payee: string;
  amount: bigint;
  category?: string;
  memo?: string;
  reason: string;
  limit?: bigint;
  left?: bigint;
  block: number;
  time: number;
  rulesVersion: number;
  approveBefore?: number;
  decidedBy?: string;
}

/** The realm answers unknown paths with a "# Not found" page. */
export function isNotFound(md: string): boolean {
  return md.trimStart().startsWith("# Not found");
}

function int(s: string, what: string): number {
  const n = Number(s);
  if (!Number.isSafeInteger(n)) throw new Error(`bad ${what}: ${JSON.stringify(s)}`);
  return n;
}

export function parseHome(md: string): Home {
  const m = md.match(/Realm balance \*\*([^*]+)\*\*, owed to jobs \*\*([^*]+)\*\*/);
  if (!m) throw new Error("home page: no balance line");
  const jobs = tableAfter(md, "| Job |").map((r): JobSummary => {
    const [id = "", title = "", owner = "", status = "", budget = "", spent = "", refusals = ""] = r;
    return {
      id: int(linkText(id), "job id"),
      title: unescapeMd(title),
      owner: codeText(owner),
      status,
      budget: gnotCell(budget),
      spent: gnotCell(spent),
      refusals: int(refusals, "refusals"),
    };
  });
  const t = md.match(
    /\*\*(\d+)\*\* jobs · \*\*(\d+)\*\* agent seats · \*\*(\d+)\*\* decisions recorded \(\*\*(\d+)\*\* refused\) · \*\*([^*]+)\*\* paid to payees/,
  );
  const totals: Totals = t
    ? {
        jobs: int(t[1] ?? "", "jobs"),
        agents: int(t[2] ?? "", "agent seats"),
        decisions: int(t[3] ?? "", "decisions"),
        refusals: int(t[4] ?? "", "refusals"),
        paid: gnotCell(t[5] ?? ""),
      }
    : { jobs: 0, agents: 0, decisions: 0, refusals: 0, paid: 0n };
  return { balance: gnotCell(m[1] ?? ""), owed: gnotCell(m[2] ?? ""), totals, jobs };
}

export function parseOwner(md: string): OwnerJobs {
  const m = md.match(/^# Jobs of `(g1[a-z0-9]+)`/m);
  if (!m) throw new Error("owner page: no header");
  const owner = m[1] ?? "";
  const jobs = tableAfter(md, "| Job |").map((r): JobSummary => {
    const [id = "", title = "", status = "", budget = "", spent = "", refusals = ""] = r;
    return {
      id: int(linkText(id), "job id"),
      title: unescapeMd(title),
      owner,
      status,
      budget: gnotCell(budget),
      spent: gnotCell(spent),
      refusals: int(refusals, "refusals"),
    };
  });
  return { owner, jobs };
}

function outcomeOf(mark: string): Outcome {
  switch (mark.trim()) {
    case "✅":
      return "paid";
    case "⏳":
      return "held";
    case "⌛":
      return "expired";
    default:
      return "refused"; // ❌: a refusal, or a held payment rejected later
  }
}

export function parseJob(md: string): Job {
  const head = md.match(/^# Job (\d+): (.*)$/m);
  const owner = md.match(/^Owner `([^`]+)` · status \*\*([^*]+)\*\* · rules v(\d+)/m);
  if (!head || !owner) throw new Error("job page: no header");
  const money = tableAfter(md, "| Budget |")[0];
  if (!money) throw new Error("job page: no money table");
  const [budget = "", deposited = "", spent = "", held = "", refunded = ""] = money;
  const rulesLine = md.match(/^Rules: (.*)$/m)?.[1] ?? "";
  const agents = tableAfter(md, "## Agents").map(
    ([addr = "", label = "", limit = "", used = "", sp = "", note = ""]): AgentRow => ({
      address: codeText(addr),
      label: unescapeMd(label),
      limit: gnotCell(limit),
      used: gnotCell(used),
      spent: gnotCell(sp),
      note: unescapeMd(note),
    }),
  );
  const payees = tableAfter(md, "## Payees").map(([addr = "", label = "", category = ""]) => ({
    address: codeText(addr),
    label: unescapeMd(label),
    category: unescapeMd(category),
  }));
  const categories = tableAfter(md, "## Categories").map(([name = "", b = "", used = ""]) => ({
    name: unescapeMd(name),
    budget: parseGnot(b),
    used: gnotCell(used),
  }));
  const decisions = tableAfter(md, "## Latest decisions").map(
    ([seq = "", mark = "", agent = "", payee = "", amount = "", reason = "", when = ""]): DecisionRow => ({
      seq: int(linkText(seq), "decision"),
      outcome: outcomeOf(mark),
      agent,
      payee,
      amount: gnotCell(amount),
      reason,
      time: when.trim() ? int(when.trim(), "decision time") : null,
    }),
  );
  return {
    id: int(head[1] ?? "", "job id"),
    title: unescapeMd(head[2] ?? ""),
    owner: owner[1] ?? "",
    status: owner[2] ?? "",
    rulesVersion: int(owner[3] ?? "", "rules version"),
    budget: gnotCell(budget),
    deposited: gnotCell(deposited),
    spent: gnotCell(spent),
    held: gnotCell(held),
    refunded: gnotCell(refunded),
    rules: rulesLine ? rulesLine.split(" · ").map((s) => s.trim()) : [],
    agents,
    payees,
    categories,
    decisions,
  };
}

const STATES: readonly State[] = ["PAID", "DENIED", "PENDING_APPROVAL", "REJECTED", "EXPIRED"];

export function parseDecision(md: string): Decision {
  const head = md.match(/^# \S+ ([A-Z_]+)$/m);
  const ref = md.match(/\[Job (\d+)\]\(:job\/\d+\) · decision #(\d+)/);
  const state = head?.[1] as State | undefined;
  if (!state || !STATES.includes(state) || !ref) throw new Error("decision page: no header");
  const kv = new Map<string, string>();
  for (const [k = "", v = ""] of tableAfter(md, "| | |")) kv.set(k, v);
  const need = (k: string): string => {
    const v = kv.get(k);
    if (v === undefined) throw new Error(`decision page: no ${k}`);
    return v;
  };
  const d: Decision = {
    jobId: int(ref[1] ?? "", "job id"),
    seq: int(ref[2] ?? "", "decision"),
    state,
    op: unescapeMd(codeText(need("Op"))),
    agent: codeText(need("Agent")),
    payee: codeText(need("Payee")),
    amount: gnotCell(need("Amount")),
    reason: (kv.get("Reason") ?? "").replaceAll("*", ""),
    block: int(need("Block"), "block"),
    time: int(need("Time (unix)"), "time"),
    rulesVersion: int(need("Rules version"), "rules version"),
  };
  const opt = (k: string) => kv.get(k);
  const category = opt("Category");
  if (category !== undefined) d.category = unescapeMd(category);
  const memo = opt("Memo");
  if (memo !== undefined) d.memo = unescapeMd(memo);
  const limit = opt("Limit");
  if (limit !== undefined) d.limit = gnotCell(limit);
  const left = opt("Left under it");
  if (left !== undefined) d.left = gnotCell(left);
  const before = opt("Approve before (unix)");
  if (before !== undefined) d.approveBefore = int(before, "approve before");
  const by = opt("Decided by");
  if (by !== undefined) d.decidedBy = codeText(by);
  return d;
}

/** Lines like `("PAID" string)` or `(200000 int64)` from vm/qeval, as plain values. */
export function parseEval(out: string): (string | bigint)[] {
  return out
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => {
      const s = l.match(/^\((".*") [^\s()]+\)$/);
      if (s?.[1]) return JSON.parse(s[1]) as string;
      const n = l.match(/^\((-?\d+) u?int\d*\)$/);
      if (n?.[1]) return BigInt(n[1]);
      throw new Error(`unexpected eval output: ${JSON.stringify(l)}`);
    });
}

/** Shortens an address the way the realm's pages do. */
export function shortAddr(a: string): string {
  return a.length <= 14 ? a : `${a.slice(0, 8)}…${a.slice(-4)}`;
}
