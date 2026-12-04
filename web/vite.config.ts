import { defineConfig } from "vite";

// JSX is compiled by Vite's own esbuild (no Babel plugin, fewer dependencies).
// Absolute asset paths: pages live at paths like /app/job/2, and the host
// serves index.html for each of them (public/vercel.json).
export default defineConfig({
  base: "/",
  esbuild: { jsx: "automatic" },
  server: { port: 5173 },
});
