import { resolve } from "node:path";
import demo from "./vite.demo.config.js";

export default {
  ...demo,
  define: { ...demo.define, "import.meta.env.STAYNEST_ANDROID": "true" },
  build: {
    ...demo.build,
    target: "chrome108",
    outDir: "../dist-android",
    rolldownOptions: { input: resolve("src/mobile.html") },
  },
};
