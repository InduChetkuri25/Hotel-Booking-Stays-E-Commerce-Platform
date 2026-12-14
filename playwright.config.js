import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const baseURL = "http://localhost:3198";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js",
  workers: 1,
  use: {
    baseURL,
    launchOptions: existsSync("/usr/bin/chromium")
      ? { executablePath: "/usr/bin/chromium" }
      : {},
  },
  webServer: {
    command: "node server/index.js",
    url: baseURL + "/api/health",
    env: {
      PORT: "3198",
      PUBLIC_ORIGIN: baseURL,
      GOOGLE_CLIENT_ID: "",
      DATABASE_URL: "",
      SMTP_URL: "",
      SEED_DEMO: "true",
      NODE_ENV: "test",
      SECURE_COOKIE: "false",
      DATA_DIR: "test-results/site",
    },
  },
});
