import { RpcError } from "tamias-client";
import { CHAIN_NAME } from "../config";

/** ugnot as a GNOT amount, exact: 1500000n → "1.5". */
export function gnot(u: bigint): string {
  const neg = u < 0n;
  const a = neg ? -u : u;
  const whole = (a / 1_000_000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = (a % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}

/** A share in [0, 1], safe for zero totals. */
export function share(part: bigint, whole: bigint): number {
  if (whole <= 0n) return 0;
  const r = Number((part * 10_000n) / whole) / 10_000;
  return Math.min(1, Math.max(0, r));
}

export function when(unix: number): string {
  if (!unix) return "";
  return new Date(unix * 1000).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

/** A decision's time, short: "4 Dec, 09:04" in UTC. Empty while unknown. */
export function stamp(unix: number | null): string {
  if (!unix) return "";
  const d = new Date(unix * 1000);
  const day = d.toLocaleString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const hm = d.toLocaleString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
  return `${day}, ${hm}`;
}

/** An honest sentence for a failed read: what failed, not a generic "oops". */
export function errorText(e: unknown): string {
  if (e instanceof RpcError) {
    switch (e.kind) {
      case "network":
        return `Couldn't reach the ${CHAIN_NAME} RPC node. Check your connection, or the node may be down.`;
      case "timeout":
        return `The ${CHAIN_NAME} RPC node didn't answer in time (tried 3 times).`;
      case "http":
        return `The ${CHAIN_NAME} RPC node returned an error: ${e.message}`;
      case "abci":
        return `The realm refused the query: ${e.message}`;
      case "parse":
        return `The answer wasn't in the shape this page expects: ${e.message}`;
    }
  }
  return e instanceof Error ? e.message : String(e);
}

/** "DENIED" → "Denied", "PENDING_APPROVAL" → "Pending approval". */
export function title(s: string): string {
  const t = s.replaceAll("_", " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
