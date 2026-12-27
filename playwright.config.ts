import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  use: {
    baseURL: "http://127.0.0.1:3344",
    launchOptions: {
      executablePath: existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : undefined,
    },
  },
  webServer: {
    command: "node server/index.ts",
    env: {
      HOST: "127.0.0.1",
      PORT: "3344",
      DB_PATH: ":memory:",
      OPENAI_API_KEY: "",
      LOCAL_AI: "off",
    },
    url: "http://127.0.0.1:3344/api/data",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { viewport: { width: 375, height: 800 } } },
  ],
});
