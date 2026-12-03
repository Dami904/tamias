import type { DecisionRow } from "../chain/pages";
import { OutcomeTag } from "./components";
import { gnot } from "./format";
import { href } from "./route";

/** Ledger rows of decisions, each a link to its page. */
export function DecisionList({ rows }: { rows: (DecisionRow & { jobId: number })[] }) {
  if (rows.length === 0) return <p className="muted">No decisions yet.</p>;
  return (
    <ol className="ledger">
      {rows.map((d) => (
        <li key={`${d.jobId}-${d.seq}`}>
          <a className={`ledger-row row-${d.outcome}`} href={href.decision(d.jobId, d.seq)}>
            <span className="ledger-id">
              <span className="muted">J{d.jobId}</span> #{d.seq}
            </span>
            <OutcomeTag o={d.outcome} />
            <span className="ledger-who">
              <code>{d.agent}</code> <span className="arrow">→</span> <code>{d.payee}</code>
            </span>
            <span className="ledger-reason">{d.reason ? <code>{d.reason}</code> : null}</span>
            <span className="ledger-amt num">{gnot(d.amount)}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}
