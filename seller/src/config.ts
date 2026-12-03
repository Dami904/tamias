import { ADDRESS_RE, REALM_RE } from "./receipt.js";

export type Config = {
  port: number;
  self: string; // the shop's own Gno address: payments must go here
  realm: string;
  rpc: string;
  dataFile: string;
  rpcTimeoutMs: number;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const self = env.SHOP_ADDRESS ?? "";
  if (!ADDRESS_RE.test(self)) throw new Error("SHOP_ADDRESS must be the shop's g1... address");
  const realm = env.TAMIAS_REALM ?? "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2";
  if (!REALM_RE.test(realm)) throw new Error("TAMIAS_REALM is not a realm path");
  const rpc = env.GNO_RPC ?? "https://rpc.onyx.testnets.gno.land:443";
  if (!/^https?:\/\//.test(rpc)) throw new Error("GNO_RPC must be an http(s) URL");
  return {
    port: Number(env.PORT ?? 8787),
    self,
    realm,
    rpc,
    dataFile: env.SHOP_DATA_FILE ?? "data/offers.json",
    rpcTimeoutMs: Number(env.RPC_TIMEOUT_MS ?? 8000),
  };
}
