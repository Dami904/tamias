import { adviceFor } from "tamias-client";
import { CHECKS, afterChecks, checkResults } from "tamias-client";
import type { Decision } from "tamias-client";
import { realmVersion } from "../config";
import { Mark } from "./art";
import { Addr, StateStamp } from "./bits";
import { gnot, when } from "./format";

/** One decision as a printed document: header, line items, the 12 checks, a stamp. */
export function Receipt({ d }: { d: Decision }) {
  const results = checkResults(d.state, d.reason);
  return (
    <article className="doc">
      <header className="doc-head">
        <div>
          <h3>
            Decision
            <br />
            receipt
          </h3>
          <p className="doc-ref num">
            J{d.jobId}-№{d.seq} · BLOCK {d.block.toLocaleString("en-US")}
          </p>
        </div>
        <div className="doc-bill">
          <Mark className="doc-mark" />
          <span>Issued by</span>
          <b>Tamias realm {realmVersion()}</b>
          <span>{when(d.time)}</span>
        </div>
      </header>
      <dl className="doc-grid">
        <div>
          <dt>Agent</dt>
          <dd>
            <Addr a={d.agent} link />
          </dd>
        </div>
        <div>
          <dt>Payee</dt>
          <dd>
            <Addr a={d.payee} />
          </dd>
        </div>
        <div>
          <dt>Op id</dt>
          <dd>
            <code>{d.op}</code>
          </dd>
        </div>
      </dl>
      <table className="doc-lines">
        <thead>
          <tr>
            <th>Description</th>
            <th>Category</th>
            <th className="r">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{d.memo || "Payment request"}</td>
            <td>{d.category || "—"}</td>
            <td className="r num">{gnot(d.amount)}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>Total asked, GNOT</td>
            <td className="r num big">{gnot(d.amount)}</td>
          </tr>
        </tfoot>
      </table>
      <div className="doc-checks">
        <p className="doc-label">Policy check · rules v{d.rulesVersion}</p>
        <ol>
          {CHECKS.map((c, i) => {
            const r = results[i];
            return (
              <li key={c.code} className={`is-${r}`}>
                <span className="num">{String(i + 1).padStart(2, "0")}</span>
                <span>{c.means}</span>
                <b>{r === "passed" ? "PASS" : r === "failed" ? "FAIL" : "—"}</b>
              </li>
            );
          })}
        </ol>
        {d.limit !== undefined && (
          <p className="doc-limit">
            Limit <b className="num">{gnot(d.limit)}</b> · left under it{" "}
            <b className="num">{gnot(d.left ?? 0n)}</b> · asked <b className="num">{gnot(d.amount)}</b>
          </p>
        )}
      </div>
      <footer className="doc-foot">
        <div className="doc-verdict">
          <p>{afterChecks(d.state, d.reason, d.decidedBy)}</p>
          {d.reason && <code className="doc-reason">{d.reason}</code>}
        </div>
        <div className="doc-stamp">
          <StateStamp state={d.state} />
        </div>
        <NextStep state={d.state} reason={d.reason} />
      </footer>
    </article>
  );
}

const WAITS = {
  nobody: "",
  agent: "the agent",
  owner: "the owner",
  approver: "an approver",
  time: "the rate window",
} as const;

/** What the agent (or the owner) should do next, from chain/advice.ts. */
function NextStep({ state, reason }: { state: string; reason: string }) {
  const a = adviceFor(state, reason);
  return (
    <p className="doc-next">
      <span className={a.retryable ? "chip chip-warn" : "chip"}>
        {a.retryable ? "retryable" : "not retryable"}
      </span>
      {WAITS[a.waitsOn] && <span className="doc-wait">waits on {WAITS[a.waitsOn]}</span>}
      <span>{a.nextAction}</span>
    </p>
  );
}
