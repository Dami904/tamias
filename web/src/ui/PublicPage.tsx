import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "../pages/Landing";
import { TxBar } from "../pages/console/Shell";

/**
 * A page reached from the landing nav. It looks like the landing page (bone
 * paper, a serif accent, soft cards), not like the owner's desk.
 */
export function PublicPage({
  eyebrow,
  title,
  accent,
  lead,
  children,
}: { eyebrow: string; title: string; accent: string; lead: ReactNode; children: ReactNode }) {
  return (
    <div className="landing public">
      <SiteHeader />
      <main className="public-main">
        <header className="public-head">
          <span className="eyebrow">{eyebrow}</span>
          <h1>
            {title} <em>{accent}</em>
          </h1>
          <p>{lead}</p>
        </header>
        <TxBar />
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
