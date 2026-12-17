// Tavern Shop HTTP API.
//
//   GET /                 what this is and how to pay
//   GET /catalog          items and prices
//   GET /item/<sku>       without a claim: 402 with an offer (op + private claim token)
//                         with X-Tamias-Claim: serves the item once the chain shows PAID,
//                         and again to the same buyer if the answer was lost
import { type IncomingMessage, type Server, type ServerResponse, createServer } from "node:http";
import { catalog, findItem } from "./catalog.js";
import { type Verdict, judgeReceipt, parseClaimHeader, precheck } from "./claim.js";
import type { Config } from "./config.js";
import { log } from "./log.js";
import { type ReceiptResult, fetchReceipt } from "./receipt.js";
import type { OfferStore } from "./store.js";

export type Deps = {
  cfg: Config;
  store: OfferStore;
  readReceipt?: (job: string, agent: string, op: string) => Promise<ReceiptResult>;
};

// The web shop page calls this API from another origin. There are no cookies or
// sessions here: what proves an offer is the claim token the caller sends.
const CORS = { "access-control-allow-origin": "*", "access-control-expose-headers": "retry-after" };

function send(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): void {
  const text = JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2);
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    ...CORS,
    ...headers,
  });
  res.end(text);
}

function refuse(res: ServerResponse, v: Exclude<Verdict, { ok: true }>, op?: string): void {
  log("info", "claim_refused", { op, status: v.status, error: v.error, detail: v.detail });
  const headers: Record<string, string> = {};
  if (v.retryAfterSecs) headers["retry-after"] = String(v.retryAfterSecs);
  send(res, v.status, { error: v.error, detail: v.detail }, headers);
}

export function createShop(deps: Deps): Server {
  const { cfg, store } = deps;
  const readReceipt =
    deps.readReceipt ??
    ((job, agent, op) =>
      fetchReceipt(cfg.rpc, { realm: cfg.realm, job, agent, op }, { timeoutMs: cfg.rpcTimeoutMs }));

  async function handleItem(req: IncomingMessage, res: ServerResponse, sku: string): Promise<void> {
    const item = findItem(sku);
    if (!item) return send(res, 404, { error: "unknown_item" });

    const header = req.headers["x-tamias-claim"];
    if (header === undefined) {
      const { offer, token } = store.issue(item.sku, item.price);
      log("info", "offer_issued", { op: offer.op, sku: item.sku, price: item.price });
      return send(res, 402, {
        error: "payment_required",
        item: item.name,
        price_ugnot: item.price,
        payee: cfg.self,
        realm: cfg.realm,
        op: offer.op,
        claim_token: token,
        how: [
          `Call Pay(jobId, "${offer.op}", "${cfg.self}", ${item.price}, memo) on ${cfg.realm} with your agent key.`,
          `Then repeat this request with header X-Tamias-Claim: job=<jobId>; agent=<your g1 address>; op=${offer.op}; token=<claim_token>.`,
          "Keep the claim token private: the op is public on-chain, the token is what proves this offer is yours.",
        ],
      });
    }

    const claim = parseClaimHeader(Array.isArray(header) ? header[0] : header);
    if (!claim) return send(res, 400, { error: "bad_claim_header" });

    const pre = precheck(store.get(claim.op), claim, item.sku);
    if (!pre.ok) return refuse(res, pre, claim.op);
    const serve = () =>
      send(res, 200, { item: item.name, content: item.content, receipt: { job: claim.job, op: claim.op } });
    if (pre.again) {
      log("info", "served_again", { op: claim.op, sku: item.sku, job: claim.job, agent: claim.agent });
      return serve();
    }
    if (!store.lock(claim.op))
      return refuse(res, { ok: false, status: 409, error: "claim_in_progress" }, claim.op);
    try {
      let result: ReceiptResult;
      try {
        result = await readReceipt(claim.job, claim.agent, claim.op);
      } catch (e) {
        return send(res, 400, { error: "bad_claim", detail: (e as Error).message });
      }
      if (result.kind === "unavailable") {
        // Unknown is not unpaid: keep the offer untouched and ask for a retry.
        log("warn", "receipt_unavailable", { op: claim.op, reason: result.reason });
        return send(res, 503, { error: "chain_unavailable", detail: result.reason }, { "retry-after": "10" });
      }
      if (result.kind === "error") {
        log("warn", "receipt_error", { op: claim.op, reason: result.reason });
        return send(res, 502, { error: "receipt_query_failed", detail: result.reason });
      }
      const offer = store.get(claim.op);
      if (!offer) return send(res, 404, { error: "unknown_offer" });
      const verdict = judgeReceipt(offer, result.receipt, cfg.self);
      if (!verdict.ok) return refuse(res, verdict, claim.op);

      store.markClaimed(claim.op, claim.job, claim.agent); // durable before serving
      log("info", "served", {
        op: claim.op,
        sku: item.sku,
        job: claim.job,
        agent: claim.agent,
        price: item.price,
      });
      return serve();
    } finally {
      store.unlock(claim.op);
    }
  }

  return createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://shop.local");
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        ...CORS,
        "access-control-allow-methods": "GET",
        "access-control-allow-headers": "x-tamias-claim",
        "access-control-max-age": "600",
      });
      return res.end();
    }
    if (req.method !== "GET") return send(res, 405, { error: "method_not_allowed" });
    if (url.pathname === "/") {
      return send(res, 200, {
        name: "Tavern Shop",
        about:
          "A demo shop that is paid through Tamias on Gno.land. Every item is served only after the chain shows the payment.",
        payee: cfg.self,
        realm: cfg.realm,
        catalog: "/catalog",
      });
    }
    if (url.pathname === "/catalog") {
      return send(
        res,
        200,
        catalog.map(({ sku, name, price }) => ({ sku, name, price_ugnot: price })),
      );
    }
    const m = /^\/item\/([a-z0-9-]{1,32})$/.exec(url.pathname);
    if (m?.[1]) {
      handleItem(req, res, m[1]).catch((e) => {
        log("error", "unhandled", { message: (e as Error).message });
        if (!res.headersSent) send(res, 500, { error: "internal" });
      });
      return;
    }
    send(res, 404, { error: "not_found" });
  });
}
