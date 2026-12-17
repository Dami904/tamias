import { ADDR_RE, OP_RE, gasFor } from "tamias-client";
import { log } from "../log";

// Talking to the Tavern Shop (seller/) from the browser. The shop hands out an
// offer, the buyer pays it through the realm with their own agent key, and the
// shop releases the item only after reading PAID on-chain. The offer's claim
// token proves who may collect, so it is kept in this browser and sent only to
// the shop.

export interface Item {
  sku: string;
  name: string;
  price: bigint;
}

export interface Offer {
  sku: string;
  op: string;
  token: string;
  price: bigint;
  payee: string;
}

/** An offer this browser is in the middle of buying, with who pays it. */
export interface Pending extends Offer {
  job?: number | undefined;
  agent?: string;
  /** Unix ms when a payment may last have been sent. From then on the job and agent are fixed. */
  sentAt?: number | undefined;
  /** Set once the shop has handed the item over. */
  content?: string;
}

export class ShopError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShopError";
  }
}

/**
 * The offer with its buyer filled in. The realm pays an op once per job and
 * agent, so paying the same offer from another one would pay it twice: once a
 * payment may have been sent, the buyer can't change.
 */
export function withBuyer(p: Pending, job: number, agent: string): Pending {
  if (p.sentAt !== undefined && (p.job !== job || p.agent !== agent)) {
    throw new ShopError(`This offer may already be paid from job ${p.job}. Check that payment first.`);
  }
  return { ...p, job, agent };
}

/** How long after a send a transaction that isn't on-chain is taken as never landing (blocks take seconds). */
export const RELEASE_AFTER_MS = 2 * 60_000;

/**
 * Unlocks an offer whose payment never landed, e.g. Adena refused a mistyped
 * job. Only a chain that answers "no payment" does it: a failed read throws.
 */
export async function releaseOffer(
  p: Pending,
  readState: () => Promise<string>,
  now = Date.now(),
): Promise<Pending> {
  const wait = (p.sentAt ?? 0) + RELEASE_AFTER_MS - now;
  if (wait > 0) {
    throw new ShopError(`The payment may still land. Try again in ${Math.ceil(wait / 1000)} seconds.`);
  }
  const state = await readState();
  if (state) throw new ShopError(`The payment did reach the chain (${state}). Use "I've paid: collect".`);
  return { ...p, sentAt: undefined };
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const SKU_RE = /^[a-z0-9-]{1,32}$/;
const PRICE_RE = /^[1-9]\d{0,17}$/;
const TOKEN_RE = /^[0-9a-f]{32,128}$/;
// Render's free plan takes about a minute to wake.
const TIMEOUT_MS = 90_000;

async function get(fetcher: Fetch, url: string, headers: Record<string, string> = {}) {
  const res = await fetcher(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body: unknown = await res.json().catch(() => null);
  return { status: res.status, body: (body ?? {}) as Record<string, unknown> };
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");

async function reach(fetcher: Fetch, url: string) {
  try {
    return await get(fetcher, url);
  } catch (e) {
    log("error", "shop_unreachable", { url, error: String(e) });
    throw new ShopError("The shop didn't answer. It sleeps when idle; try again in a minute.");
  }
}

export async function readCatalog(base: string, fetcher: Fetch = fetch): Promise<Item[]> {
  const r = await reach(fetcher, `${base}/catalog`);
  const rows: unknown = r.body;
  if (r.status !== 200 || !Array.isArray(rows)) throw new ShopError(`The shop answered ${r.status}.`);
  return rows.map((row: Record<string, unknown>) => {
    const sku = str(row.sku);
    const price = str(row.price_ugnot);
    if (!SKU_RE.test(sku) || !PRICE_RE.test(price)) throw new ShopError("The shop's catalog is malformed.");
    return { sku, name: str(row.name).slice(0, 80), price: BigInt(price) };
  });
}

/** Asks for an offer and checks it before anything can be signed from it. */
export async function requestOffer(
  base: string,
  item: Item,
  realm: string,
  fetcher: Fetch = fetch,
): Promise<Offer> {
  const r = await reach(fetcher, `${base}/item/${item.sku}`);
  if (r.status !== 402) throw new ShopError(`The shop answered ${r.status} instead of an offer.`);
  const b = r.body;
  if (str(b.realm) !== realm) throw new ShopError("The shop is selling through another realm.");
  if (str(b.price_ugnot) !== String(item.price))
    throw new ShopError("The offer's price differs from the listed price.");
  const op = str(b.op);
  const token = str(b.claim_token);
  const payee = str(b.payee);
  if (!OP_RE.test(op) || !TOKEN_RE.test(token) || !ADDR_RE.test(payee))
    throw new ShopError("The shop's offer is malformed.");
  return { sku: item.sku, op, token, price: item.price, payee };
}

export type Collected =
  | { kind: "served"; content: string }
  | { kind: "refused"; error: string; detail: string }
  | { kind: "unknown"; detail: string };

/** Shows the shop the paid op. A timeout or a 5xx is unknown, never "not paid". */
export async function claimItem(base: string, p: Pending, fetcher: Fetch = fetch): Promise<Collected> {
  const claim = `job=${p.job}; agent=${p.agent}; op=${p.op}; token=${p.token}`;
  let r: Awaited<ReturnType<typeof get>>;
  try {
    r = await get(fetcher, `${base}/item/${p.sku}`, { "x-tamias-claim": claim });
  } catch (e) {
    log("error", "shop_claim_unknown", { op: p.op, error: String(e) });
    return { kind: "unknown", detail: "The shop didn't answer." };
  }
  if (r.status === 200 && typeof r.body.content === "string")
    return { kind: "served", content: r.body.content };
  const error = str(r.body.error) || `http_${r.status}`;
  const detail = str(r.body.detail);
  log("warn", "shop_claim_not_served", { op: p.op, status: r.status, error, detail });
  if (r.status >= 500 || r.status === 200) return { kind: "unknown", detail: detail || error };
  return { kind: "refused", error, detail };
}

/** Polls for the stored state of an op. "" means unknown: nothing seen yet. */
export async function awaitReceipt(
  read: () => Promise<string>,
  opts: { tries?: number; delayMs?: number } = {},
): Promise<string> {
  const { tries = 12, delayMs = 2500 } = opts;
  for (let i = 0; i < tries; i++) {
    try {
      const state = await read();
      if (state) return state;
    } catch (e) {
      log("warn", "shop_receipt_read_failed", { attempt: i + 1, error: String(e) });
    }
    if (i + 1 < tries) await new Promise((r) => setTimeout(r, delayMs));
  }
  return "";
}

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

/** Offers in progress, saved before signing so a reload can't lose a paid one. */
export function pendingStore(storage: Storage, realm: string) {
  const key = (sku: string) => `tamias-shop:${realm}:${sku}`;
  const store = {
    load(sku: string): Pending | null {
      const raw = storage.getItem(key(sku));
      if (!raw) return null;
      try {
        const p = JSON.parse(raw) as Omit<Pending, "price"> & { price: string };
        if (p.sku !== sku || !OP_RE.test(p.op) || !TOKEN_RE.test(p.token) || !ADDR_RE.test(p.payee))
          return null;
        return { ...p, price: BigInt(p.price) };
      } catch {
        return null;
      }
    },
    save(p: Pending): void {
      storage.setItem(key(p.sku), JSON.stringify({ ...p, price: String(p.price) }));
    },
    clear(sku: string): void {
      storage.removeItem(key(sku));
    },
    /** The saved copy of an offer on screen: another tab may have paid or dropped it since. */
    current(p: Pending): Pending {
      const saved = store.load(p.sku);
      if (saved?.op !== p.op) {
        throw new ShopError("This offer was dropped or replaced in another tab. Reload this page.");
      }
      return saved;
    },
    /** Takes back the mark of an attempt that was never sent, unless another tab has sent since. */
    undoSent(attempt: Pending, before: number | undefined): Pending {
      const saved = store.current(attempt);
      if (saved.sentAt !== attempt.sentAt) return saved;
      const next = { ...saved, sentAt: before };
      store.save(next);
      return next;
    },
  };
  return store;
}

/** The same payment as a gnokey command, for an agent key that isn't in Adena. */
export function gnokeyPay(p: Pending, chain: { realm: string; rpc: string; chainId: string }): string {
  const { gasWanted, gasFee } = gasFor("Pay");
  return [
    `gnokey maketx call -pkgpath ${chain.realm} -func Pay`,
    `-args ${p.job ?? "JOB"} -args ${p.op} -args ${p.payee} -args ${p.price} -args shop-page`,
    `-gas-fee ${gasFee}ugnot -gas-wanted ${gasWanted} -broadcast`,
    `-chainid ${chain.chainId} -remote ${chain.rpc} YOUR_AGENT_KEY`,
  ].join(" ");
}
