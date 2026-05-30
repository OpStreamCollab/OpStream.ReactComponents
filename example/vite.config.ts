import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Run the demo straight against the library source — no build step needed.
    alias: {
      "opstream-react": path.resolve(here, "../src/index.ts"),
    },
  },
  server: {
    port: 5175,
    open: "/",
    proxy: {
      // Point at your running OpStream server (the samples use :5555).
      "/collab": { target: "http://localhost:5555", changeOrigin: true, ws: true },
    },
  },
});
