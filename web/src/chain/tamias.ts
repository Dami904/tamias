import { REALM, RPC_URL } from "../config";
import {
  type AgentRow,
  type Decision,
  type DecisionRow,
  type Home,
  type Job,
  isNotFound,
  parseDecision,
  parseEval,
  parseHome,
  parseJob,
  shortAddr,
} from "./pages";
import { Rpc, RpcError } from "./rpc";

// The same rule the realm applies to op ids (guard.gno mustName), and the
// shape of a gno.land address. Inputs are checked before they are put into a
// qeval expression.
export const OP_RE = /^[A-Za-z0-9._:-]{1,64}$/;
export const ADDR_RE = /^g1[02-9ac-hj-np-z]{38}$/;

export interface Receipt {
  state: string; // "" when there is no such payment
  payee: string;
  amount: bigint;
}

export interface AgentView {
  address: string;
  jobs: { job: Job; row: AgentRow }[];
  decisions: (DecisionRow & { jobId: number })[];
}

export interface FeedItem extends DecisionRow {
  jobId: number;
}

export class Tamias {
  constructor(
    private readonly rpc: Rpc = new Rpc({ url: RPC_URL }),
    readonly realm: string = REALM,
  ) {}

  private render(path: string): Promise<string> {
    return this.rpc.query("vm/qrender", `${this.realm}:${path}`);
  }

  private async eval(expr: string): Promise<(string | bigint)[]> {
    const out = await this.rpc.query("vm/qeval", `${this.realm}.${expr}`);
    try {
      return parseEval(out);
    } catch (e) {
      throw new RpcError("parse", String(e));
    }
  }

  async home(): Promise<Home> {
    return parseHome(await this.render(""));
  }

  async job(id: number): Promise<Job | null> {
    const md = await this.render(`job/${id}`);
    return isNotFound(md) ? null : parseJob(md);
  }

  async decision(jobId: number, seq: number): Promise<Decision | null> {
    const md = await this.render(`job/${jobId}/pay/${seq}`);
    return isNotFound(md) ? null : parseDecision(md);
  }

  async receipt(jobId: number, agent: string, op: string): Promise<Receipt> {
    if (!Number.isSafeInteger(jobId) || jobId < 1) throw new RangeError("job must be a positive number");
    if (!ADDR_RE.test(agent)) throw new RangeError("agent must be a g1… address");
    if (!OP_RE.test(op)) throw new RangeError("op may only use letters, digits and . _ : - (1-64)");
    const [state, payee, amount] = await this.eval(`Receipt(${jobId}, "${agent}", "${op}")`);
    return {
      state: typeof state === "string" ? state : "",
      payee: typeof payee === "string" ? payee : "",
      amount: typeof amount === "bigint" ? amount : 0n,
    };
  }

  async latestBlock() {
    return this.rpc.latestBlock();
  }

  /** Every job page, newest first (the home page lists newest first). */
  async jobs(home: Home): Promise<Job[]> {
    const pages = await Promise.all(home.jobs.slice(0, 50).map((j) => this.job(j.id)));
    return pages.filter((j): j is Job => j !== null);
  }

  /** The latest decisions across jobs, newest job first. */
  feed(jobs: Job[]): FeedItem[] {
    return jobs.flatMap((j) => j.decisions.map((d) => ({ ...d, jobId: j.id })));
  }

  /**
   * One agent's record, gathered from the job pages: its row in each job,
   * and its decisions among each job's latest 20 (decision rows show
   * shortened addresses, matched the same way the realm shortens them).
   */
  agent(address: string, jobs: Job[]): AgentView {
    const short = shortAddr(address);
    const view: AgentView = { address, jobs: [], decisions: [] };
    for (const job of jobs) {
      const row = job.agents.find((a) => a.address === address);
      if (!row) continue;
      view.jobs.push({ job, row });
      for (const d of job.decisions) if (d.agent === short) view.decisions.push({ ...d, jobId: job.id });
    }
    return view;
  }
}

export const tamias = new Tamias();
