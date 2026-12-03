import { loadConfig } from "./config.js";
import { log } from "./log.js";
import { createShop } from "./server.js";
import { OfferStore } from "./store.js";

const cfg = loadConfig();
const store = new OfferStore(cfg.dataFile);
createShop({ cfg, store }).listen(cfg.port, () => {
  log("info", "listening", { port: cfg.port, payee: cfg.self, realm: cfg.realm, rpc: cfg.rpc });
});
