// Client for Tavern-Shop-style sellers. Only configured origins are ever
// contacted, bodies are size-capped, and everything a shop returns is data.
import { ADDRESS_RE, OP_RE, SKU_RE } from "./config.js";

export type Offer = { op: string; price: bigint; payee: string; item: string; token: string };
export type HttpResult = { status: number; body: unknown };

const MAX_BODY = 64 * 1024;

export class ShopClient {
  constructor(
    private readonly allowed: string[],
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = 10_000,
  ) {}

  origin(shop: string): string {
    let o: string;
    try {
      o = new URL(shop).origin;
    } catch {
      throw new Error("shop must be a URL");
    }
    if (!this.allowed.includes(o)) throw new Error(`shop ${o} is not on the allowed list`);
    return o;
  }

  private async get(url: string, headers: Record<string, string> = {}, tries = 2): Promise<HttpResult> {
    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        headers,
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: "error",
      });
    } catch (e) {
      // A GET is safe to repeat once (e.g. a closed keep-alive socket).
      if (tries > 1) return this.get(url, headers, tries - 1);
      throw new Error(`shop unreachable: ${(e as Error).message}`);
    }
    const text = await res.text();
    if (text.length > MAX_BODY) throw new Error("shop response too large");
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text.slice(0, 500) };
    }
    return { status: res.status, body };
  }

  async catalog(shop: string): Promise<HttpResult> {
    return this.get(`${this.origin(shop)}/catalog`);
  }

  // Asks for an item without paying; a well-formed 402 is an offer.
  async offer(shop: string, sku: string): Promise<Offer> {
    if (!SKU_RE.test(sku)) throw new Error("bad sku");
    const r = await this.get(`${this.origin(shop)}/item/${sku}`);
    const b = r.body as Record<string, unknown>;
    if (r.status !== 402) throw new Error(`expected a 402 offer, got ${r.status}`);
    const op = String(b.op ?? "");
    const payee = String(b.payee ?? "");
    const price = String(b.price_ugnot ?? "");
    const token = String(b.claim_token ?? "");
    if (
      !OP_RE.test(op) ||
      !ADDRESS_RE.test(payee) ||
      !/^[1-9][0-9]{0,17}$/.test(price) ||
      !/^[0-9a-f]{16,128}$/.test(token)
    ) {
      throw new Error("malformed offer from shop");
    }
    return { op, payee, price: BigInt(price), token, item: String(b.item ?? sku).slice(0, 100) };
  }

  async claim(shop: string, sku: string, header: string): Promise<HttpResult> {
    if (!SKU_RE.test(sku)) throw new Error("bad sku");
    return this.get(`${this.origin(shop)}/item/${sku}`, { "x-tamias-claim": header });
  }
}
