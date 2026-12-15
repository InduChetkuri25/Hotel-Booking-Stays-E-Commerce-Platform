import { prepareMedia } from "./scripts/assets.mjs";
await prepareMedia();
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  root: "src",
  publicDir: "../.staynest-media",
  plugins: [react(), tailwind()],
  build: {
    rolldownOptions: {
      input: {
        marketplace: resolve("src/index.html"),
        traveller: resolve("src/mobile.html"),
      },
    },
    outDir: "../dist",
    emptyOutDir: true,
  },
});
