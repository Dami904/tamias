// Where the explorer reads from. Override at build time with VITE_TAMIAS_RPC / VITE_TAMIAS_REALM.
const env = import.meta.env;

export const RPC_URL: string = env.VITE_TAMIAS_RPC ?? "https://rpc.onyx.testnets.gno.land:443";
export const REALM: string =
  env.VITE_TAMIAS_REALM ?? "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5";
/** The policy package the realm imports; the lab runs its checks read-only. */
export const POLICY: string =
  env.VITE_TAMIAS_POLICY ?? "gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2";
export const GNOWEB = "https://onyx.testnets.gno.land";
export const REPO = "https://github.com/Dami904/tamias";
export const CHAIN_ID = "onyx-1";

/** gnoweb link for a realm page path such as "job/1" (empty for home). */
export function gnowebUrl(path = ""): string {
  return `${GNOWEB}/${REALM.replace(/^gno\.land\//, "")}${path ? `:${path}` : ""}`;
}

/** The version segment of a realm path: "…/tamias/v5" → "v4"; "" if it has none. */
export function realmVersion(realm: string = REALM): string {
  return /\/(v\d+)$/.exec(realm)?.[1] ?? "";
}

/** The one job shown to visitors without a wallet: the project's own public demo job. */
export const DEMO_JOB: number = Number(env.VITE_TAMIAS_DEMO_JOB ?? 2);
