import { afterChecks, checkResults } from "../chain/checks";
import { tamias } from "../chain/tamias";
import { gnowebUrl } from "../config";
import { Addr, CheckRail, ErrorBox, Gnot, SectionHead, Skeleton, StateTag } from "../ui/components";
import { gnot, when } from "../ui/format";
import { useLoad } from "../ui/hooks";
import { href } from "../ui/route";
import { NotFound } from "./NotFound";

export function DecisionPage({ job, seq }: { job: number; seq: number }) {
  const [state, retry] = useLoad(`job/${job}/pay/${seq}`, () => tamias.decision(job, seq));
  if (state.status === "loading") return <Skeleton lines={8} />;
  if (state.status === "error") return <ErrorBox error={state.error} retry={retry} />;
  const d = state.data;
  if (!d) return <NotFound what={`Decision #${seq} of job ${job}`} />;
  const results = checkResults(d.state, d.reason);
  const refused = d.state === "DENIED" || d.state === "REJECTED";
  const detail =
    d.limit !== undefined ? (
      <>
        limit <b className="num">{gnot(d.limit)}</b> GNOT, <b className="num">{gnot(d.left ?? 0n)}</b> left
        under it, asked <b className="num">{gnot(d.amount)}</b>
      </>
    ) : null;
  return (
    <>
      <nav className="crumbs">
        <a href={href.home()}>Overview</a> <span>/</span> <a href={href.job(d.jobId)}>Job {d.jobId}</a>{" "}
        <span>/</span> Decision #{d.seq}
      </nav>
      <header
        className={`verdict ${refused ? "verdict-deny" : d.state === "PAID" ? "verdict-paid" : "verdict-held"}`}
      >
        <div>
          <span className="kicker">
            Job {d.jobId} · decision #{d.seq} · block {d.block.toLocaleString("en-US")}
          </span>
          <h1 className="display-sm">
            <StateTag state={d.state} />
          </h1>
          <p className="verdict-amt">
            <Gnot u={d.amount} />
          </p>
          {d.reason && (
            <p className="verdict-reason">
              Reason <code>{d.reason}</code>
            </p>
          )}
        </div>
        <p className="verdict-then">{afterChecks(d.state, d.reason, d.decidedBy)}</p>
      </header>
      <section className="section split split-wide">
        <div>
          <SectionHead k="The checks" title="What ran, in order.">
            Worked out from the stored state and reason: the checks stop at the first failure, so the ones
            before it passed and the ones after it never ran.
          </SectionHead>
          <CheckRail results={results} detail={detail} />
        </div>
        <aside>
          <SectionHead k="The record" title="As stored on-chain." />
          <dl className="facts">
            <div>
              <dt>Op id</dt>
              <dd>
                <code>{d.op}</code>
              </dd>
            </div>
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
            {d.category !== undefined && (
              <div>
                <dt>Category</dt>
                <dd>{d.category}</dd>
              </div>
            )}
            {d.memo !== undefined && (
              <div>
                <dt>Memo</dt>
                <dd>{d.memo}</dd>
              </div>
            )}
            <div>
              <dt>Time</dt>
              <dd>{when(d.time)}</dd>
            </div>
            <div>
              <dt>Rules version</dt>
              <dd>v{d.rulesVersion}</dd>
            </div>
            {d.approveBefore !== undefined && (
              <div>
                <dt>Approve before</dt>
                <dd>{when(d.approveBefore)}</dd>
              </div>
            )}
            {d.decidedBy !== undefined && (
              <div>
                <dt>Decided by</dt>
                <dd>
                  <Addr a={d.decidedBy} />
                </dd>
              </div>
            )}
          </dl>
          <div className="actions">
            <a
              className="btn btn-solid"
              href={href.verify({ job: String(d.jobId), agent: d.agent, op: d.op })}
            >
              Check its receipt
            </a>
            <a
              className="btn"
              href={gnowebUrl(`job/${d.jobId}/pay/${d.seq}`)}
              target="_blank"
              rel="noreferrer"
            >
              On gnoweb ↗
            </a>
          </div>
        </aside>
      </section>
    </>
  );
}
