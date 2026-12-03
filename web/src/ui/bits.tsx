import type { ReactNode } from "react";
import type { CheckResult } from "../chain/checks";
import type { Outcome } from "../chain/pages";
import { Stamp } from "./art";
import { gnot, share } from "./format";
import { useCountUp } from "./hooks";
import { href } from "./route";

export function Num({ value }: { value: number }) {
  const v = useCountUp(value);
  return <span className="num">{Math.round(v).toLocaleString("en-US")}</span>;
}

/** A GNOT amount that counts up; the last frame is the exact value. */
export function Gnot({ u, unit = true }: { u: bigint; unit?: boolean }) {
  const target = Number(u) / 1e6;
  const v = useCountUp(target);
  const done = Math.abs(v - target) < 1e-9;
  return (
    <span className="num">
      {done ? gnot(u) : v.toLocaleString("en-US", { maximumFractionDigits: 2 })}
      {unit && <small className="unit"> GNOT</small>}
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

export const OUTCOME_LABEL: Record<Outcome, string> = {
  paid: "Paid",
  refused: "Refused",
  held: "Held",
  expired: "Expired",
};

export function stateTone(state: string): "paid" | "deny" | "held" | "muted" {
  if (state === "PAID" || state === "paid") return "paid";
  if (state === "PENDING_APPROVAL" || state === "held") return "held";
  if (state === "EXPIRED" || state === "expired") return "muted";
  return "deny";
}

export function StateStamp({ state }: { state: string }) {
  return <Stamp tone={stateTone(state)}>{state.replaceAll("_", " ")}</Stamp>;
}

export function Chip({ tone = "plain", children }: { tone?: string; children: ReactNode }) {
  return <span className={`chip chip-${tone}`}>{children}</span>;
}

/** A hard-edged meter: used, plus an optional held part. */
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

/** Twelve squares: passed, failed, never ran. */
export function CheckStrip({ results }: { results: CheckResult[] }) {
  return (
    <span className="strip" aria-hidden="true">
      {results.map((r, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed 12 positions
        <span key={i} className={`strip-seg is-${r}`} />
      ))}
    </span>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Reading the chain">
      {Array.from({ length: lines }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows
        <span key={i} style={{ width: `${92 - i * 14}%` }} />
      ))}
    </div>
  );
}

export function ErrorBox({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div className="errbox" role="alert">
      <strong>Couldn't read the chain.</strong>
      <p>{error}</p>
      {retry && (
        <button type="button" className="btn btn-ink" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** Folio-style running head: "Ledger · Entry 03 — The twelve questions". */
export function Folio({ n, children }: { n: string; children: ReactNode }) {
  return (
    <p className="folio">
      <span>Tamias ledger · Entry {n}</span>
      <i />
      <span>{children}</span>
    </p>
  );
}
