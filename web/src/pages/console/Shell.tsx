import { type ReactNode, useEffect, useState } from "react";
import { tamias } from "../../chain/tamias";
import { CHAIN_ID, DEMO_JOB, realmVersion } from "../../config";
import { Guilloche } from "../../ui/art";
import { Addr } from "../../ui/bits";
import { useLoad } from "../../ui/hooks";
import { href } from "../../ui/route";
import { useWallet } from "../../ui/wallet";

type Tab = "desk" | "inbox" | "new" | "verify" | "agent" | "job";

/** Held decisions across the jobs this visitor may see, for the Inbox badge and page. */
export async function loadHeld(owner: string | null) {
  const jobs = await tamias.visibleJobs(owner, DEMO_JOB);
  return { jobs, held: tamias.feed(jobs).filter((d) => d.outcome === "held") };
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const d = now.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const t = now.toLocaleTimeString("en-GB", { timeZone: "UTC" });
  return (
    <span className="clock">
      {d.toUpperCase()} · {t} UTC
    </span>
  );
}

export function Shell({
  tab,
  title,
  chips,
  actions,
  children,
}: { tab: Tab; title: ReactNode; chips?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const w = useWallet();
  const [held] = useLoad(`held-badge/${w.address ?? "demo"}`, () => loadHeld(w.address));
  const n = held.status === "ok" ? held.data.held.length : null;
  return (
    <div className="console">
      <aside className="side">
        <a className="side-brand" href={href.landing()}>
          <span className="side-seal">
            <Guilloche size={80} rings={8} petals={9} />
          </span>
          <span>
            <b>TAMIAS</b>
            <small>{realmVersion() || "live"} · LEDGER</small>
          </span>
        </a>
        <p className="side-label">Workspace</p>
        <nav className="side-nav">
          <a className={tab === "desk" || tab === "job" ? "on" : ""} href={href.desk()}>
            <span>▤</span> Desk
          </a>
          <a className={`${tab === "inbox" ? "on" : ""}${n ? " warn" : ""}`} href={href.inbox()}>
            <span>◷</span> Approvals {n ? <b className="count">{n}</b> : null}
          </a>
          <a className={tab === "new" ? "on" : ""} href={href.newJob()}>
            <span>＋</span> New job
          </a>
          <a className={tab === "verify" ? "on" : ""} href={href.verify()}>
            <span>✓</span> Verify
          </a>
        </nav>
        <div className="side-wallet">
          <p className="side-label">Wallet</p>
          {w.address ? (
            <div className="wallet-on">
              <span className="live-dot" /> <Addr a={w.address} />
              <small>{CHAIN_ID}</small>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-block"
              onClick={() => void w.connect()}
              disabled={w.connecting}
            >
              {w.connecting ? "Opening Adena…" : "Connect Adena"}
            </button>
          )}
          {w.error && (
            <p className="side-err">
              {w.error}
              {w.error.includes("isn't installed") && (
                <>
                  {" "}
                  <a href="https://www.adena.app" target="_blank" rel="noreferrer">
                    Get Adena ↗
                  </a>
                </>
              )}
            </p>
          )}
          <p className="side-fine">Reading needs no wallet. Signing happens in Adena, never here.</p>
        </div>
      </aside>
      <div className="main">
        <header className="main-head">
          <div>
            <h1>{title}</h1>
            <Clock />
          </div>
          {chips && <div className="main-chips">{chips}</div>}
          {actions && <div className="main-actions">{actions}</div>}
        </header>
        <TxBar />
        <div className="main-body">{children}</div>
      </div>
    </div>
  );
}

function TxBar() {
  const { tx, clearTx } = useWallet();
  if (tx.status === "idle") return null;
  return (
    <output className={`txbar tx-${tx.status}`}>
      {tx.status === "busy" && <span>Waiting for Adena: {tx.what}…</span>}
      {tx.status === "done" && (
        <span>
          Sent: {tx.what}. {tx.hash && <code className="addr">{tx.hash.slice(0, 16)}…</code>} The page
          refreshes in a few seconds.
        </span>
      )}
      {tx.status === "error" && (
        <span>
          {tx.what}: {tx.error}
        </span>
      )}
      {tx.status !== "busy" && (
        <button type="button" onClick={clearTx} aria-label="Dismiss">
          ✕
        </button>
      )}
    </output>
  );
}
