import { tamias } from "../chain/tamias";
import { gnowebUrl } from "../config";
import { DecisionList } from "../ui/DecisionList";
import { Addr, ErrorBox, Gnot, Meter, SectionHead, Skeleton } from "../ui/components";
import { gnot } from "../ui/format";
import { useLoad } from "../ui/hooks";
import { href } from "../ui/route";
import { NotFound } from "./NotFound";

export function JobPage({ id }: { id: number }) {
  const [state, retry] = useLoad(`job/${id}`, () => tamias.job(id));
  if (state.status === "loading") return <Skeleton lines={6} />;
  if (state.status === "error") return <ErrorBox error={state.error} retry={retry} />;
  const j = state.data;
  if (!j) return <NotFound what={`Job ${id}`} />;
  const left = j.deposited - j.spent - j.held - j.refunded;
  return (
    <>
      <nav className="crumbs">
        <a href={href.home()}>Overview</a> <span>/</span> Job {j.id}
      </nav>
      <header className="page-head">
        <span className="kicker">
          Job {j.id} · rules v{j.rulesVersion}
        </span>
        <h1 className="display-sm">{j.title}</h1>
        <p className="muted">
          Owner <Addr a={j.owner} /> · <span className={`pill pill-${j.status}`}>{j.status}</span>
        </p>
      </header>
      <section className="bento">
        <article className="card card-ink span-2">
          <span className="kicker">Deposit</span>
          <p className="big">
            <Gnot u={j.deposited} />
          </p>
          <Meter used={j.spent} held={j.held} whole={j.deposited} label="Deposit spent and held" />
          <dl className="money">
            <div>
              <dt>Spent</dt>
              <dd className="num">{gnot(j.spent)}</dd>
            </div>
            <div>
              <dt>Held for approval</dt>
              <dd className="num">{gnot(j.held)}</dd>
            </div>
            <div>
              <dt>Refunded</dt>
              <dd className="num">{gnot(j.refunded)}</dd>
            </div>
            <div>
              <dt>Free</dt>
              <dd className="num">{gnot(left)}</dd>
            </div>
          </dl>
        </article>
        <article className="card">
          <span className="kicker">Budget</span>
          <p className="big">
            <Gnot u={j.budget} unit={false} />
            <span className="unit"> GNOT</span>
          </p>
          <Meter used={j.spent} held={j.held} whole={j.budget} label="Budget used" />
          <p className="muted">{gnot(j.budget - j.spent - j.held)} GNOT left to spend</p>
        </article>
        <article className="card span-3">
          <span className="kicker">Rules</span>
          <ul className="chips">
            {j.rules.length ? j.rules.map((r) => <li key={r}>{r}</li>) : <li>No extra rules</li>}
          </ul>
        </article>
      </section>
      <section className="section">
        <SectionHead k="Agents" title="Who may spend, and how much." />
        <div className="grid-cards">
          {j.agents.map((a) => (
            <a key={a.address} className="card agent-card" href={href.agent(a.address)}>
              <div className="card-top">
                <strong>{a.label || "agent"}</strong>
                {a.note && <span className={`pill ${a.note === "revoked" ? "pill-bad" : ""}`}>{a.note}</span>}
              </div>
              <Addr a={a.address} />
              <Meter used={a.used} whole={a.limit} label={`${a.label} limit used`} />
              <p className="fine">
                {gnot(a.used)} of {gnot(a.limit)} GNOT used · {gnot(a.spent)} paid
              </p>
            </a>
          ))}
        </div>
      </section>
      <section className="section split">
        <div>
          <SectionHead k="Payees" title="Allowed to receive." />
          <ul className="plain">
            {j.payees.map((p) => (
              <li key={p.address}>
                <strong>{p.label}</strong> <Addr a={p.address} /> <span className="pill">{p.category}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <SectionHead k="Categories" title="Budgets per kind." />
          <ul className="plain">
            {j.categories.map((c) => (
              <li key={c.name}>
                <strong>{c.name}</strong>{" "}
                <span className="num">
                  {gnot(c.used)}
                  {c.budget !== null ? ` / ${gnot(c.budget)}` : ""} GNOT
                </span>
                {c.budget !== null && (
                  <Meter used={c.used} whole={c.budget} label={`${c.name} budget used`} />
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="section">
        <SectionHead k="Ledger" title="Latest decisions.">
          The realm's page lists the latest 20.{" "}
          <a className="link" href={gnowebUrl(`job/${j.id}`)} target="_blank" rel="noreferrer">
            Same page on gnoweb ↗
          </a>
        </SectionHead>
        <DecisionList rows={j.decisions.map((d) => ({ ...d, jobId: j.id }))} />
      </section>
    </>
  );
}
