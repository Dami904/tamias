import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHECKS, checkResults } from "../src/chain/checks";
import { parseGnot, splitRow, unescapeMd } from "../src/chain/markdown";
import {
  isNotFound,
  parseDecision,
  parseEval,
  parseHome,
  parseJob,
  parseOwner,
  shortAddr,
} from "../src/chain/pages";
import { Rpc, RpcError } from "../src/chain/rpc";
import { Tamias } from "../src/chain/tamias";

// Pages captured from the v3 realm on Onyx (job 1), unedited.
const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}.md`, import.meta.url), "utf8");

describe("realm pages", () => {
  it("reads the home page", () => {
    const h = parseHome(fx("home"));
    expect(h.balance).toBe(2_000_000n);
    expect(h.owed).toBe(2_000_000n);
    expect(h.jobs).toHaveLength(1);
    expect(h.jobs[0]).toMatchObject({ id: 1, status: "active", spent: 1_000_000n, refusals: 2 });
  });

  it("reads a job page", () => {
    const j = parseJob(fx("job1"));
    expect(j).toMatchObject({ id: 1, status: "active", rulesVersion: 1, deposited: 3_000_000n, held: 0n });
    expect(j.rules).toEqual(["per payment 1 GNOT", "rate 2 GNOT per 3600s", "approval: above 0.5 GNOT"]);
    expect(j.agents.map((a) => a.label)).toEqual(["demo agent", "gnomcp agent"]);
    expect(j.categories[0]).toEqual({ name: "shop", budget: null, used: 1_000_000n });
    expect(j.decisions).toHaveLength(6);
    expect(j.decisions[0]).toMatchObject({
      seq: 6,
      outcome: "refused",
      amount: 250_000n,
      reason: "AGENT_LIMIT_EXCEEDED",
    });
    expect(j.decisions[5]).toMatchObject({ seq: 1, outcome: "paid", agent: "g1087raw…7mka" });
  });

  it("leaves a decision's time empty on v3 pages, which have no When column", () => {
    expect(parseJob(fx("job1")).decisions.every((d) => d.time === null)).toBe(true);
  });

  it("reads the When column (newer realm source)", () => {
    const withWhen = fx("job1")
      .replace(
        "| Reason |\n|---|---|---|---|---|---|",
        "| Reason | When (unix) |\n|---|---|---|---|---|---|---|",
      )
      .replace(/(\| AGENT_LIMIT_EXCEEDED \|)\n/, "$1 1796316191 |\n");
    const d = parseJob(withWhen).decisions;
    expect(d[0]).toMatchObject({ seq: 6, reason: "AGENT_LIMIT_EXCEEDED", time: 1796316191 });
  });

  it("reads agent cells written as links (newer realm source)", () => {
    const linked = fx("job1").replace(/\| `(g1[a-z0-9]{38})` \| demo/, "| [`$1`](:agent/$1) | demo");
    expect(parseJob(linked).agents[0]?.address).toBe("g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka");
  });

  it("reads a refusal with its limit", () => {
    const d = parseDecision(fx("pay6"));
    expect(d).toMatchObject({
      jobId: 1,
      seq: 6,
      state: "DENIED",
      op: "mcp-2",
      memo: "too-much",
      reason: "AGENT_LIMIT_EXCEEDED",
      limit: 300_000n,
      left: 200_000n,
      block: 1600050,
    });
  });

  it("reads an approved payment", () => {
    const d = parseDecision(fx("pay3"));
    expect(d.state).toBe("PAID");
    expect(d.decidedBy).toBe("g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j");
    expect(d.reason).toBe("");
  });

  it("knows a missing page", () => {
    expect(isNotFound(fx("missing"))).toBe(true);
    expect(isNotFound(fx("job1"))).toBe(false);
  });
});

describe("markdown helpers", () => {
  it("undoes the realm's escaping, including escaped pipes", () => {
    expect(unescapeMd("\\*bold\\* \\[x\\]\\(http://y\\)")).toBe("*bold* [x](http://y)");
    expect(splitRow("| a \\| b | c |")).toEqual(["a \\| b", "c"]);
  });

  it("parses GNOT amounts exactly", () => {
    expect(parseGnot("0.0009 GNOT")).toBe(900n);
    expect(parseGnot("12 GNOT")).toBe(12_000_000n);
    expect(parseGnot("1.5 GNOT")).toBe(1_500_000n);
    expect(parseGnot("none")).toBeNull();
    expect(() => parseGnot("1.2345678 GNOT")).toThrow();
    expect(() => parseGnot("lots")).toThrow();
  });

  it("parses qeval output", () => {
    const out =
      '("PAID" string)\n("g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq" .uverse.address)\n(200000 int64)';
    expect(parseEval(out)).toEqual(["PAID", "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq", 200_000n]);
    expect(parseEval("(1 uint64)")).toEqual([1n]);
    expect(() => parseEval("garbage")).toThrow();
  });

  it("shortens addresses like the realm", () => {
    expect(shortAddr("g1haethu4g2a3q78ufy4qw9chy539tv33yy7dfkl")).toBe("g1haethu…dfkl");
  });
});

describe("checks", () => {
  it("lists the same codes, in the same order, as the realm's policy package", () => {
    const src = readFileSync(new URL("../../gno/p/policy/policy.gno", import.meta.url), "utf8");
    const block = src.slice(src.indexOf("// Refusal codes"), src.indexOf("// Approval modes"));
    const codes = [...block.matchAll(/=\s*"([A-Z_]+)"/g)].map((m) => m[1]);
    expect(CHECKS.map((c) => c.code)).toEqual(codes);
  });

  it("a refusal passed every earlier check and never ran the later ones", () => {
    const r = checkResults("DENIED", "PER_TX_CAP_EXCEEDED");
    expect(r.slice(0, 6).every((x) => x === "passed")).toBe(true);
    expect(r[6]).toBe("failed");
    expect(r.slice(7).every((x) => x === "skipped")).toBe(true);
  });

  it("anything not refused by a check passed all 12", () => {
    for (const [s, reason] of [
      ["PAID", ""],
      ["PENDING_APPROVAL", ""],
      ["REJECTED", "AGENT_REVOKED"],
      ["DENIED", "TOO_MANY_PENDING"],
    ] as const) {
      expect(checkResults(s, reason).every((x) => x === "passed")).toBe(true);
    }
  });
});

function fakeFetch(replies: (() => Response | Promise<Response>)[]) {
  const calls: string[] = [];
  const impl = (async (_url: unknown, init?: RequestInit) => {
    calls.push(String(init?.body));
    const next = replies.shift();
    if (!next) throw new Error("no more replies");
    return next();
  }) as typeof fetch;
  return { impl, calls };
}

const ok = (data: string) => () =>
  new Response(
    // UTF-8 base64, as the node sends it: real pages carry ✅, … and the like.
    JSON.stringify({
      result: {
        response: { ResponseBase: { Data: Buffer.from(data, "utf8").toString("base64"), Error: null } },
      },
    }),
    { status: 200 },
  );

describe("rpc", () => {
  it("retries a node error, then answers", async () => {
    const f = fakeFetch([() => new Response("busy", { status: 503 }), ok("(1 uint64)")]);
    const rpc = new Rpc({ url: "http://x", fetchImpl: f.impl, backoffMs: 1 });
    expect(await rpc.query("vm/qeval", "x")).toBe("(1 uint64)");
    expect(f.calls).toHaveLength(2);
  });

  it("does not retry an error from the realm", async () => {
    const f = fakeFetch([
      () =>
        new Response(
          JSON.stringify({
            result: { response: { ResponseBase: { Error: { value: "name Nope not declared" } } } },
          }),
        ),
    ]);
    const rpc = new Rpc({ url: "http://x", fetchImpl: f.impl, backoffMs: 1 });
    await expect(rpc.query("vm/qeval", "x")).rejects.toMatchObject({ kind: "abci" });
    expect(f.calls).toHaveLength(1);
  });

  it("gives up after the last attempt with the real kind", async () => {
    const f = fakeFetch([0, 1, 2].map(() => () => Promise.reject(new TypeError("Failed to fetch"))));
    const rpc = new Rpc({ url: "http://x", fetchImpl: f.impl, backoffMs: 1, attempts: 3 });
    const err = await rpc.query("vm/qrender", "x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RpcError);
    expect((err as RpcError).kind).toBe("network");
    expect(f.calls).toHaveLength(3);
  });

  it("times out a hung request", async () => {
    const hang = () => new Promise<Response>(() => {});
    const impl = ((_u: unknown, init?: RequestInit) =>
      new Promise<Response>((_res, rej) => {
        init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
        void hang();
      })) as typeof fetch;
    const rpc = new Rpc({ url: "http://x", fetchImpl: impl, timeoutMs: 5, attempts: 1 });
    await expect(rpc.query("vm/qrender", "x")).rejects.toMatchObject({ kind: "timeout" });
  });
});

describe("decision times on v3", () => {
  // Answers by the path asked for: the job page, or any decision page (pay6's).
  function routed() {
    const paths: string[] = [];
    const impl = (async (_u: unknown, init?: RequestInit) => {
      const path = atob(JSON.parse(String(init?.body)).params.data).split(":")[1] ?? "";
      paths.push(path);
      return ok(path.includes("/pay/") ? fx("pay6") : fx("job1"))();
    }) as typeof fetch;
    return { impl, paths };
  }

  it("dates each decision from its own page, then from the cache", async () => {
    const r = routed();
    const t = new Tamias(new Rpc({ url: "http://x", fetchImpl: r.impl }), "gno.land/r/x/tamias/v3");
    const j = await t.job(1);
    expect(j?.decisions.map((d) => d.time)).toEqual(Array(6).fill(1796316191));
    expect(r.paths.filter((p) => p.includes("/pay/"))).toHaveLength(6);
    await t.job(1);
    expect(r.paths.filter((p) => p.includes("/pay/"))).toHaveLength(6); // decisions never change their time
  });

  it("shows the job without times when a decision page can't be read", async () => {
    const impl = (async (_u: unknown, init?: RequestInit) => {
      const path = atob(JSON.parse(String(init?.body)).params.data);
      if (path.includes("/pay/")) throw new TypeError("Failed to fetch");
      return ok(fx("job1"))();
    }) as typeof fetch;
    const t = new Tamias(
      new Rpc({ url: "http://x", fetchImpl: impl, attempts: 1 }),
      "gno.land/r/x/tamias/v3",
    );
    const j = await t.job(1);
    expect(j?.decisions).toHaveLength(6);
    expect(j?.decisions.every((d) => d.time === null)).toBe(true);
  });
});

describe("receipt lookup", () => {
  const t = new Tamias(
    new Rpc({ url: "http://x", fetchImpl: (() => Promise.reject(new Error("no"))) as typeof fetch }),
  );
  const agent = "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";

  it("refuses inputs that could change the expression, before any request", async () => {
    await expect(t.receipt(1, agent, 'x"); panic("')).rejects.toBeInstanceOf(RangeError);
    await expect(t.receipt(1, "g1nope", "op")).rejects.toBeInstanceOf(RangeError);
    await expect(t.receipt(0, agent, "op")).rejects.toBeInstanceOf(RangeError);
  });

  it("reads a receipt", async () => {
    const f = fakeFetch([
      ok('("PAID" string)\n("g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq" .uverse.address)\n(200000 int64)'),
    ]);
    const t2 = new Tamias(new Rpc({ url: "http://x", fetchImpl: f.impl }), "gno.land/r/x/tamias/v3");
    expect(await t2.receipt(1, agent, "smoke-1")).toEqual({
      state: "PAID",
      payee: "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq",
      amount: 200_000n,
    });
    expect(atob(JSON.parse(f.calls[0] ?? "{}").params.data)).toBe(
      `gno.land/r/x/tamias/v3.Receipt(1, "${agent}", "smoke-1")`,
    );
  });
});

describe("private realm pages (v5)", () => {
  it("reads the totals from a home page that lists no jobs", () => {
    const h = parseHome(fx("home-v5"));
    expect(h.jobs).toEqual([]);
    expect(h.totals).toEqual({ jobs: 2, agents: 3, decisions: 14, refusals: 7, paid: 2_150_000n });
  });
  it("reads one owner's jobs, and only those", () => {
    const o = parseOwner(fx("owner"));
    expect(o.owner).toBe("g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j");
    expect(o.jobs.map((j) => j.id)).toEqual([2, 1]);
    expect(o.jobs[0]).toEqual({
      id: 2,
      title: "Market research · week 49",
      owner: "g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j",
      status: "active",
      budget: 4_000_000n,
      spent: 1_800_000n,
      refusals: 5,
    });
  });
  it("an owner with no jobs has none", () => {
    expect(parseOwner(fx("owner-none")).jobs).toEqual([]);
  });
  it("refuses a page that is not an owner page", () => {
    expect(() => parseOwner(fx("home-v5"))).toThrow();
  });
});

describe("whose jobs are read", () => {
  function pages() {
    const paths: string[] = [];
    const impl = (async (_u: unknown, init?: RequestInit) => {
      const path = atob(JSON.parse(String(init?.body)).params.data).split(":")[1] ?? "";
      paths.push(path);
      if (path.startsWith("owner/")) return ok(fx("owner"))();
      return ok(path.includes("/pay/") ? fx("pay6") : fx("job1"))();
    }) as typeof fetch;
    return { impl, paths };
  }

  it("without a wallet, reads only the demo job", async () => {
    const r = pages();
    const t = new Tamias(new Rpc({ url: "http://x", fetchImpl: r.impl }), "gno.land/r/x/tamias/v5");
    const jobs = await t.visibleJobs(null, 2);
    expect(jobs).toHaveLength(1);
    expect(r.paths.filter((p) => !p.includes("/pay/"))).toEqual(["job/2"]);
  });

  it("with a wallet, reads the owner page, then only that owner's jobs", async () => {
    const r = pages();
    const t = new Tamias(new Rpc({ url: "http://x", fetchImpl: r.impl }), "gno.land/r/x/tamias/v5");
    const me = "g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j";
    await t.visibleJobs(me, 2);
    const reads = r.paths.filter((p) => !p.includes("/pay/"));
    expect(reads[0]).toBe(`owner/${me}`);
    expect(reads.slice(1).sort()).toEqual(["job/1", "job/2"]);
  });

  it("never asks for an owner page with a malformed address", async () => {
    const r = pages();
    const t = new Tamias(new Rpc({ url: "http://x", fetchImpl: r.impl }), "gno.land/r/x/tamias/v5");
    await expect(t.visibleJobs("g1nope/../x", 2)).rejects.toThrow();
    expect(r.paths).toEqual([]);
  });
});

describe("approvals are personal", () => {
  it("without a wallet, nothing is read and nothing waits", async () => {
    const paths: string[] = [];
    const impl = (async (_u: unknown, init?: RequestInit) => {
      paths.push(atob(JSON.parse(String(init?.body)).params.data));
      return ok(fx("job1"))();
    }) as typeof fetch;
    const t = new Tamias(new Rpc({ url: "http://x", fetchImpl: impl }), "gno.land/r/x/tamias/v5");
    expect(await t.held(null)).toEqual([]);
    expect(paths).toEqual([]);
  });

  it("with a wallet, lists held payments only in jobs it owns", async () => {
    const paths: string[] = [];
    const impl = (async (_u: unknown, init?: RequestInit) => {
      const path = atob(JSON.parse(String(init?.body)).params.data).split(":")[1] ?? "";
      paths.push(path);
      if (path.startsWith("owner/")) return ok(fx("owner"))();
      return ok(path.includes("/pay/") ? fx("pay6") : fx("job1"))();
    }) as typeof fetch;
    const t = new Tamias(new Rpc({ url: "http://x", fetchImpl: impl }), "gno.land/r/x/tamias/v5");
    const held = await t.held("g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j");
    expect(held.every((d) => d.outcome === "held")).toBe(true);
    expect(paths[0]).toBe("owner/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j");
  });
});
