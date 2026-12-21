import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://127.0.0.1:8787",
        ws: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("/node_modules/@react-three/rapier/")) return "physics";
          if (id.includes("@dimforge/rapier3d-compat")) {
            return "rapier-wasm";
          }
          if (
            id.includes("/node_modules/react/") ||
            id.includes("/node_modules/react-dom/") ||
            id.includes("/node_modules/scheduler/") ||
            id.includes("/node_modules/zustand/") ||
            id.includes("/node_modules/lucide-react/")
          ) {
            return "ui-vendor";
          }
          if (
            id.includes("/node_modules/three/") ||
            id.includes("/node_modules/three-stdlib/") ||
            id.includes("/node_modules/@react-three/") ||
            id.includes("/node_modules/troika-") ||
            id.includes("/node_modules/suspend-react/") ||
            id.includes("/node_modules/maath/")
          ) {
            return "three-vendor";
          }
          return undefined;
        },
      },
    },
  },
});
