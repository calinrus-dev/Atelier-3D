import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  root: "apps/desktop",
  base: "./",
  plugins: [react()],
  publicDir: "../../public",
  server: {
    watch: {
      ignored: [
        "**/src-tauri/**",
        "**/Selector Starly/**",
        "**/dist/**",
        "**/examples/**",
      ],
    },
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
    fs: { allow: ["../.."] },
  },
  build: {
    outDir: "../../dist/desktop",
    emptyOutDir: true,
    target: "chrome120",
    chunkSizeWarningLimit: 1800,
  },
});
