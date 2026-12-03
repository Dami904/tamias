import { defineConfig } from "vite";

// JSX is compiled by Vite's own esbuild (no Babel plugin, fewer dependencies).
// base "./" so the built site works from any folder (GitHub Pages, a static host, a file server).
export default defineConfig({
  base: "./",
  esbuild: { jsx: "automatic" },
  server: { port: 5173 },
});
