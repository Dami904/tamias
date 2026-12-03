import type { ReactNode } from "react";
import { CHAIN_ID, REALM, REPO, RPC_URL } from "./config";
import { AgentPage } from "./pages/AgentPage";
import { DecisionPage } from "./pages/DecisionPage";
import { JobPage } from "./pages/JobPage";
import { NotFound } from "./pages/NotFound";
import { Overview } from "./pages/Overview";
import { VerifyPage } from "./pages/VerifyPage";
import { Mark } from "./ui/components";
import { useHash, useTheme } from "./ui/hooks";
import { href, parseRoute } from "./ui/route";

export function App() {
  const route = parseRoute(useHash());
  const [, toggleTheme] = useTheme();
  let page: ReactNode;
  switch (route.name) {
    case "home":
      page = <Overview />;
      break;
    case "job":
      page = <JobPage key={route.id} id={route.id} />;
      break;
    case "decision":
      page = <DecisionPage key={`${route.job}/${route.seq}`} job={route.job} seq={route.seq} />;
      break;
    case "agent":
      page = <AgentPage key={route.address} address={route.address} />;
      break;
    case "verify":
      page = <VerifyPage key={JSON.stringify(route.params)} params={route.params} />;
      break;
    default:
      page = <NotFound />;
  }
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <a className="brand" href={href.home()} aria-label="Tamias overview">
          <Mark size={34} />
          <span className="brand-name">Tamias</span>
        </a>
        <nav className="nav">
          <a href={href.home()} aria-current={route.name === "home" ? "page" : undefined}>
            Overview
          </a>
          <a href={href.verify()} aria-current={route.name === "verify" ? "page" : undefined}>
            Verify
          </a>
          <a href={REPO} target="_blank" rel="noreferrer">
            Source ↗
          </a>
          <button type="button" className="theme" onClick={toggleTheme} aria-label="Switch light or dark">
            <span aria-hidden="true">◐</span>
          </button>
        </nav>
      </header>
      <main id="main" className="wrap">
        {page}
      </main>
      <footer className="foot wrap">
        <div className="foot-brand">
          <Mark size={28} />
          <p>
            <strong>Tamias</strong> holds the coins and keeps the record.
            <br />
            <span className="muted">Read-only: this site never signs or sends anything.</span>
          </p>
        </div>
        <dl className="foot-meta">
          <div>
            <dt>Realm</dt>
            <dd>
              <code>{REALM}</code>
            </dd>
          </div>
          <div>
            <dt>Chain</dt>
            <dd>
              <code>{CHAIN_ID}</code> via <code>{RPC_URL.replace(/^https:\/\//, "")}</code>
            </dd>
          </div>
          <div>
            <dt>Code</dt>
            <dd>
              <a href={REPO} target="_blank" rel="noreferrer">
                github.com/Dami904/tamias
              </a>{" "}
              · MIT
            </dd>
          </div>
        </dl>
      </footer>
    </>
  );
}
