import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
const standalone = process.env.TEST_STATIC === "1";
// A distro can ship a wrapper whose Chromium binary is missing. Use the
// Playwright-managed browser unless the system executable can actually start.
const systemChromium = "/usr/bin/chromium";
const systemAvailable =
  existsSync(systemChromium) &&
  spawnSync(systemChromium, ["--version"], {
    stdio: "ignore",
    timeout: 10000,
  }).status === 0;
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  use: {
    baseURL: standalone ? "http://127.0.0.1:3345" : "http://127.0.0.1:3344",
    launchOptions: {
      executablePath: systemAvailable ? systemChromium : undefined,
    },
  },
  webServer: standalone
    ? {
        command: "node tests/serve-static.mjs",
        url: "http://127.0.0.1:3345",
      }
    : {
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
