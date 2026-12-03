import { ADDR_RE, tamias } from "../chain/tamias";
import { DecisionList } from "../ui/DecisionList";
import { ErrorBox, Meter, SectionHead, Skeleton } from "../ui/components";
import { gnot } from "../ui/format";
import { useLoad } from "../ui/hooks";
import { href } from "../ui/route";
import { NotFound } from "./NotFound";

async function load(address: string) {
  const home = await tamias.home();
  return tamias.agent(address, await tamias.jobs(home));
}

export function AgentPage({ address }: { address: string }) {
  const valid = ADDR_RE.test(address);
  const [state, retry] = useLoad(`agent/${address}`, () => (valid ? load(address) : Promise.resolve(null)));
  if (!valid) return <NotFound what="That address" />;
  if (state.status === "loading") return <Skeleton lines={6} />;
  if (state.status === "error") return <ErrorBox error={state.error} retry={retry} />;
  const v = state.data;
  if (!v) return <NotFound what="That address" />;
  return (
    <>
      <nav className="crumbs">
        <a href={href.home()}>Overview</a> <span>/</span> Agent
      </nav>
      <header className="page-head">
        <span className="kicker">Agent</span>
        <h1 className="display-sm addr-title">
          <code>{v.address}</code>
        </h1>
        <p className="muted">
          A seat in {v.jobs.length === 1 ? "1 job" : `${v.jobs.length} jobs`}, gathered from the job pages.
        </p>
      </header>
      {v.jobs.length === 0 ? (
        <p className="muted">This address isn't an agent in any job the realm lists.</p>
      ) : (
        <section className="grid-cards">
          {v.jobs.map(({ job, row }) => (
            <a key={job.id} className="card agent-card" href={href.job(job.id)}>
              <div className="card-top">
                <span className="kicker">Job {job.id}</span>
                {row.note && (
                  <span className={`pill ${row.note === "revoked" ? "pill-bad" : ""}`}>{row.note}</span>
                )}
              </div>
              <strong>{row.label || job.title}</strong>
              <Meter used={row.used} whole={row.limit} label="Limit used" />
              <p className="fine">
                {gnot(row.used)} of {gnot(row.limit)} GNOT used · {gnot(row.spent)} paid
              </p>
            </a>
          ))}
        </section>
      )}
      <section className="section">
        <SectionHead k="Ledger" title="Its decisions.">
          Among each job's latest 20 decisions.
        </SectionHead>
        <DecisionList rows={v.decisions} />
      </section>
    </>
  );
}
