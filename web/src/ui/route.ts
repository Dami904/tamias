// Hash routes, so the built site works from any static host or a file path.
export type Route =
  | { name: "landing" }
  | { name: "desk" }
  | { name: "job"; id: number; seq: number | null }
  | { name: "inbox" }
  | { name: "new" }
  | { name: "agent"; address: string }
  | { name: "verify"; params: Record<string, string> }
  | { name: "lab" }
  | { name: "notfound"; path: string };

const pos = (s: string | undefined): number | null => {
  if (!s || !/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 ? n : null;
};

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const [path = "", query = ""] = raw.split("?", 2);
  let parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return { name: "landing" };
  // Links from the first version of the site: #/job/1, #/job/1/pay/6.
  if (parts[0] === "job") parts = ["app", ...parts];
  const [a, b, c, d, e, f] = parts;
  if (a === "verify" && parts.length === 1) {
    return { name: "verify", params: Object.fromEntries(new URLSearchParams(query)) };
  }
  if (a === "lab" && parts.length === 1) return { name: "lab" };
  if (a === "agent" && parts.length === 2 && b) return { name: "agent", address: b };
  if (a === "app") {
    if (parts.length === 1) return { name: "desk" };
    if (b === "inbox" && parts.length === 2) return { name: "inbox" };
    if (b === "new" && parts.length === 2) return { name: "new" };
    if (b === "job") {
      const id = pos(c);
      if (id && parts.length === 3) return { name: "job", id, seq: null };
      const seq = pos(e);
      if (id && d === "pay" && seq && parts.length === 5 && !f) return { name: "job", id, seq };
    }
  }
  return { name: "notfound", path };
}

export const href = {
  landing: () => "#/",
  desk: () => "#/app",
  inbox: () => "#/app/inbox",
  newJob: () => "#/app/new",
  job: (id: number) => `#/app/job/${id}`,
  decision: (job: number, seq: number) => `#/app/job/${job}/pay/${seq}`,
  agent: (a: string) => `#/agent/${a}`,
  lab: () => "#/lab",
  verify: (p: Record<string, string> = {}) => {
    const q = new URLSearchParams(p).toString();
    return `#/verify${q ? `?${q}` : ""}`;
  },
};
