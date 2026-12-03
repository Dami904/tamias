// End-to-end: an agent buys from the Tavern Shop and pays through Tamias on Onyx.
// Needs the shop running (pnpm --filter @tamias/seller dev) and the maintainer's
// testnet agent key in WSL (scripts/live-pay.sh). Never runs in CI.
// Usage: node scripts/live-shop.mjs [sku] [jobId]
import { execFileSync } from "node:child_process";

const base = process.env.SHOP_URL ?? "http://localhost:8787";
const agent = process.env.AGENT_ADDRESS ?? "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
const sku = process.argv[2] ?? "joke";
const job = process.argv[3] ?? "1";

// A GET is safe to repeat; retry once if a kept-alive socket was closed
// by the server while we waited for the chain.
const get = async (path, claim, tries = 2) => {
  try {
    const res = await fetch(`${base}${path}`, { headers: claim ? { "x-tamias-claim": claim } : {} });
    return { status: res.status, body: await res.json() };
  } catch (e) {
    if (tries > 1 && e?.cause?.code === "ECONNRESET") return get(path, claim, tries - 1);
    throw e;
  }
};
const show = (label, r) => console.log(`${label}: HTTP ${r.status} ${JSON.stringify(r.body)}`);

const offer = await get(`/item/${sku}`);
show("1) ask for the item", {
  status: offer.status,
  body: {
    error: offer.body.error,
    op: offer.body.op,
    price_ugnot: offer.body.price_ugnot,
    payee: offer.body.payee,
  },
});
if (offer.status !== 402) process.exit(1);
const { op, price_ugnot, payee, claim_token } = offer.body;
const claim = `job=${job}; agent=${agent}; op=${op}; token=${claim_token}`;
// Keep the claim before paying: without it a paid offer cannot be collected.
console.log(`   claim header (keep until served): ${claim}`);

show("2) claim before paying", await get(`/item/${sku}`, claim));

console.log("3) agent pays through Tamias on Onyx:");
const wslPath = new URL("./live-pay.sh", import.meta.url).pathname.replace(
  /^\/([A-Za-z]):/,
  (_m, d) => `/mnt/${d.toLowerCase()}`,
);
console.log(
  execFileSync(
    "wsl",
    ["-d", "Ubuntu", "-e", "bash", wslPath, job, op, payee, String(price_ugnot), `tavern shop ${sku}`],
    {
      encoding: "utf8",
    },
  ).trim(),
);

show("4) claim after paying", await get(`/item/${sku}`, claim));
show("5) same claim again", await get(`/item/${sku}`, claim));
show(
  "6) someone who only saw the op on-chain",
  await get(`/item/${sku}`, `job=${job}; agent=${agent}; op=${op}; token=guessed`),
);
