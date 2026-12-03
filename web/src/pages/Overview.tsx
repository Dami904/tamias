import type { Home, Job, Outcome } from "../chain/pages";
import { tamias } from "../chain/tamias";
import { gnowebUrl } from "../config";
import { DecisionList } from "../ui/DecisionList";
import {
  CheckRail,
  Donut,
  ErrorBox,
  Gnot,
  Meter,
  Num,
  SectionHead,
  Skeleton,
  Ticker,
} from "../ui/components";
import { gnot, share } from "../ui/format";
import { useLoad } from "../ui/hooks";
import { href } from "../ui/route";

interface Data {
  home: Home;
  jobs: Job[];
  block: { height: number; time: string } | null;
}

async function load(): Promise<Data> {
  const [home, block] = await Promise.all([tamias.home(), tamias.latestBlock().catch(() => null)]);
  return { home, jobs: await tamias.jobs(home), block };
}

export function Overview() {
  const [state, retry] = useLoad("overview", load);
  return (
    <>
      <section className="hero">
        <p className="kicker">Live on the Onyx testnet · Gno.land</p>
        <h1 className="display">
          The agent asked.
          <br />
          <span className="accent">The rules</span> answered.
        </h1>
        <p className="hero-lede">
          Tamias is a realm that holds a job's GNOT and pays AI agents only within the rules its owner set:
          limits, payees, categories, a per-payment cap, a rate window and approvals. Every payment and every
          refusal, with its reason, is written on-chain. Everything below is read live from the chain.
        </p>
        <div className="hero-cta">
          <a className="btn btn-solid" href="#ledger">
            See the decisions
          </a>
          <a className="btn" href={href.verify()}>
            Verify a receipt
          </a>
        </div>
      </section>
      {state.status === "loading" && (
        <div className="bento">
          <div className="card span-2">
            <Skeleton lines={4} />
          </div>
          <div className="card">
            <Skeleton />
          </div>
        </div>
      )}
      {state.status === "error" && <ErrorBox error={state.error} retry={retry} />}
      {state.status === "ok" && <Dashboard data={state.data} />}
      <section className="section">
        <SectionHead k="How it decides" title="Twelve checks, in order.">
          Every payment runs the same checks, in this order, at the moment it is paid. The first one that
          fails becomes the reason stored on-chain, and nothing moves. A held payment is checked again when it
          is approved.
        </SectionHead>
        <CheckRail />
      </section>
    </>
  );
}

function Dashboard({ data }: { data: Data }) {
  const { home, jobs, block } = data;
  const feed = tamias.feed(jobs);
  const decisions = jobs.reduce((s, j) => s + (j.decisions[0]?.seq ?? 0), 0);
  const refused = home.jobs.reduce((s, j) => s + j.refusals, 0);
  const paid = home.jobs.reduce((s, j) => s + j.spent, 0n);
  const seats = jobs.reduce((s, j) => s + j.agents.length, 0);
  const counts: Record<Outcome, number> = { paid: 0, refused: 0, held: 0, expired: 0 };
  for (const d of feed) counts[d.outcome]++;
  const solvent = home.balance >= home.owed;
  return (
    <>
      <Ticker items={feed} />
      <section className="bento" aria-label="Realm totals">
        <article className="card card-ink span-2 solvency">
          <div className="card-top">
            <span className="kicker">Solvency</span>
            <span className={`pill ${solvent ? "pill-ok" : "pill-bad"}`}>
              {solvent ? "Balance covers every job" : "Short of what jobs are owed"}
            </span>
          </div>
          <p className="big">
            <Gnot u={home.balance} />
          </p>
          <p className="muted-ink">held by the realm, against</p>
          <p className="mid">
            <Gnot u={home.owed} /> <span className="muted-ink">owed to jobs</span>
          </p>
          <div className="solv-bar" aria-hidden="true">
            <span
              style={{
                width: `${share(home.owed, home.balance > home.owed ? home.balance : home.owed) * 100}%`,
              }}
            />
          </div>
          <p className="fine muted-ink">
            Owed = deposited − spent − refunded, summed over jobs. The realm's tests check balance ≥ owed
            after every sequence.
          </p>
        </article>
        <article className="card stat">
          <span className="kicker">Decisions recorded</span>
          <p className="big">
            <Num value={decisions} />
          </p>
          <p className="muted">across {jobs.length === 1 ? "1 job" : `${jobs.length} jobs`}</p>
        </article>
        <article className="card stat stat-deny">
          <span className="kicker">Refused, with a reason</span>
          <p className="big">
            <Num value={refused} />
          </p>
          <p className="muted">nothing moved on any of them</p>
        </article>
        <article className="card stat">
          <span className="kicker">Paid to payees</span>
          <p className="big">
            <Gnot u={paid} unit={false} />
            <span className="unit"> GNOT</span>
          </p>
          <p className="muted">{seats} agent seats</p>
        </article>
        <article className="card span-3 donut-card">
          <div>
            <span className="kicker">Latest {feed.length} decisions</span>
            <h3>What the rules said</h3>
            <p className="muted">From each job page's latest decisions. Hover a slice.</p>
          </div>
          <Donut counts={counts} />
        </article>
        <article className="card block-card">
          <span className="kicker">Chain</span>
          {block ? (
            <>
              <p className="mid num">#{block.height.toLocaleString("en-US")}</p>
              <p className="muted">latest Onyx block when this page loaded</p>
            </>
          ) : (
            <p className="muted">Block height unavailable.</p>
          )}
          <a className="link" href={gnowebUrl()} target="_blank" rel="noreferrer">
            The realm on gnoweb ↗
          </a>
        </article>
      </section>
      <section className="section" id="jobs">
        <SectionHead k="Jobs" title="Every job the realm holds." />
        <ul className="jobs">
          {home.jobs.map((j) => (
            <li key={j.id}>
              <a className="job-row" href={href.job(j.id)}>
                <span className="job-id num">{String(j.id).padStart(2, "0")}</span>
                <span className="job-title">
                  <strong>{j.title}</strong>
                  <span className="muted">
                    owner <code>{j.owner}</code>
                  </span>
                </span>
                <span className={`pill pill-${j.status}`}>{j.status}</span>
                <span className="job-meter">
                  <Meter used={j.spent} whole={j.budget} label={`Job ${j.id} budget used`} />
                  <span className="fine">
                    {gnot(j.spent)} of {gnot(j.budget)} GNOT
                  </span>
                </span>
                <span className="job-ref">
                  <span className="num">{j.refusals}</span> refused
                </span>
                <span className="arrow">→</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section className="section" id="ledger">
        <SectionHead k="Ledger" title="The latest decisions.">
          Paid, refused or held: each row is a page with the checks it passed and the one it failed.
        </SectionHead>
        <DecisionList rows={feed} />
      </section>
    </>
  );
}
