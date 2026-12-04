// Where the explorer reads from. Override at build time with VITE_TAMIAS_RPC / VITE_TAMIAS_REALM.
const env = import.meta.env;

export const RPC_URL: string = env.VITE_TAMIAS_RPC ?? "https://rpc.onyx.testnets.gno.land:443";
export const REALM: string =
  env.VITE_TAMIAS_REALM ?? "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5";
/** The policy package the realm imports; the lab runs its checks read-only. */
export const POLICY: string =
  env.VITE_TAMIAS_POLICY ?? "gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2";
/** Where the realm runs, in words: "Onyx" / "Onyx testnet", or a local chain's names. */
export const CHAIN_NAME: string = env.VITE_TAMIAS_CHAIN_NAME ?? "Onyx";
export const NETWORK_LABEL: string = env.VITE_TAMIAS_NETWORK_LABEL ?? "Onyx testnet";
export const GNOWEB: string = env.VITE_TAMIAS_GNOWEB ?? "https://onyx.testnets.gno.land";
/** The demo seller's API (seller/). Empty means this build has no shop. */
export const SHOP_URL: string = env.VITE_TAMIAS_SHOP_URL ?? "https://tamias-tavern-shop.onrender.com";
export const REPO = "https://github.com/Dami904/tamias";
export const NPM = "https://www.npmjs.com/package/tamias-client";
export const CHAIN_ID: string = env.VITE_TAMIAS_CHAIN_ID ?? "onyx-1";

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

/**
 * The demo job's parties and two of its ops, for the lab's attacks. The
 * defaults are Onyx job 2 (docs/ONYX-LOG.md); a local chain (docker compose)
 * sets its own from scripts/dev-seed.sh.
 */
export const DEMO = {
  owner: env.VITE_TAMIAS_DEMO_OWNER ?? "g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j",
  agent: env.VITE_TAMIAS_DEMO_AGENT ?? "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka",
  payee: env.VITE_TAMIAS_DEMO_PAYEE ?? "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq",
  refusedOp: env.VITE_TAMIAS_DEMO_REFUSED_OP ?? "shop-report-610cbc0a94c0ee66",
  heldOp: env.VITE_TAMIAS_DEMO_HELD_OP ?? "mr49-1796387614-6",
};
