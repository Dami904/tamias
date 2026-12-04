import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "../pages/Landing";

/** A page reached from the landing nav: the site's header and footer, no desk. */
export function PublicPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="landing">
      <SiteHeader />
      <main className="public-main">
        <h1>{title}</h1>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
