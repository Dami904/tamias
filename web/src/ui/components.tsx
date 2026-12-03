import { type ReactNode, useState } from "react";
import { CHECKS, type CheckResult } from "../chain/checks";
import type { Outcome } from "../chain/pages";
import type { FeedItem } from "../chain/tamias";
import { gnot, share } from "./format";
import { useCountUp } from "./hooks";
import { href } from "./route";

export function Mark({ size = 36 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" className="mark-bg" />
      <circle cx="21" cy="17" r="5.5" className="mark-fg" />
      <path
        className="mark-fg"
        d="M12 33c0-10 7-17 17-17 8 0 14 4 17 10l7 3c2 1 2 4 0 5l-7 3c-3 6-9 9-17 9-10 0-17-5-17-13z"
      />
      <path className="mark-stripe" d="M17 24c4 4 5 10 4 17M23 21c4 5 6 12 5 20" />
      <circle cx="37" cy="29" r="2.4" className="mark-bg" />
      <circle cx="52.5" cy="31.5" r="1.8" className="mark-bg" />
      <circle cx="46" cy="50" r="7" className="mark-coin" />
      <path d="M43 50h6" className="mark-coin" />
    </svg>
  );
}

/** A whole number that counts up when it first appears. */
export function Num({ value }: { value: number }) {
  const v = useCountUp(value);
  return <span className="num">{Math.round(v).toLocaleString("en-US")}</span>;
}

/** A GNOT amount that counts up; the final frame is the exact value. */
export function Gnot({ u, unit = true }: { u: bigint; unit?: boolean }) {
  const target = Number(u) / 1e6;
  const v = useCountUp(target);
  const done = Math.abs(v - target) < 1e-9;
  const text = done ? gnot(u) : v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return (
    <span className="num">
      {text}
      {unit && <span className="unit"> GNOT</span>}
    </span>
  );
}

export function Addr({ a, link = false }: { a: string; link?: boolean }) {
  const short = a.length > 14 ? `${a.slice(0, 8)}…${a.slice(-4)}` : a;
  const body = (
    <code className="addr" title={a}>
      {short}
    </code>
  );
  return link && a.length > 14 ? <a href={href.agent(a)}>{body}</a> : body;
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  paid: "Paid",
  refused: "Refused",
  held: "Held",
  expired: "Expired",
};

export function OutcomeTag({ o }: { o: Outcome }) {
  return <span className={`tag tag-${o}`}>{OUTCOME_LABEL[o]}</span>;
}

export function StateTag({ state }: { state: string }) {
  const o: Outcome =
    state === "PAID"
      ? "paid"
      : state === "PENDING_APPROVAL"
        ? "held"
        : state === "EXPIRED"
          ? "expired"
          : "refused";
  return <span className={`tag tag-${o}`}>{state.replaceAll("_", " ")}</span>;
}

/** A thin meter: used against a whole, with an optional second (held) part. */
export function Meter({
  used,
  held = 0n,
  whole,
  label,
}: { used: bigint; held?: bigint; whole: bigint; label: string }) {
  const u = share(used, whole);
  const h = Math.min(1 - u, share(held, whole));
  return (
    <div
      className="meter"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(u * 100)}
    >
      <span className="meter-used" style={{ width: `${u * 100}%` }} />
      {h > 0 && <span className="meter-held" style={{ width: `${h * 100}%`, left: `${u * 100}%` }} />}
    </div>
  );
}

/**
 * The signature element: the 12 checks as a rail, in the order the realm runs
 * them. With results, each segment shows passed / failed / never ran.
 */
export function CheckRail({
  results,
  detail,
  compact = false,
}: { results?: CheckResult[]; detail?: ReactNode; compact?: boolean }) {
  return (
    <ol className={`rail${compact ? " rail-compact" : ""}`}>
      {CHECKS.map((c, i) => {
        const r = results?.[i];
        return (
          <li key={c.code} className={`rail-step${r ? ` is-${r}` : ""}`}>
            <span className="rail-n">{String(i + 1).padStart(2, "0")}</span>
            <span className="rail-dot" aria-hidden="true" />
            <span className="rail-body">
              <code className="rail-code">{c.code}</code>
              {!compact && <span className="rail-means">{c.means}</span>}
              {r === "failed" && detail && <span className="rail-detail">{detail}</span>}
            </span>
            {r && <span className="rail-result">{r === "skipped" ? "never ran" : r}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** A compact 12-segment strip of a decision's checks. */
export function RailStrip({ results }: { results: CheckResult[] }) {
  return (
    <span className="strip" aria-hidden="true">
      {results.map((r, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed 12 positions
        <span key={i} className={`strip-seg is-${r}`} />
      ))}
    </span>
  );
}

const DONUT: { key: Outcome; label: string }[] = [
  { key: "paid", label: "Paid" },
  { key: "refused", label: "Refused" },
  { key: "held", label: "Held" },
  { key: "expired", label: "Expired" },
];

/** Outcomes of recent decisions as a ring; hover or focus a slice to read it. */
export function Donut({ counts }: { counts: Record<Outcome, number> }) {
  const [focus, setFocus] = useState<Outcome | null>(null);
  const total = DONUT.reduce((s, d) => s + counts[d.key], 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const shown = focus ?? null;
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label="Outcomes of recent decisions">
        <circle cx="70" cy="70" r={r} className="donut-track" />
        {DONUT.map((d) => {
          const n = counts[d.key];
          if (!n || !total) return null;
          const len = (n / total) * c;
          const seg = (
            <circle
              key={d.key}
              cx="70"
              cy="70"
              r={r}
              className={`donut-seg seg-${d.key}${shown && shown !== d.key ? " is-dim" : ""}`}
              strokeDasharray={`${Math.max(0, len - 3)} ${c}`}
              strokeDashoffset={-offset}
              onMouseEnter={() => setFocus(d.key)}
              onMouseLeave={() => setFocus(null)}
            />
          );
          offset += len;
          return seg;
        })}
      </svg>
      <div className="donut-center" aria-live="polite">
        <span className="donut-n">{shown ? counts[shown] : total}</span>
        <span className="donut-l">{shown ? OUTCOME_LABEL[shown] : "decisions"}</span>
      </div>
      <ul className="legend">
        {DONUT.map((d) => (
          <li key={d.key}>
            <button
              type="button"
              className={`legend-item seg-${d.key}`}
              onMouseEnter={() => setFocus(d.key)}
              onMouseLeave={() => setFocus(null)}
              onFocus={() => setFocus(d.key)}
              onBlur={() => setFocus(null)}
            >
              <span className="legend-swatch" />
              {d.label}
              <span className="legend-n">{counts[d.key]}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** An endless strip of the latest decisions. Pauses on hover; static with reduced motion. */
export function Ticker({ items }: { items: FeedItem[] }) {
  if (items.length === 0) return null;
  const row = (dup: boolean) =>
    items.map((d) => (
      <a
        key={`${dup ? "b" : "a"}-${d.jobId}-${d.seq}`}
        className={`tick tick-${d.outcome}`}
        href={href.decision(d.jobId, d.seq)}
        tabIndex={dup ? -1 : 0}
      >
        <span className="tick-dot" />
        <span className="tick-id">
          J{d.jobId}·#{d.seq}
        </span>
        <span className="tick-amt">{gnot(d.amount)} GNOT</span>
        <span className="tick-what">{d.outcome === "refused" ? d.reason || "refused" : d.outcome}</span>
      </a>
    ));
  return (
    <div className="ticker" aria-label="Latest decisions">
      <div className="ticker-track" style={{ animationDuration: `${Math.max(20, items.length * 4)}s` }}>
        <div className="ticker-set">{row(false)}</div>
        <div className="ticker-set" aria-hidden="true">
          {row(true)}
        </div>
      </div>
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Reading the chain">
      {Array.from({ length: lines }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows
        <span key={i} className="skeleton-line" style={{ width: `${90 - i * 17}%` }} />
      ))}
    </div>
  );
}

export function ErrorBox({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="error" role="alert">
      <strong>Couldn't read the chain.</strong>
      <p>{error}</p>
      <button type="button" className="btn" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function SectionHead({ k, title, children }: { k: string; title: string; children?: ReactNode }) {
  return (
    <header className="sec-head">
      <span className="kicker">{k}</span>
      <h2>{title}</h2>
      {children && <p className="sec-lede">{children}</p>}
    </header>
  );
}
