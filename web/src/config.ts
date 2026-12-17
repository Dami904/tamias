// Where the explorer reads from: Gno.land mainnet, or the Onyx testnet when the link or the switch says so
// (network.ts). A build that sets VITE_TAMIAS_RPC or VITE_TAMIAS_CHAIN_ID reads that one chain only, and the
// other VITE_TAMIAS_* names below override the rest (a local chain sets them all: scripts/dev-seed.sh).
import { NETWORKS, checkOverrides, pickNetwork } from "./network";

const env = import.meta.env;
checkOverrides(env.VITE_TAMIAS_RPC, env.VITE_TAMIAS_CHAIN_ID); // vite.config.ts fails the build on it too

/** False in a build pointed at its own chain: there is nothing to switch to. */
export const CAN_SWITCH: boolean = !env.VITE_TAMIAS_RPC && !env.VITE_TAMIAS_CHAIN_ID;

/** The network named in the link, remembered for the rest of the tab's life. */
function chosen() {
  if (typeof window === "undefined") return pickNetwork("", null);
  let stored: string | null = null;
  try {
    stored = window.sessionStorage.getItem("tamias-net");
  } catch {
    // Storage can be switched off; the link still decides.
  }
  const name = pickNetwork(window.location.search, stored);
  try {
    window.sessionStorage.setItem("tamias-net", name);
  } catch {
    // Without storage the choice lasts until the next full load.
  }
  return name;
}

export const NETWORK = CAN_SWITCH ? chosen() : "mainnet";
const net = NETWORKS[NETWORK];

export const RPC_URL: string = env.VITE_TAMIAS_RPC || net.rpc;
export const REALM: string =
  env.VITE_TAMIAS_REALM ?? "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5";
/** The policy package the realm imports; the lab runs its checks read-only. */
export const POLICY: string =
  env.VITE_TAMIAS_POLICY ?? "gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2";
/** Where the realm runs, in words: "Gno.land" / "mainnet", or a testnet's or local chain's names. */
export const CHAIN_NAME: string = env.VITE_TAMIAS_CHAIN_NAME ?? net.chainName;
export const NETWORK_LABEL: string = env.VITE_TAMIAS_NETWORK_LABEL ?? net.label;
export const GNOWEB: string = env.VITE_TAMIAS_GNOWEB ?? net.gnoweb;
/** The demo seller's API (seller/). Empty means there is no shop here; the hosted one runs on Onyx. */
export const SHOP_URL: string = env.VITE_TAMIAS_SHOP_URL ?? net.shop;
export const REPO = "https://github.com/Dami904/tamias";
export const NPM = "https://www.npmjs.com/package/tamias-client";
export const CHAIN_ID: string = env.VITE_TAMIAS_CHAIN_ID || net.chainId;
/** False only on mainnet, where the GNOT is real. */
export const IS_TESTNET: boolean = CHAIN_ID !== "gnoland-1";

/** gnoweb link for a realm page path such as "job/1" (empty for home). */
export function gnowebUrl(path = ""): string {
  return `${GNOWEB}/${REALM.replace(/^gno\.land\//, "")}${path ? `:${path}` : ""}`;
}

/** The version segment of a realm path: "…/tamias/v5" → "v4"; "" if it has none. */
export function realmVersion(realm: string = REALM): string {
  return /\/(v\d+)$/.exec(realm)?.[1] ?? "";
}

/** The one job shown to visitors without a wallet: the project's own public demo job. */
export const DEMO_JOB: number = Number(env.VITE_TAMIAS_DEMO_JOB ?? net.demoJob);

/**
 * The demo job's parties and two of its ops, for the lab's attacks. The
 * owner, agent and shop keys are the same on both chains; the ops differ
 * (network.ts). A local chain sets its own from scripts/dev-seed.sh.
 */
export const DEMO = {
  owner: env.VITE_TAMIAS_DEMO_OWNER ?? "g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j",
  agent: env.VITE_TAMIAS_DEMO_AGENT ?? "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka",
  payee: env.VITE_TAMIAS_DEMO_PAYEE ?? "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq",
  refusedOp: env.VITE_TAMIAS_DEMO_REFUSED_OP ?? net.refusedOp,
  heldOp: env.VITE_TAMIAS_DEMO_HELD_OP ?? net.heldOp,
};
