// The web app's configured client: the realm and RPC from config.ts, and the
// client's structured events sent to the browser console.
import { Rpc, Tamias, setLogger } from "tamias-client";
import { REALM, RPC_URL } from "../config";
import { log } from "../log";

setLogger(log);

export const rpc = new Rpc({ url: RPC_URL });
export const tamias = new Tamias(rpc, REALM);
export { ADDR_RE, OP_RE, type Receipt } from "tamias-client";
