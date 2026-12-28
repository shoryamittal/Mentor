// Exercise the production server and a temporary browser, with loopback
// storage and an owner key generated for this test alone.
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const port = 10586;
const site = "http://127.0.0.1:" + port;
const key = randomBytes(32).toString("hex");
const start = Date.now();
const child = spawn(
  process.execPath,
  ["--max-old-space-size=96", "--expose-gc", "scripts/serve-render.mjs"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(port),
      RENDER: "true",
      ANALYTICS_BLOB_TOKEN: "",
      ANALYTICS_REDIS_URL:
        "redis://127.0.0.1:" +
        Number(process.env.TEST_REDIS_PORT || 6379) +
        "/12",
      ANALYTICS_ADMIN_KEY: key,
      ANALYTICS_SALT: randomBytes(32).toString("hex"),
    },
  },
);
const health = () => fetch(site + "/healthz").then((r) => r.json());
let browser;
try {
  await expect
    .poll(
      async () => {
        if (child.exitCode !== null) throw Error("App failed to start");
        return fetch(site + "/analytics")
          .then((r) => r.status)
          .catch(() => 0);
      },
      { timeout: 20000, intervals: [50, 100, 200] },
    )
    .toBe(200);
  console.log("Dashboard HTTP ready after", Date.now() - start, "ms");
  assert.equal((await health()).modelState, "idle");
  browser = await chromium.launch({
    executablePath: existsSync("/usr/bin/chromium")
      ? "/usr/bin/chromium"
      : undefined,
  });
  const page = await browser.newPage({ viewport: { width: 375, height: 845 } });
  await page.goto(site + "/analytics/");
  const field = page.getByLabel("Owner key");
  await page.getByText("Where do I find my owner key?").click();
  await expect(page.getByText("ANALYTICS_ADMIN_KEY")).toBeVisible();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const login = async () => {
    await field.fill(key);
    await page.getByRole("button", { name: "Open dashboard" }).click();
  };
  let attempts = 0;
  await page.route("**/api/analytics/report", async (route) => {
    assert.ok(route.request().headers().authorization === "Bearer " + key);
    attempts++;
    if (attempts <= 2)
      return route.fulfill({
        status: 502,
        contentType: "text/html",
        body: "Bad Gateway",
      });
    return route.continue();
  });
  await login();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(field).toBeEnabled();
  await delay(2200);
  assert.equal(attempts, 1);
  await login();
  await expect(page.getByRole("status")).toContainText(
    "Connecting to analytics",
  );
  await page.locator(".dash-table").waitFor({ timeout: 15000 });
  assert.equal(attempts, 3);
  assert.equal((await health()).modelState, "idle");
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect.poll(() => attempts).toBe(4);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(field).toHaveValue("");
  assert.ok(
    !(
      await page.evaluate(() =>
        JSON.stringify({ ...localStorage, ...sessionStorage }),
      )
    ).includes(key),
  );
  assert.equal((await fetch(site + "/")).status, 200);
  await expect
    .poll(async () => (await health()).modelState, { timeout: 45000 })
    .toBe("ready");
  console.log(
    "Owner sign-in, 502 retry, cancellation, refresh, logout and independent model warmup passed.",
  );
} finally {
  await browser?.close();
  child.kill("SIGTERM");
}
