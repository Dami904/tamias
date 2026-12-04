// Deploys the Tavern Shop (seller/) to Render as a free web service built from the public GitHub repo.
// Reads RENDER_API_KEY from the repo's .env inside this process only; the key is never printed or logged.
// Idempotent: reuses the service if one with the same name exists, and then triggers a fresh deploy.
// Needs a Render account key, so it never runs in CI.
// Usage: node scripts/deploy-render.mjs
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const key = process.env.RENDER_API_KEY;
if (!key) throw new Error("RENDER_API_KEY is not set (in .env or the environment)");

const NAME = "tamias-tavern-shop";
const REPO = "https://github.com/Dami904/tamias";
const SHOP = "g1dsg60fntr3zjlqt44x8ua0rtzcaxyypjsal4cq";
const REALM = "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5";

async function api(method, path, body) {
  const res = await fetch(`https://api.render.com/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Render ${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const owners = await api("GET", "/owners?limit=20");
const owner = owners[0]?.owner;
if (!owner) throw new Error("no Render workspace for this key");
console.log(`workspace: ${owner.name}`);

const found = (await api("GET", `/services?name=${NAME}&limit=20`)).map((x) => x.service);
let svc = found.find((s) => s.name === NAME);
if (svc) {
  console.log(`service exists: ${svc.id}; setting the realm and triggering a deploy`);
  await api("PUT", `/services/${svc.id}/env-vars/TAMIAS_REALM`, { value: REALM });
  await api("POST", `/services/${svc.id}/deploys`, { clearCache: "do_not_clear" });
} else {
  const created = await api("POST", "/services", {
    type: "web_service",
    name: NAME,
    ownerId: owner.id,
    repo: REPO,
    branch: "main",
    autoDeploy: "yes",
    envVars: [
      { key: "SHOP_ADDRESS", value: SHOP },
      { key: "TAMIAS_REALM", value: REALM },
      { key: "NODE_VERSION", value: "22" },
    ],
    serviceDetails: {
      runtime: "node",
      plan: "free",
      region: "frankfurt",
      healthCheckPath: "/",
      envSpecificDetails: {
        buildCommand:
          "npm i -g pnpm@11.21.0 && pnpm install --frozen-lockfile --filter @tamias/seller... && pnpm --filter @tamias/seller build",
        startCommand: "cd seller && node dist/main.js",
      },
    },
  });
  svc = created.service;
  console.log(`created: ${svc.id}`);
}
console.log(`url: ${svc.serviceDetails?.url ?? "(see the Render dashboard)"}`);
console.log(`dashboard: ${svc.dashboardUrl ?? ""}`);
