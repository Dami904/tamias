import { useState } from "react";
import { type Home, type Job, shortAddr } from "../../chain/pages";
import { tamias } from "../../chain/tamias";
import { gnowebUrl } from "../../config";
import { Chip, ErrorBox, Gnot, Meter, Num, Skeleton } from "../../ui/bits";
import { gnot, stamp } from "../../ui/format";
import { useLoad } from "../../ui/hooks";
import { href } from "../../ui/route";
import { ownedBy } from "../../ui/scope";
import { useWallet } from "../../ui/wallet";
import { Shell } from "./Shell";

interface Data {
  home: Home;
  jobs: Job[];
}

async function load(): Promise<Data> {
  const home = await tamias.home();
  return { home, jobs: await tamias.jobs(home) };
}

/** The opening sentence, Hollis-style: what is true right now, in words. */
function narrative({ home, jobs }: Data) {
  const solvent = home.balance >= home.owed;
  const feed = tamias.feed(jobs);
  const lastRefusal = feed.find((d) => d.outcome === "refused");
  const held = feed.filter((d) => d.outcome === "held").length;
  return (
    <>
      {solvent ? "The realm is solvent: " : "Attention: the realm is short. "}
      it holds <b>{gnot(home.balance)} GNOT</b> against <b>{gnot(home.owed)}</b> owed to jobs.{" "}
      {held > 0 ? (
        <a className="hot" href={href.inbox()}>
          {held} payment{held > 1 ? "s wait" : " waits"} for approval.
        </a>
      ) : (
        "Nothing is waiting for approval. "
      )}
      {lastRefusal && (
        <>
          {" "}
          The latest refusal,{" "}
          <a className="hot" href={href.decision(lastRefusal.jobId, lastRefusal.seq)}>
            №{lastRefusal.seq} of job {lastRefusal.jobId}
          </a>
          , stopped at <code>{lastRefusal.reason}</code>.
        </>
      )}
    </>
  );
}

export function Desk() {
  const [state, retry] = useLoad("desk", load);
  return (
    <Shell
      tab="desk"
      title="Where the treasury stands"
      actions={
        <a className="btn btn-ink" href={href.newJob()}>
          ＋ New job
        </a>
      }
    >
      {state.status === "loading" && <Skeleton lines={6} />}
      {state.status === "error" && <ErrorBox error={state.error} retry={retry} />}
      {state.status === "ok" && <DeskBody d={state.data} />}
    </Shell>
  );
}

/** Says whose jobs are on screen: the public ledger, or the connected wallet's own. */
function Scope({
  address,
  mine,
  showAll,
  setShowAll,
  connect,
}: {
  address: string | null;
  mine: number;
  showAll: boolean;
  setShowAll: (v: boolean) => void;
  connect: () => void;
}) {
  if (!address) {
    return (
      <p className="scope">
        <b>Public view.</b> Every job on the Tamias realm, read straight from the Onyx chain; reading needs no
        wallet. The jobs here were opened by the project's own testnet keys for the live proof and the demo.{" "}
        <button type="button" className="linklike" onClick={connect}>
          Connect Adena
        </button>{" "}
        to see and run your own.
      </p>
    );
  }
  if (mine === 0) {
    return (
      <p className="scope">
        <b>{shortAddr(address)} owns no jobs yet.</b> <a href={href.newJob()}>Open your first job</a>. Below
        is every job on the realm, read-only.
      </p>
    );
  }
  return (
    <p className="scope">
      <b>{showAll ? "Every job on the realm" : `Your jobs (${mine})`}</b> · owner {shortAddr(address)} ·{" "}
      <button type="button" className="linklike" onClick={() => setShowAll(!showAll)}>
        {showAll ? "show only mine" : "show every job on the realm"}
      </button>
    </p>
  );
}

function DeskBody({ d }: { d: Data }) {
  const w = useWallet();
  const [showAll, setShowAll] = useState(false);
  const mine = ownedBy(d.jobs, w.address);
  const home = d.home;
  const jobs = w.address && mine.length > 0 && !showAll ? mine : d.jobs;
  const decisions = jobs.reduce((s, j) => s + (j.decisions[0]?.seq ?? 0), 0);
  const shown = new Set(jobs.map((j) => j.id));
  const rows = home.jobs.filter((j) => shown.has(j.id));
  const refused = rows.reduce((s, j) => s + j.refusals, 0);
  const paid = rows.reduce((s, j) => s + j.spent, 0n);
  return (
    <>
      <Scope
        address={w.address}
        mine={w.address ? mine.length : 0}
        showAll={showAll}
        setShowAll={setShowAll}
        connect={() => void w.connect()}
      />
      <p className="narrative">{narrative(d)}</p>
      <section className="kpis">
        <article className="box kpi kpi-ink">
          <span className="label">Held by the realm</span>
          <p className="kpi-n">
            <Gnot u={home.balance} />
          </p>
          <Meter
            used={home.owed}
            whole={home.balance > home.owed ? home.balance : home.owed}
            label="Owed against balance"
          />
          <span className="fine">owed {gnot(home.owed)} · balance ≥ owed, always</span>
        </article>
        <article className="box kpi">
          <span className="label">Decisions recorded</span>
          <p className="kpi-n">
            <Num value={decisions} />
          </p>
          <span className="fine">
            across {jobs.length} job{jobs.length === 1 ? "" : "s"}
          </span>
        </article>
        <article className="box kpi kpi-deny">
          <span className="label">Refused, with a reason</span>
          <p className="kpi-n">
            <Num value={refused} />
          </p>
          <span className="fine">nothing moved on any of them</span>
        </article>
        <article className="box kpi">
          <span className="label">Paid to payees</span>
          <p className="kpi-n">
            <Gnot u={paid} />
          </p>
          <span className="fine">{jobs.reduce((s, j) => s + j.agents.length, 0)} agent seats</span>
        </article>
      </section>
      <div className="section-bar">
        <h2>Jobs</h2>
        <span className="fine">
          newest first ·{" "}
          <a href={gnowebUrl()} target="_blank" rel="noreferrer">
            same data on gnoweb ↗
          </a>
        </span>
      </div>
      <section className="jobcards">
        {jobs.map((j) => (
          <a key={j.id} className="box jobcard" href={href.job(j.id)}>
            <span className="tab-tag num">JOB-{String(j.id).padStart(4, "0")}</span>
            <div className="jobcard-top">
              <h3>{j.title}</h3>
              <p className="jobcard-amt num">
                {gnot(j.spent)}
                <small> / {gnot(j.budget)} GNOT</small>
              </p>
            </div>
            <Meter used={j.spent} held={j.held} whole={j.budget} label="Budget used" />
            <div className="chips">
              <Chip tone={j.status === "active" ? "ok" : j.status === "paused" ? "warn" : "bad"}>
                {j.status}
              </Chip>
              <Chip>rules v{j.rulesVersion}</Chip>
              <Chip>{j.agents.length} agents</Chip>
              {j.held > 0n && <Chip tone="warn">◷ {gnot(j.held)} held</Chip>}
            </div>
            <div className="jobcard-foot">
              <span className="fine">Latest decisions</span>
              <span className="minis">
                {j.decisions.slice(0, 8).map((x) => (
                  <i key={x.seq} className={`mini mini-${x.outcome}`} title={`№${x.seq} ${x.outcome}`}>
                    {x.outcome === "paid"
                      ? "✓"
                      : x.outcome === "held"
                        ? "◷"
                        : x.outcome === "expired"
                          ? "·"
                          : "✕"}
                  </i>
                ))}
              </span>
            </div>
          </a>
        ))}
      </section>
      <AuditLog jobs={jobs} />
    </>
  );
}

/** The decisions as a terminal log, newest first. */
export function AuditLog({ jobs, title = "Audit log" }: { jobs: Job[]; title?: string }) {
  // Newest first across jobs once times are known; undated rows go to the end.
  const feed = tamias.feed(jobs).sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
  return (
    <section className="terminal">
      <header>
        <span>▣ {title}</span>
        <span>ON-CHAIN · {feed.length} ENTRIES</span>
      </header>
      <ol>
        {feed.map((x) => (
          <li key={`${x.jobId}-${x.seq}`}>
            <a href={href.decision(x.jobId, x.seq)}>
              <span className="t-time">{stamp(x.time) || "·"}</span>
              <span className="t-id">
                J{x.jobId}·{String(x.seq).padStart(3, "0")}
              </span>
              <span className={`t-st t-${x.outcome}`}>{x.outcome.toUpperCase().padEnd(7, " ")}</span>
              <span className="t-who">
                {x.agent} → {x.payee}
              </span>
              <span className="t-amt">{gnot(x.amount)}</span>
              <span className="t-why">
                {x.reason || (x.outcome === "paid" ? "all 12 checks passed" : "")}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
