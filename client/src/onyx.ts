/** The live deployment on the Onyx testnet. Every reader takes these as defaults and accepts others. */
export const ONYX = {
  rpc: "https://rpc.onyx.testnets.gno.land:443",
  realm: "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5",
  policy: "gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2",
  chainId: "onyx-1",
  gnoweb: "https://onyx.testnets.gno.land",
} as const;
