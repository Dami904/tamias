// Hash routes, so the built site works from any static host or a file path.
export type Route =
  | { name: "home" }
  | { name: "job"; id: number }
  | { name: "decision"; job: number; seq: number }
  | { name: "agent"; address: string }
  | { name: "verify"; params: Record<string, string> }
  | { name: "notfound"; path: string };

const pos = (s: string | undefined): number | null => {
  if (!s || !/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 ? n : null;
};

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const [path = "", query = ""] = raw.split("?", 2);
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return { name: "home" };
  const [a, b, c, d] = parts;
  if (a === "job" && parts.length === 2) {
    const id = pos(b);
    if (id) return { name: "job", id };
  }
  if (a === "job" && c === "pay" && parts.length === 4) {
    const job = pos(b);
    const seq = pos(d);
    if (job && seq) return { name: "decision", job, seq };
  }
  if (a === "agent" && parts.length === 2 && b) return { name: "agent", address: b };
  if (a === "verify" && parts.length === 1) {
    return { name: "verify", params: Object.fromEntries(new URLSearchParams(query)) };
  }
  return { name: "notfound", path };
}

export const href = {
  home: () => "#/",
  job: (id: number) => `#/job/${id}`,
  decision: (job: number, seq: number) => `#/job/${job}/pay/${seq}`,
  agent: (a: string) => `#/agent/${a}`,
  verify: (p: Record<string, string> = {}) => {
    const q = new URLSearchParams(p).toString();
    return `#/verify${q ? `?${q}` : ""}`;
  },
};
