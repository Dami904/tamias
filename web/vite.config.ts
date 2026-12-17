import { defineConfig, loadEnv } from "vite";
import { checkOverrides } from "./src/network";

// JSX is compiled by Vite's own esbuild (no Babel plugin, fewer dependencies).
// Absolute asset paths: pages live at paths like /app/job/2, and the host
// serves index.html for each of them (public/vercel.json).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  checkOverrides(env.VITE_TAMIAS_RPC, env.VITE_TAMIAS_CHAIN_ID);
  return {
    base: "/",
    esbuild: { jsx: "automatic" },
    server: { port: 5173 },
  };
});
