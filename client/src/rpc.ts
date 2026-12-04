import { log } from "./log.js";

// Read-only client for the Gno RPC (Tendermint2 JSON-RPC over HTTP).
// Measured on Onyx (docs/API_NOTES.md): CORS allows any origin; abci_query
// answers 200 with either ResponseBase.Data (base64) or ResponseBase.Error.
// Every call here only reads, so retrying is always safe.

export type RpcErrorKind = "network" | "timeout" | "http" | "abci" | "parse";

export class RpcError extends Error {
  constructor(
    readonly kind: RpcErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "RpcError";
  }
  /** Worth another try: the node or the network, not the question. */
  get transient(): boolean {
    return this.kind === "network" || this.kind === "timeout" || this.kind === "http";
  }
}

export interface RpcOptions {
  url: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  attempts?: number;
  backoffMs?: number;
}

let nextId = 1;

function b64encode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function b64decode(s: string): string {
  const bin = atob(s);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Rpc {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly attempts: number;
  private readonly backoffMs: number;

  constructor(private readonly opts: RpcOptions) {
    this.fetchImpl = opts.fetchImpl ?? ((...a) => fetch(...a));
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.attempts = opts.attempts ?? 3;
    this.backoffMs = opts.backoffMs ?? 600;
  }

  private async once(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = nextId++;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await this.fetchImpl(this.opts.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
        signal: ctrl.signal,
      });
    } catch (e) {
      throw ctrl.signal.aborted
        ? new RpcError("timeout", `${method} timed out after ${this.timeoutMs} ms`)
        : new RpcError("network", `${method}: ${String(e)}`);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new RpcError("http", `${method}: HTTP ${res.status}`);
    let body: { result?: unknown; error?: { message?: string } };
    try {
      body = (await res.json()) as typeof body;
    } catch (e) {
      throw new RpcError("parse", `${method}: bad JSON (${String(e)})`);
    }
    if (body.error) throw new RpcError("http", `${method}: ${body.error.message ?? "RPC error"}`);
    return body.result;
  }

  /** Calls method, retrying transient failures with linear backoff. */
  async call(method: string, params: Record<string, unknown>, what: string): Promise<unknown> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.once(method, params);
      } catch (e) {
        const err = e instanceof RpcError ? e : new RpcError("network", String(e));
        const retry = err.transient && attempt < this.attempts;
        log(retry ? "warn" : "error", "rpc_failed", {
          what,
          method,
          attempt,
          kind: err.kind,
          error: err.message,
        });
        if (!retry) throw err;
        await sleep(this.backoffMs * attempt);
      }
    }
  }

  /** abci_query: returns the decoded data, or throws "abci" with the node's error. */
  async query(path: string, data: string): Promise<string> {
    const result = (await this.call("abci_query", { path, data: b64encode(data) }, `${path} ${data}`)) as {
      response?: { ResponseBase?: { Data?: string | null; Error?: { value?: string } | null } };
    };
    const base = result?.response?.ResponseBase;
    if (!base) throw new RpcError("parse", `${path}: no response`);
    if (base.Error) {
      const msg = base.Error.value ?? "query failed";
      log("error", "abci_error", { path, data, error: msg });
      throw new RpcError("abci", msg.split("\n")[0] ?? msg);
    }
    return base.Data ? b64decode(base.Data) : "";
  }

  /** The node's latest block. */
  async latestBlock(): Promise<{ height: number; time: string }> {
    const r = (await this.call("status", {}, "status")) as {
      sync_info?: { latest_block_height?: string; latest_block_time?: string };
    };
    const h = Number(r?.sync_info?.latest_block_height);
    if (!Number.isSafeInteger(h)) throw new RpcError("parse", "status: no height");
    return { height: h, time: r.sync_info?.latest_block_time ?? "" };
  }
}
