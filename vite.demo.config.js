import { resolve } from "node:path";
import config from "./vite.config.js";
export default {
  ...config,
  base: "./",
  plugins: [
    ...config.plugins,
    {
      name: "demo-database",
      enforce: "pre",
      resolveId(source, importer) {
        if (
          importer?.startsWith(resolve("server") + "/") &&
          ["./db.js", "./photo.js"].includes(source)
        )
          return resolve("demo", source);
      },
    },
  ],
  define: {
    "process.env.LOYALTY_INR_PER_POINT": "undefined",
    "process.env.LOYALTY_DAYS": "undefined",
    "process.env.LOYALTY_PERCENT": "undefined",
  },
  build: {
    ...config.build,
    rolldownOptions: { input: resolve("src/index.html") },
    outDir: "../dist-demo",
  },
};
