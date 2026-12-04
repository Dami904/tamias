import { ADDR_RE, tamias } from "../chain/tamias";
import { DEMO_JOB } from "../config";
import { Chip, ErrorBox, Meter, Skeleton } from "../ui/bits";
import { gnot } from "../ui/format";
import { useLoad } from "../ui/hooks";
import { href } from "../ui/route";
import { useWallet } from "../ui/wallet";
import { NotFoundBody } from "./NotFound";
import { AuditLog } from "./console/Desk";
import { Shell } from "./console/Shell";

/** The agent's record within the jobs this visitor may see. */
async function load(address: string, owner: string | null) {
  return tamias.agent(address, await tamias.visibleJobs(owner, DEMO_JOB));
}

export function AgentPage({ address }: { address: string }) {
  const valid = ADDR_RE.test(address);
  const w = useWallet();
  const [state, retry] = useLoad(`agent/${address}/${w.address ?? "demo"}`, () =>
    valid ? load(address, w.address) : Promise.resolve(null),
  );
  const title = <code className="addr-title">{address}</code>;
  if (!valid || (state.status === "ok" && !state.data))
    return (
      <Shell tab="agent" title="Agent">
        <NotFoundBody what="That address" />
      </Shell>
    );
  return (
    <Shell tab="agent" title={title} chips={<span className="tag-box">AGENT</span>}>
      {state.status === "loading" && <Skeleton lines={6} />}
      {state.status === "error" && <ErrorBox error={state.error} retry={retry} />}
      {state.status === "ok" && state.data && (
        <>
          <p className="narrative">
            This address has a seat in <b>{state.data.jobs.length}</b> job
            {state.data.jobs.length === 1 ? "" : "s"} and <b>{state.data.decisions.length}</b> decision
            {state.data.decisions.length === 1 ? "" : "s"} among their latest 20,{" "}
            {state.data.decisions.filter((d) => d.outcome === "refused").length} of them refused.
          </p>
          <section className="jobcards">
            {state.data.jobs.map(({ job, row }) => (
              <a key={job.id} className="box jobcard" href={href.job(job.id)}>
                <span className="tab-tag num">JOB-{String(job.id).padStart(4, "0")}</span>
                <div className="jobcard-top">
                  <h3>{row.label || job.title}</h3>
                  <p className="jobcard-amt num">
                    {gnot(row.used)}
                    <small> / {gnot(row.limit)}</small>
                  </p>
                </div>
                <Meter used={row.used} whole={row.limit} label="Limit used" />
                <div className="chips">
                  <Chip>{gnot(row.spent)} GNOT paid</Chip>
                  {row.note && <Chip tone={row.note === "revoked" ? "bad" : "plain"}>{row.note}</Chip>}
                </div>
              </a>
            ))}
          </section>
          <AuditLog
            jobs={state.data.jobs.map(({ job }) => ({
              ...job,
              decisions: job.decisions.filter((d) =>
                state.data?.decisions.some((x) => x.jobId === job.id && x.seq === d.seq),
              ),
            }))}
            title="This agent's decisions"
          />
        </>
      )}
    </Shell>
  );
}
