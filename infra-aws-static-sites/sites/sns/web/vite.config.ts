import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "../dist",
    emptyOutDir: false,
    sourcemap: false,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "https://sns.aws.shdkej.com",
        changeOrigin: true,
      },
      "/data/ref-thumbs": {
        target: "https://sns.aws.shdkej.com",
        changeOrigin: true,
      },
    },
  },
});
