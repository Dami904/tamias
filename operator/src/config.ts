import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ADDRESS_RE = /^g1[02-9ac-hj-np-z]{38}$/;
export const OP_RE = /^[A-Za-z0-9._:-]{1,64}$/;
export const SKU_RE = /^[a-z0-9-]{1,32}$/;
export const REALM_RE = /^gno\.land\/r\/[a-z0-9_/]+$/;

export type Config = {
  shops: string[]; // allowed shop origins; nothing else is ever fetched (no SSRF)
  realm: string;
  rpc: string;
  job: string;
  agent: string;
  payCommand: string[]; // argv prefix; gets <job> <op> <payee> <amount> <memo>
  maxSpend: bigint; // local cap for one run, on top of the realm's own limits
  maxPrice: bigint; // never pay more than this for one item
  journalFile: string;
  geminiKey: string | undefined;
  geminiModel: string;
  maxSteps: number;
};

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

// The signer must use the realm, RPC and chain this operator reads, so they are
// passed on the command line (WSL does not inherit the environment).
function defaultPayCommand(realm: string, rpc: string, chainId: string): string[] {
  const env = ["env", `TAMIAS_REALM=${realm}`, `GNO_RPC=${rpc}`, `GNO_CHAIN_ID=${chainId}`];
  const script = resolve(repoRoot, "scripts", "live-pay.sh");
  if (process.platform === "win32") {
    const wsl = script
      .replace(/^([A-Za-z]):\\/, (_m, d: string) => `/mnt/${d.toLowerCase()}/`)
      .replaceAll("\\", "/");
    return ["wsl", "-d", "Ubuntu", "-e", ...env, "bash", wsl];
  }
  return [...env, "bash", script];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const shops = (env.SHOP_ORIGINS ?? "http://localhost:8787").split(",").map((s) => new URL(s.trim()).origin);
  const realm = env.TAMIAS_REALM ?? "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5";
  const agent = env.AGENT_ADDRESS ?? "g1087raw2zjyk5alqp8v0ggsjldnavvan8387mka";
  const job = env.TAMIAS_JOB ?? "1";
  if (!REALM_RE.test(realm)) throw new Error("TAMIAS_REALM is not a realm path");
  if (!ADDRESS_RE.test(agent)) throw new Error("AGENT_ADDRESS is not a g1 address");
  if (!/^[1-9][0-9]{0,19}$/.test(job)) throw new Error("TAMIAS_JOB must be a job id");
  const rpc = env.GNO_RPC ?? "https://rpc.onyx.testnets.gno.land:443";
  if (env.GNO_RPC && !env.GNO_CHAIN_ID && !env.PAY_COMMAND)
    throw new Error("GNO_RPC needs GNO_CHAIN_ID, so payments are signed for the chain that is read");
  const chainId = env.GNO_CHAIN_ID ?? "onyx-1";
  return {
    shops,
    realm,
    rpc,
    job,
    agent,
    payCommand: env.PAY_COMMAND
      ? (JSON.parse(env.PAY_COMMAND) as string[])
      : defaultPayCommand(realm, rpc, chainId),
    maxSpend: BigInt(env.OPERATOR_MAX_SPEND_UGNOT ?? "1000000"),
    maxPrice: BigInt(env.OPERATOR_MAX_PRICE_UGNOT ?? "600000"),
    journalFile: env.OPERATOR_JOURNAL ?? resolve(repoRoot, "operator", "data", "journal.json"),
    geminiKey: env.GEMINI_API_KEY || undefined,
    geminiModel: env.GEMINI_MODEL ?? "gemini-3.1-flash-lite,gemini-3.5-flash,gemini-flash-latest",
    maxSteps: Number(env.OPERATOR_MAX_STEPS ?? 16),
  };
}
