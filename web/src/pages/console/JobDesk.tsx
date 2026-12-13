import { type FormEvent, useEffect, useState } from "react";
import { checkResults } from "tamias-client";
import { type Decision, type DecisionRow, type Job, shortAddr } from "tamias-client";
import { ADDR_RE, tamias } from "../../chain/tamias";
import { gnowebUrl } from "../../config";
import { Receipt } from "../../ui/Receipt";
import { EMPTY_AGENT, agentArgs } from "../../ui/agentform";
import { Addr, CheckStrip, Chip, ErrorBox, Meter, OUTCOME_LABEL, Skeleton } from "../../ui/bits";
import { gnot, stamp } from "../../ui/format";
import { useLoad } from "../../ui/hooks";
import { href } from "../../ui/route";
import { useWallet } from "../../ui/wallet";
import { NotFoundBody } from "../NotFound";
import { AuditLog } from "./Desk";
import { Shell } from "./Shell";

type Filter = "all" | "refused" | "held" | "paid";

export function JobDesk({ id, seq }: { id: number; seq: number | null }) {
  const [state, retry] = useLoad(`job/${id}`, () => tamias.job(id));
  const job = state.status === "ok" ? state.data : null;
  const selected = seq ?? job?.decisions[0]?.seq ?? null;
  const [doc, retryDoc] = useLoad(`job/${id}/pay/${selected}`, () =>
    selected ? tamias.decision(id, selected) : Promise.resolve(null),
  );
  const refresh = () => {
    retry();
    retryDoc();
  };
  const [filter, setFilter] = useState<Filter>("all");
  const { tx } = useWallet();
  // After a call is broadcast, read the job again once it has had time to land.
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh once per finished call, not per render
  useEffect(() => {
    if (tx.status !== "done") return;
    const t = setTimeout(refresh, 6000);
    return () => clearTimeout(t);
  }, [tx]);

  if (state.status === "loading")
    return (
      <Shell tab="job" title={`Job ${id}`}>
        <Skeleton lines={8} />
      </Shell>
    );
  if (state.status === "error")
    return (
      <Shell tab="job" title={`Job ${id}`}>
        <ErrorBox error={state.error} retry={retry} />
      </Shell>
    );
  if (!job)
    return (
      <Shell tab="job" title={`Job ${id}`}>
        <NotFoundBody what={`Job ${id}`} />
      </Shell>
    );

  const rows = job.decisions.filter((d) => filter === "all" || d.outcome === filter);
  const held = job.decisions.filter((d) => d.outcome === "held").length;
  return (
    <Shell
      tab="job"
      title={job.title}
      chips={
        <>
          <span className="tag-box num">JOB-{String(job.id).padStart(4, "0")}</span>
          <span className={`tag-box ${job.status === "active" ? "tag-ok" : "tag-warn"}`}>
            {job.status.toUpperCase()}
          </span>
          {held > 0 && <span className="tag-box tag-red">{held} HELD</span>}
        </>
      }
      actions={
        <a className="btn" href={gnowebUrl(`job/${job.id}`)} target="_blank" rel="noreferrer">
          gnoweb ↗
        </a>
      }
    >
      <div className="panes">
        <section className="queue" aria-label="Decisions">
          <div className="filters" role="tablist">
            {(["all", "refused", "held", "paid"] as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                className={filter === f ? "on" : ""}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
          {rows.length === 0 && <p className="muted pad">Nothing here.</p>}
          {rows.map((d) => (
            <QueueCard key={d.seq} job={job} d={d} on={d.seq === selected} />
          ))}
        </section>
        <section className="docpane" aria-label="Selected decision">
          {doc.status === "loading" && (
            <div className="doc">
              <Skeleton lines={10} />
            </div>
          )}
          {doc.status === "error" && <ErrorBox error={doc.error} retry={retryDoc} />}
          {doc.status === "ok" && doc.data && <Receipt d={doc.data} />}
          {doc.status === "ok" && !doc.data && <p className="muted pad">No decision selected.</p>}
        </section>
        <aside className="rail" aria-label="Actions">
          {doc.status === "ok" && doc.data && <Decide d={doc.data} />}
          <JobFacts job={job} />
          <OwnerDesk job={job} />
        </aside>
      </div>
    </Shell>
  );
}

/** One line per decision: number and outcome, who, how much. The detail lives in the receipt. */
function QueueCard({ job, d, on }: { job: Job; d: DecisionRow; on: boolean }) {
  // The decision list carries a shortened address; the agent table has the owner's label for it.
  const seat = job.agents.find((a) => a.address === d.agent || shortAddr(a.address) === d.agent);
  return (
    <a
      className={`qrow q-${d.outcome}${on ? " is-on" : ""}`}
      href={href.decision(job.id, d.seq)}
      aria-current={on || undefined}
    >
      <span className="qrow-n num">№{String(d.seq).padStart(3, "0")}</span>
      <span className="qrow-who">
        {seat?.label ? <b>{seat.label}</b> : <code>{d.agent}</code>}
        <small>
          {d.outcome === "refused" && d.reason ? d.reason : OUTCOME_LABEL[d.outcome]}
          {d.time ? <time dateTime={new Date(d.time * 1000).toISOString()}> · {stamp(d.time)}</time> : null}
        </small>
      </span>
      <span className="qrow-amt num">
        <span className="qrow-gnot">{gnot(d.amount)}</span>
      </span>
    </a>
  );
}

/** Approve / Reject for a held payment, signed in Adena. */
function Decide({ d }: { d: Decision }) {
  const w = useWallet();
  const held = d.state === "PENDING_APPROVAL";
  const busy = w.tx.status === "busy";
  return (
    <section className="decide">
      <p className="rail-label">Decide</p>
      {held ? (
        <>
          <div className="decide-btns">
            <button
              type="button"
              className="stampbtn sb-ok"
              disabled={busy}
              onClick={() => void w.run(`approve №${d.seq}`, "Approve", [String(d.jobId), d.agent, d.op])}
            >
              <b>✓</b> Approve
            </button>
            <button
              type="button"
              className="stampbtn sb-no"
              disabled={busy}
              onClick={() => void w.run(`reject №${d.seq}`, "Reject", [String(d.jobId), d.agent, d.op])}
            >
              <b>✕</b> Reject
            </button>
          </div>
          <p className="fine">
            Approving runs the checks again at that moment. Only the owner or a listed approver can sign it.
            {!w.address && " Connect Adena first."}
          </p>
        </>
      ) : (
        <p className="decided">
          Settled: <b>{d.state.replaceAll("_", " ")}</b>. A stored decision can't be changed, only read.
        </p>
      )}
      <a className="btn btn-block" href={href.verify({ job: String(d.jobId), agent: d.agent, op: d.op })}>
        Verify this receipt
      </a>
    </section>
  );
}

function JobFacts({ job }: { job: Job }) {
  const free = job.deposited - job.spent - job.held - job.refunded;
  return (
    <section className="box facts-box">
      <p className="rail-label">Money</p>
      <Meter used={job.spent} held={job.held} whole={job.deposited} label="Deposit spent and held" />
      <dl className="mini-dl">
        <div>
          <dt>Deposited</dt>
          <dd className="num">{gnot(job.deposited)}</dd>
        </div>
        <div>
          <dt>Spent</dt>
          <dd className="num">{gnot(job.spent)}</dd>
        </div>
        <div>
          <dt>Held</dt>
          <dd className="num">{gnot(job.held)}</dd>
        </div>
        <div>
          <dt>Free</dt>
          <dd className="num">{gnot(free)}</dd>
        </div>
      </dl>
      <p className="rail-label">Rules · v{job.rulesVersion}</p>
      <ul className="rules">
        <li>budget {gnot(job.budget)} GNOT</li>
        {job.rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p className="rail-label">Agents</p>
      <ul className="people">
        {job.agents.map((a) => (
          <li key={a.address}>
            <a href={href.agent(a.address)}>
              <b>{a.label || "agent"}</b> <Addr a={a.address} />
            </a>
            <Meter used={a.used} whole={a.limit} label={`${a.label} limit used`} />
            <span className="fine">
              {gnot(a.used)} / {gnot(a.limit)} {a.note && `· ${a.note}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="rail-label">Payees</p>
      <ul className="people">
        {job.payees.map((p) => (
          <li key={p.address}>
            <b>{p.label}</b> <Addr a={p.address} /> <Chip>{p.category}</Chip>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Owner actions. Each one is a single realm call, shown in Adena before it is signed. */
function OwnerDesk({ job }: { job: Job }) {
  const w = useWallet();
  const [fund, setFund] = useState("");
  const [agent, setAgent] = useState(EMPTY_AGENT);
  const [payee, setPayee] = useState({ addr: "", category: "", label: "" });
  const [err, setErr] = useState("");
  const busy = w.tx.status === "busy";
  const toUgnot = (s: string): bigint | null => {
    if (!/^\d{1,9}(\.\d{1,6})?$/.test(s.trim())) return null;
    const [i = "0", f = ""] = s.trim().split(".");
    const v = BigInt(i) * 1_000_000n + BigInt(f.padEnd(6, "0"));
    return v > 0n ? v : null;
  };
  const go = (fn: () => Promise<boolean> | null) => (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    const p = fn();
    if (!p) setErr("Check the values: amounts in GNOT, addresses as g1….");
  };
  const open = job.status !== "closed";
  return (
    <details className="box owner">
      <summary>
        <span className="rail-label">Owner desk</span>
        <span className="fine">fund · pause · agents · payees · close</span>
      </summary>
      {!w.address && <p className="fine">Connect Adena as the job's owner to use these.</p>}
      <form
        onSubmit={go(() => {
          const v = toUgnot(fund);
          return v ? w.run(`fund job ${job.id} with ${gnot(v)} GNOT`, "Fund", [String(job.id)], v) : null;
        })}
      >
        <label>
          Fund (GNOT)
          <input
            value={fund}
            onChange={(e) => setFund(e.target.value)}
            inputMode="decimal"
            placeholder="e.g. 1"
          />
        </label>
        <button className="btn" type="submit" disabled={busy || !open}>
          Fund
        </button>
      </form>
      <form
        onSubmit={go(() => {
          const args = agentArgs(String(job.id), agent);
          return args ? w.run(`add agent ${agent.label}`, "AddAgent", args) : null;
        })}
      >
        <label>
          Agent address
          <input
            value={agent.addr}
            placeholder="g1…"
            spellCheck={false}
            onChange={(e) => setAgent({ ...agent, addr: e.target.value })}
          />
        </label>
        <div className="two">
          <label>
            Limit (GNOT)
            <input
              value={agent.limit}
              onChange={(e) => setAgent({ ...agent, limit: e.target.value })}
              inputMode="decimal"
              placeholder="e.g. 0.5"
            />
          </label>
          <label>
            Label
            <input
              value={agent.label}
              onChange={(e) => setAgent({ ...agent, label: e.target.value })}
              placeholder="e.g. researcher"
            />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={agent.canDelegate}
            onChange={(e) => setAgent({ ...agent, canDelegate: e.target.checked })}
          />
          May hand part of its limit to helpers
        </label>
        <button className="btn" type="submit" disabled={busy || !open}>
          Add agent
        </button>
      </form>
      <form
        onSubmit={go(() =>
          ADDR_RE.test(payee.addr.trim()) && payee.category.trim() && payee.label.trim()
            ? w.run(`add payee ${payee.label}`, "AddPayee", [
                String(job.id),
                payee.addr.trim(),
                payee.category.trim(),
                payee.label.trim(),
              ])
            : null,
        )}
      >
        <label>
          Payee address
          <input
            value={payee.addr}
            placeholder="g1…"
            spellCheck={false}
            onChange={(e) => setPayee({ ...payee, addr: e.target.value })}
          />
        </label>
        <div className="two">
          <label>
            Category
            <input
              value={payee.category}
              onChange={(e) => setPayee({ ...payee, category: e.target.value })}
              placeholder="e.g. shop"
            />
          </label>
          <label>
            Label
            <input
              value={payee.label}
              onChange={(e) => setPayee({ ...payee, label: e.target.value })}
              placeholder="e.g. Tavern Shop"
            />
          </label>
        </div>
        <button className="btn" type="submit" disabled={busy || !open}>
          Add payee
        </button>
      </form>
      {err && <p className="form-err">{err}</p>}
      <div className="danger">
        {job.status === "paused" ? (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void w.run(`resume job ${job.id}`, "Resume", [String(job.id)])}
          >
            Resume
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            disabled={busy || !open}
            onClick={() => void w.run(`pause job ${job.id}`, "Pause", [String(job.id)])}
          >
            Pause
          </button>
        )}
        <button
          type="button"
          className="btn btn-red"
          disabled={busy || !open}
          onClick={() => {
            if (
              window.confirm(
                `Close job ${job.id}? Unspent GNOT goes back to the owner and the job can't reopen.`,
              )
            ) {
              void w.run(`close job ${job.id}`, "Close", [String(job.id)]);
            }
          }}
        >
          Close & refund
        </button>
      </div>
    </details>
  );
}
