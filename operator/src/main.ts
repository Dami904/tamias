// Usage:
//   pnpm --filter @tamias/operator dev "Buy me a joke and a rumour from http://localhost:8787"
//   pnpm --filter @tamias/operator dev --scripted joke,rumour
// GEMINI_API_KEY must be set in the environment for the model mode.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Event, SYSTEM, runAgent, runScripted } from "./agent.js";
import { commandSigner, rpcReader } from "./chain.js";
import { loadConfig } from "./config.js";
import { Journal } from "./journal.js";
import { GeminiModel } from "./llm.js";
import { ShopClient } from "./shop.js";
import { Tools, declarations } from "./tools.js";

// Load the repo's .env (gitignored) if present, e.g. GEMINI_API_KEY.
// Variables already set in the environment win.
const envFile = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const cfg = loadConfig();
const tools = new Tools({
  cfg,
  shop: new ShopClient(cfg.shops),
  journal: new Journal(cfg.journalFile),
  read: rpcReader(cfg.rpc),
  sign: commandSigner(cfg.payCommand),
});

const show = (e: Event) => {
  if (e.kind === "call") console.log(`→ ${e.name}(${JSON.stringify(e.args)})`);
  if (e.kind === "result") console.log(`  ${JSON.stringify(e.result).slice(0, 400)}`);
  if (e.kind === "final") console.log(`\n${e.text}`);
};

const args = process.argv.slice(2);
const shop = cfg.shops[0] ?? "";
if (args[0] === "--scripted") {
  await runScripted(shop, (args[1] ?? "joke").split(","), tools, show);
} else {
  if (!cfg.geminiKey) {
    console.error("Set GEMINI_API_KEY (or use --scripted joke,rumour).");
    process.exit(2);
  }
  const goal = args.join(" ") || `Buy a joke from ${shop} if the budget allows.`;
  const model = new GeminiModel(cfg.geminiKey, cfg.geminiModel, SYSTEM, declarations);
  await runAgent(`${goal}\nAllowed shops: ${cfg.shops.join(", ")}`, model, tools, cfg.maxSteps, show);
}
console.log(`\nSpent this run: ${tools.spentThisRun} ugnot`);
