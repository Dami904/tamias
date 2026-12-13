import { ADDR_RE } from "../chain/tamias";
import { toUgnot } from "./jobform";

export type AgentForm = { addr: string; limit: string; label: string; canDelegate: boolean };

/** Delegation stays off until the owner ticks it. */
export const EMPTY_AGENT: AgentForm = { addr: "", limit: "", label: "", canDelegate: false };

/** The arguments of AddAgent, or null while a field is missing or zero. */
export function agentArgs(job: string, f: AgentForm): string[] | null {
  const limit = toUgnot(f.limit);
  const addr = f.addr.trim();
  const label = f.label.trim();
  return limit && ADDR_RE.test(addr) && label
    ? [job, addr, String(limit), String(f.canDelegate), label]
    : null;
}
