import { ErrorBox, Skeleton } from "../../ui/bits";
import { gnot, stamp } from "../../ui/format";
import { useLoad } from "../../ui/hooks";
import { href } from "../../ui/route";
import { useWallet } from "../../ui/wallet";
import { Shell, loadHeld } from "./Shell";

/** Every payment waiting for a person, across the jobs this visitor may see. */
export function Inbox() {
  const w = useWallet();
  const [state, retry] = useLoad(`inbox/${w.address ?? "demo"}`, () => loadHeld(w.address));
  return (
    <Shell
      tab="inbox"
      title="Approver inbox"
      chips={
        state.status === "ok" &&
        w.address && <span className="tag-box">{state.data.held.length} PENDING</span>
      }
    >
      {state.status === "loading" && <Skeleton lines={5} />}
      {state.status === "error" && <ErrorBox error={state.error} retry={retry} />}
      {state.status === "ok" && !w.address && (
        <div className="box empty-box">
          <p className="empty-big">Your approvals.</p>
          <p>
            Payments that wait for you appear here: the ones in jobs your address owns. Connect Adena to see
            them. Nobody else's approvals are shown.
          </p>
          <button type="button" className="btn btn-ink" onClick={() => void w.connect()}>
            Connect Adena
          </button>
        </div>
      )}
      {state.status === "ok" &&
        w.address &&
        (state.data.held.length === 0 ? (
          <div className="box empty-box">
            <p className="empty-big">Inbox zero.</p>
            <p>
              No payment is waiting for approval right now. When a job's rules say "ask above X", payments
              over it land here, with the amount reserved, until someone approves or rejects them, or they
              expire.
            </p>
            <a className="btn btn-ink" href={href.desk()}>
              Back to the desk
            </a>
          </div>
        ) : (
          <section className="jobcards">
            {state.data.held.map((d) => (
              <a key={`${d.jobId}-${d.seq}`} className="box jobcard" href={href.decision(d.jobId, d.seq)}>
                <span className="tab-tag tab-held num">
                  ◷ J{d.jobId}·№{d.seq}
                </span>
                <div className="jobcard-top">
                  <h3>
                    <code>{d.agent}</code> → <code>{d.payee}</code>
                  </h3>
                  <p className="jobcard-amt num">{gnot(d.amount)}</p>
                </div>
                <p className="fine">
                  {d.time ? `Asked ${stamp(d.time)} UTC. ` : ""}Reserved, waiting for an approver. Open it to
                  approve or reject.
                </p>
              </a>
            ))}
          </section>
        ))}
    </Shell>
  );
}
