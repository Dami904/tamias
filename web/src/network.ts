// The two chains the hosted site can read, and how one is picked. The same realm
// source is deployed on both. Pure: config.ts applies the choice.

export type Network = "mainnet" | "onyx";

export interface NetworkSettings {
  rpc: string;
  chainId: string;
  /** "Gno.land" / "Onyx", for sentences such as "read from …". */
  chainName: string;
  label: string;
  gnoweb: string;
  /** The demo seller's API. Empty where there is none. */
  shop: string;
  /** The one job a visitor without a wallet sees, and two of its ops. */
  demoJob: number;
  refusedOp: string;
  heldOp: string;
}

export const NETWORKS: Record<Network, NetworkSettings> = {
  mainnet: {
    rpc: "https://rpc.gno.land:443",
    chainId: "gnoland-1",
    chainName: "Gno.land",
    label: "mainnet",
    gnoweb: "https://gno.land",
    shop: "",
    demoJob: 3, // scripts/live-mainnet-jobs.sh
    refusedOp: "big-report",
    heldOp: "interview-2",
  },
  onyx: {
    rpc: "https://rpc.onyx.testnets.gno.land:443",
    chainId: "onyx-1",
    chainName: "Onyx",
    label: "Onyx testnet",
    gnoweb: "https://onyx.testnets.gno.land",
    shop: "https://tamias-tavern-shop.onrender.com",
    demoJob: 2, // docs/ONYX-LOG.md
    refusedOp: "shop-report-610cbc0a94c0ee66",
    heldOp: "mr49-1796387614-6",
  },
};

const isNetwork = (s: string | null): s is Network => s === "mainnet" || s === "onyx";

/** The link's `?net=` wins, then what this tab chose before, then mainnet. */
export function pickNetwork(search: string, stored: string | null): Network {
  const asked = new URLSearchParams(search).get("net");
  if (isNetwork(asked)) return asked;
  return isNetwork(stored) ? stored : "mainnet";
}

/** A build's own RPC and chain id come together: one alone would read one chain and sign on another. */
export function checkOverrides(rpc: string | undefined, chainId: string | undefined): void {
  if (!rpc && chainId) throw new Error("VITE_TAMIAS_CHAIN_ID is set without VITE_TAMIAS_RPC");
  if (rpc && !chainId) throw new Error("VITE_TAMIAS_RPC is set without VITE_TAMIAS_CHAIN_ID");
}

/** Where the switch leads. A job page goes to the desk: job numbers are per chain. */
export function switchPath(pathname: string, to: Network): string {
  const path = pathname.startsWith("/app/job/") ? "/app" : pathname;
  return `${path}?net=${to}`;
}
