import { useMemo, useRef } from "react";
import { CHECKS } from "../chain/checks";
import type { Decision, Home, Job } from "../chain/pages";
import { tamias } from "../chain/tamias";
import { DEMO_JOB, REPO } from "../config";
import { Receipt } from "../ui/Receipt";
import { Chipmunk, Guilloche } from "../ui/art";
import { Folio, Gnot, Num, Skeleton } from "../ui/bits";
import { gnot } from "../ui/format";
import { useLoad, useReducedMotion, useReveal, useScrollProgress } from "../ui/hooks";
import { href } from "../ui/route";

interface Live {
  home: Home;
  jobs: Job[];
  exhibit: Decision | null;
}

async function loadLive(): Promise<Live> {
  // Realm-wide totals, and the public demo job only: no other owner's job is read.
  const [home, jobs] = await Promise.all([tamias.home(), tamias.visibleJobs(null, DEMO_JOB)]);
  // Exhibit A: the demo job's newest refusal, read from its own page.
  const refused = tamias.feed(jobs).find((d) => d.outcome === "refused");
  const exhibit = refused ? await tamias.decision(refused.jobId, refused.seq) : null;
  return { home, jobs, exhibit };
}

// What each check asks, in plain words, and what a "no" means.
const QUESTIONS: Record<string, [string, string]> = {
  JOB_NOT_ACTIVE: ["Is the job open?", "Paused or closed jobs pay nobody."],
  JOB_EXPIRED: ["Is it still in date?", "Past its expiry, the job stops paying by itself."],
  AGENT_NOT_IN_JOB: ["Do I know you?", "A stranger is refused, not ignored. Default deny."],
  AGENT_REVOKED: ["Are you still trusted?", "Revoke an agent and everyone it spawned stops too."],
  INVALID_AMOUNT: ["Is that a real amount?", "Zero, negative and overflowing amounts never pass."],
  PAYEE_NOT_ALLOWED: ["Is the payee on the list?", "Coins only go to addresses the owner named."],
  PER_TX_CAP_EXCEEDED: ["Is it under the cap?", "No single payment above the owner's ceiling."],
  AGENT_LIMIT_EXCEEDED: [
    "Is it within your allowance?",
    "Each agent spends from its own limit, helpers included.",
  ],
  CATEGORY_BUDGET_EXCEEDED: [
    "Is there room in the category?",
    "Shop, compute, data: each can have its own budget.",
  ],
  JOB_BUDGET_EXCEEDED: [
    "Is there room in the budget?",
    "Paid and held both count. The line is never crossed.",
  ],
  JOB_UNDERFUNDED: ["Is it actually funded?", "Promises don't pay. Only deposited GNOT does."],
  RATE_LIMITED: ["Not too fast?", "An exact sliding window, by amount and by count."],
};

const MANIFESTO =
  "An agent can be brilliant and still not be trusted with an open wallet. So Tamias holds the coins itself, asks twelve questions before any of them move, and writes every no on-chain, with its reason, where anyone can read it.";

export function Landing() {
  const [live] = useLoad("landing", loadLive);
  useReveal(live.status);
  return (
    <div className="landing">
      <SiteHeader />
      <Hero live={live.status === "ok" ? live.data : null} />
      <Manifesto />
      <TwelveQuestions />
      <Exhibit live={live.status === "ok" ? live.data : null} failed={live.status === "error"} />
      <Contents />
      <Tape live={live.status === "ok" ? live.data : null} />
      <Closing />
      <SiteFooter />
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="site-head">
      <a className="wordmark" href={href.landing()} aria-label="Tamias home">
        <span className="wordmark-seal">
          <Guilloche size={64} rings={7} petals={9} />
          <b>T</b>
        </span>
        TAMIAS
      </a>
      <nav className="site-nav" aria-label="Site">
        <a href="#questions">The checks</a>
        <a href="#exhibit">A real refusal</a>
        <a href={href.verify()}>Verify</a>
        <a href={REPO} target="_blank" rel="noreferrer">
          Source
        </a>
      </nav>
      <a className="btn btn-pill" href={href.desk()}>
        Open the desk
      </a>
    </header>
  );
}

function Hero({ live }: { live: Live | null }) {
  const decisions = live ? live.home.totals.decisions : 0;
  const refused = live ? live.home.totals.refusals : 0;
  return (
    <section className="hero">
      <div className="hero-copy">
        <a className="newsflag" href={href.desk()}>
          <span>LIVE</span> Running on the Gno.land Onyx testnet <i>▸</i>
        </a>
        <h1 className="hero-title">
          Your agents spend.
          <br />
          <em>Tamias</em> keeps the books.
        </h1>
        <div className="hero-cta">
          <a className="btn btn-ink" href={href.desk()}>
            Open the desk <span aria-hidden="true">→</span>
          </a>
          <a className="btn-text" href="#exhibit">
            See a refusal{" "}
            <span className="play" aria-hidden="true">
              ▶
            </span>
          </a>
        </div>
      </div>
      <figure className="hero-plate">
        <div className="plate">
          <Guilloche className="plate-seal" />
          <Chipmunk className="plate-chip" />
          <span className="plate-corner tl">XII</span>
          <span className="plate-corner tr">XII</span>
          <span className="plate-corner bl">GNOT</span>
          <span className="plate-corner br">GNOT</span>
          <svg className="plate-ring" viewBox="0 0 400 400" aria-hidden="true">
            <defs>
              <path id="ring" d="M200 200m-168 0a168 168 0 1 1 336 0a168 168 0 1 1 -336 0" />
            </defs>
            <text>
              <textPath href="#ring">
                TWELVE CHECKS · ONE TREASURY · EVERY REFUSAL ON THE RECORD · GNO.LAND ·
              </textPath>
            </text>
          </svg>
        </div>
        <figcaption>Plate I. The treasurer, with the coin it will not spend without asking.</figcaption>
      </figure>
      <p className="hero-lede">
        A Gno.land realm that holds a job's GNOT and pays AI agents only inside the rules its owner set.
      </p>
      <dl className="hero-stats">
        <div>
          <dt>Held by the realm</dt>
          <dd>{live ? <Gnot u={live.home.balance} /> : "—"}</dd>
        </div>
        <div>
          <dt>Owed to jobs</dt>
          <dd>{live ? <Gnot u={live.home.owed} /> : "—"}</dd>
        </div>
        <div>
          <dt>Decisions · refused</dt>
          <dd>
            {live ? (
              <>
                <Num value={decisions} /> <span className="slash">/</span> <Num value={refused} />
              </>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <p className="hero-note">
          <span className="dot" /> {live ? "Read from the chain as this page loaded" : "Reading the chain…"}
        </p>
      </dl>
    </section>
  );
}

function Manifesto() {
  const ref = useRef<HTMLElement>(null);
  const p = useScrollProgress(ref);
  const reduced = useReducedMotion();
  const words = useMemo(() => MANIFESTO.split(" "), []);
  const lit = reduced ? words.length : Math.round(Math.min(1, p * 1.25) * words.length);
  return (
    <section className="manifesto" ref={ref}>
      <div className="manifesto-pin">
        <Folio n="01">Why it exists</Folio>
        <p className="manifesto-text">
          {words.map((w, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed text
            <span key={i} className={i < lit ? "on" : ""}>
              {w}{" "}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}

function TwelveQuestions() {
  const ref = useRef<HTMLElement>(null);
  const p = useScrollProgress(ref);
  const reduced = useReducedMotion();
  const idx = Math.min(11, Math.floor(p * 12));
  return (
    <section className={`questions${reduced ? " is-static" : ""}`} id="questions" ref={ref}>
      <div className="questions-pin">
        <header className="questions-head">
          <Folio n="02">How it decides</Folio>
          <h2>
            Twelve questions.
            <br />
            <em>The first no is the answer.</em>
          </h2>
          <div className="questions-count" aria-hidden="true">
            <b className="num">{String(idx + 1).padStart(2, "0")}</b> / 12
          </div>
          <div className="questions-rail" aria-hidden="true">
            <span style={{ transform: `scaleX(${reduced ? 1 : p})` }} />
          </div>
        </header>
        <ol
          className="qtrack"
          style={reduced ? undefined : { transform: `translateX(calc(${-p} * (100% - 100vw + 12vw)))` }}
        >
          {CHECKS.map((c, i) => {
            const [q, a] = QUESTIONS[c.code] ?? [c.means, ""];
            return (
              <li key={c.code} className={`qcard${i === idx ? " is-current" : ""}`}>
                <span className="qcard-n num">{String(i + 1).padStart(2, "0")}</span>
                <h3>{q}</h3>
                <p>{a}</p>
                <code>{c.code}</code>
              </li>
            );
          })}
          <li className="qcard qcard-end">
            <h3>All twelve said yes.</h3>
            <p>The coins move in the same transaction, or wait for a human if the owner asked to approve.</p>
            <code>PAID · PENDING_APPROVAL</code>
          </li>
        </ol>
      </div>
    </section>
  );
}

function Exhibit({ live, failed }: { live: Live | null; failed: boolean }) {
  return (
    <section className="exhibit" id="exhibit">
      <div className="exhibit-copy" data-reveal>
        <Folio n="03">Exhibit A</Folio>
        <h2>
          A real refusal,
          <br />
          <em>read from the chain just now.</em>
        </h2>
        <p>
          This is not a mock-up. The receipt on the right is the newest refusal stored by the realm, fetched
          from Onyx when you opened this page. It shows the checks that passed, the one that said no, and the
          limit it hit.
        </p>
        {live?.exhibit && (
          <div className="exhibit-actions">
            <a className="btn btn-ink" href={href.decision(live.exhibit.jobId, live.exhibit.seq)}>
              Open it on the desk →
            </a>
            <a
              className="btn-text"
              href={href.verify({
                job: String(live.exhibit.jobId),
                agent: live.exhibit.agent,
                op: live.exhibit.op,
              })}
            >
              Verify the receipt yourself
            </a>
          </div>
        )}
      </div>
      <div className="exhibit-doc" data-reveal>
        {live?.exhibit ? (
          <Receipt d={live.exhibit} />
        ) : failed ? (
          <p className="muted">The chain didn't answer. Try reloading in a moment.</p>
        ) : live ? (
          <p className="muted">No refusals on record yet.</p>
        ) : (
          <div className="doc">
            <Skeleton lines={9} />
          </div>
        )}
      </div>
    </section>
  );
}

const CONTENTS: [string, string, string][] = [
  ["Budget", "One number per job, held by the realm, never in an agent's wallet.", "OpenJob"],
  ["Per-payment cap", "No single payment above it, whoever asks.", "SetParams"],
  ["Rate window", "So much per hour, so many per hour. An exact sliding window.", "SetParams"],
  ["Payees & categories", "Who may be paid, and a budget for each kind of spend.", "AddPayee"],
  ["Agents & helpers", "A limit per agent. Helpers are carved out of their parent's.", "AddAgent"],
  ["Approvals", "Above a threshold, the payment waits for a person and is re-checked then.", "Approve"],
  ["Expiry & pause", "Stop a job now, or set the day it stops by itself.", "Pause"],
  ["Refund on close", "Close the job and every unspent coin goes back to the owner.", "Close"],
];

function Contents() {
  return (
    <section className="contents">
      <div className="contents-head" data-reveal>
        <Folio n="04">What the owner controls</Folio>
        <h2>
          Contents <span className="bullet">·</span> <em>the rules</em>
        </h2>
        <p>
          Set once by the owner. The agent can't change any of them, can't talk its way past them, and can't
          see them as a suggestion: they live in the realm, not in the prompt.
        </p>
      </div>
      <ol className="toc">
        {CONTENTS.map(([t, d, fn], i) => (
          <li key={t} data-reveal>
            <span className="toc-n num">{String(i + 1).padStart(2, "0")}</span>
            <span className="toc-t">{t}</span>
            <span className="toc-dots" aria-hidden="true" />
            <code className="toc-p">§ {fn}</code>
            <p className="toc-d">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Tape({ live }: { live: Live | null }) {
  const items = live ? tamias.feed(live.jobs) : [];
  if (items.length === 0) return null;
  const row = (dup: boolean) =>
    items.map((d) => (
      <a
        key={`${dup ? "b" : "a"}${d.jobId}-${d.seq}`}
        href={href.decision(d.jobId, d.seq)}
        className={`ticket ticket-${d.outcome}`}
        tabIndex={dup ? -1 : 0}
      >
        <span className="ticket-id">
          J{d.jobId} · №{d.seq}
        </span>
        <b className="num">{gnot(d.amount)}</b>
        <span className="ticket-what">{d.outcome === "refused" ? d.reason : d.outcome.toUpperCase()}</span>
      </a>
    ));
  return (
    <section className="tape" aria-label="The latest decisions">
      <div className="tape-track" style={{ animationDuration: `${Math.max(24, items.length * 5)}s` }}>
        <div className="tape-set">{row(false)}</div>
        <div className="tape-set" aria-hidden="true">
          {row(true)}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="closing">
      <Guilloche className="closing-seal" rings={22} petals={16} />
      <h2 data-reveal>
        Give an agent a budget.
        <br />
        <em>Not your keys.</em>
      </h2>
      <div className="closing-cta" data-reveal>
        <a className="btn btn-mint" href={href.newJob()}>
          Open a job with Adena →
        </a>
        <a className="btn btn-ghost" href={href.desk()}>
          Browse the live desk
        </a>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="foot-cols">
        <div>
          <p className="foot-brand">TAMIAS</p>
          <p>A treasury for AI agents, written in Gno. Built for Gnome Tavern on the Onyx testnet.</p>
        </div>
        <div>
          <h4>Read</h4>
          <a href={href.desk()}>The desk</a>
          <a href={href.inbox()}>Approvals</a>
          <a href={href.verify()}>Verify a receipt</a>
        </div>
        <div>
          <h4>Build</h4>
          <a href={REPO} target="_blank" rel="noreferrer">
            Source (MIT)
          </a>
          <a href={`${REPO}#how-it-decides`} target="_blank" rel="noreferrer">
            How it decides
          </a>
          <a href={`${REPO}/blob/main/docs/SECURITY.md`} target="_blank" rel="noreferrer">
            Security notes
          </a>
        </div>
        <div>
          <h4>Runs on</h4>
          <span>Gno.land · Onyx</span>
          <span>Adena wallet</span>
          <span>gnomcp</span>
        </div>
      </div>
      <p className="foot-giant" aria-hidden="true">
        TAMIAS
      </p>
      <p className="foot-fine">Testnet only. Not financial advice. Read-only until you connect a wallet.</p>
    </footer>
  );
}
