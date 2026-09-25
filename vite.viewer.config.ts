import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  root: "apps/viewer",
  base: "./",
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: "../../dist/viewer",
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 1800,
  },
});
