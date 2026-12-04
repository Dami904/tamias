import type { ReactNode } from "react";
import { tamias } from "../../chain/tamias";
import { CHAIN_ID, NETWORK_LABEL, realmVersion } from "../../config";
import { Mark } from "../../ui/art";
import { Addr } from "../../ui/bits";
import { useLoad } from "../../ui/hooks";
import { href } from "../../ui/route";
import { useWallet } from "../../ui/wallet";

type Tab = "desk" | "inbox" | "new" | "verify" | "lab" | "shop" | "agent" | "job";

/** Held payments in the connected wallet's own jobs, for the Inbox badge and page. */
export async function loadHeld(owner: string | null) {
  return { held: await tamias.held(owner) };
}

/** Line icons for the sidebar, drawn on a 24px grid. */
const ICONS = {
  desk: "M4 5h16v14H4zM4 10h16M10 10v9",
  inbox: "M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2h4l1-2h5",
  new: "M12 5v14M5 12h14",
  verify: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM8.5 12l2.5 2.5 4.5-5",
  lab: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9",
  shop: "M5 9h14l-1 11H6zM9 9V6a3 3 0 0 1 6 0v3",
} as const;

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="side-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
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
            <Mark />
          </span>
          <span>
            <b>TAMIAS</b>
            <small>
              {NETWORK_LABEL} · {realmVersion() || "live"}
            </small>
          </span>
        </a>
        <p className="side-label">Workspace</p>
        <nav className="side-nav">
          <a className={tab === "desk" || tab === "job" ? "on" : ""} href={href.desk()}>
            <Icon name="desk" /> Desk
          </a>
          <a className={`${tab === "inbox" ? "on" : ""}${n ? " warn" : ""}`} href={href.inbox()}>
            <Icon name="inbox" /> Approvals {n ? <b className="count">{n}</b> : null}
          </a>
          <a className={tab === "new" ? "on" : ""} href={href.newJob()}>
            <Icon name="new" /> New job
          </a>
          <a className={tab === "verify" ? "on" : ""} href={href.verify()}>
            <Icon name="verify" /> Verify
          </a>
          <a className={tab === "lab" ? "on" : ""} href={href.lab()}>
            <Icon name="lab" /> Break it
          </a>
          <a className={tab === "shop" ? "on" : ""} href={href.shop()}>
            <Icon name="shop" /> Shop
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
