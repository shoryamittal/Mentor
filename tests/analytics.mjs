// Run against an isolated loopback Redis/Valkey with the Render browser build.
import { chromium, expect } from "@playwright/test";
import { randomUUID, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import express from "express";
import { mountAnalytics } from "../server/analytics.ts";
const app = express();
let now = Date.parse("2027-12-29T23:58:00Z");
const admin = randomBytes(32).toString("hex");
const prefix = "test:" + randomUUID() + ":";
const db = mountAnalytics(app, {
  url: "redis://127.0.0.1:" + Number(process.env.TEST_REDIS_PORT || 6379),
  admin,
  salt: randomBytes(32).toString("hex"),
  clock: () => now,
  prefix,
});
app.get("/analytics", (_, res) =>
  res.sendFile("dist-render/index.html", { root: process.cwd() }),
);
app.use(express.static("dist-render"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port;
const submit = (visitor, feature = "visit", extra = {}, headers = {}) =>
  fetch(url + "/api/analytics/event", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ visitor, feature, ...extra }),
  });
const report = (password = admin) =>
  fetch(url + "/api/analytics/report", {
    headers: { Authorization: "Bearer " + password },
  });
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  if (db.status !== "ready")
    await once(db, "ready", { signal: AbortSignal.timeout(6000) });
  const a = randomUUID(),
    b = randomUUID(),
    c = randomUUID();
  assert.equal((await fetch(url + "/api/analytics/report")).status, 401);
  assert.equal((await report("no")).status, 401);
  assert.equal((await submit(a, "visit", { text: "sensitive" })).status, 400);
  assert.equal((await submit(a, "free text")).status, 400);
  assert.equal((await submit("someone")).status, 400);
  assert.equal(
    (await submit(a, "chat", {}, { origin: "https://other.invalid" })).status,
    403,
  );
  for (const name of ["dnt", "sec-gpc"])
    assert.equal((await submit(a, "visit", {}, { [name]: "1" })).status, 204);
  assert.equal((await (await report()).json()).days.at(-1).visitors, 0);
  const responses = await Promise.all(
    Array.from({ length: 40 }, (_, i) => submit(a, i % 2 ? "visit" : "duel")),
  );
  assert.ok(responses.every((r) => r.status === 204));
  await submit(b, "chat");
  now += 86400000;
  await submit(a, "chat");
  await submit(c, "round");
  now += 86400000;
  await submit(b, "practice");
  await submit(b, "chat");
  await submit(a, "chat");
  await submit(a, "chat");
  const response = await report();
  assert.equal(response.headers.get("cache-control"), "no-store");
  const stats = await response.json();
  assert.equal(stats.days.length, 90);
  assert.deepEqual(
    stats.days.slice(-3).map((d) => [d.visitors, d.returning, d.previous]),
    [
      [2, 0, 0],
      [2, 1, 1],
      [2, 2, 1],
    ],
  );
  assert.deepEqual(stats.days.at(-3).usage.duel, {
    uses: 20,
    users: 1,
    back: 1,
  });
  assert.deepEqual(stats.days.at(-1).usage.chat, {
    uses: 3,
    users: 2,
    back: 0,
  });
  assert.equal(stats.days.at(-2).usage.round.back, 0);
  assert.equal(stats.days.at(-2).usage.chat.back, 1);
  for (const visitor of [a, b, c]) {
    assert.ok(!JSON.stringify(stats).includes(visitor));
    assert.ok(!(await db.keys(prefix + "*")).join().includes(visitor));
  }
  for (const key of await db.keys(prefix + "*"))
    assert.ok((await db.ttl(key)) > 0);
  console.log(
    "Concurrent deduplication, return cohorts, privacy, expiry and access checks passed",
  );
  now += 86400000;
  for (const width of [375, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 820 } });
    page.setDefaultTimeout(15000);
    const events = [],
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (r.url().endsWith("/event")) events.push(r.postDataJSON());
    });
    await page.goto(url);
    await page.getByText("Skip for now").click();
    await page.getByText("No thanks", { exact: true }).click();
    await page.reload();
    await page.locator(".duel-banner").click();
    await page.keyboard.press("Escape");
    assert.equal(events.length, 0);
    if (!(await page.locator("aside").isVisible()))
      await page.getByLabel("Toggle sidebar").click();
    await page.getByLabel("Workspace settings").click();
    await page.getByText("Turn on analytics").click();
    await page.keyboard.press("Escape");
    if (width < 600) await page.keyboard.press("Escape");
    await page.reload();
    await page.locator(".duel-banner").click();
    await page.locator(".duel-paths button").first().click();
    await page.getByText("Save action", { exact: true }).click();
    await expect.poll(() => events.map((e) => e.feature)).toContain("action");
    for (const e of events)
      assert.deepEqual(Object.keys(e).sort(), ["feature", "visitor"]);
    assert.equal(new Set(events.map((e) => e.visitor)).size, 1);
    assert.equal(events.filter((e) => e.feature === "duel").length, 1);
    await page.goto(url + "/analytics");
    const field = page.getByLabel("Owner key");
    await field.fill("bad");
    await page.getByRole("button", { name: "Open dashboard" }).click();
    await page.getByRole("alert").waitFor();
    await field.fill(admin);
    await page.getByRole("button", { name: "Open dashboard" }).click();
    await page.locator(".dash-table").waitFor();
    await expect(page.locator(".dash-stats strong").first()).toHaveText(
      width === 375 ? "1" : "2",
    );
    await expect(
      page.locator(".feature-row").filter({ hasText: "Daily Duel completed" }),
    ).toContainText("100% back next day");
    await page.getByText("90 days", { exact: true }).click();
    await expect(page.locator(".column")).toHaveCount(90);
    await page.getByText("30 days", { exact: true }).click();
    await page.getByRole("button", { name: /2027-12-31/ }).click();
    await expect(page.locator(".dash-stats strong")).toHaveText([
      "2",
      "0",
      "2",
      "50%",
    ]);
    await expect(page.locator(".feature-row").first()).toContainText(
      "Council chat",
    );
    await expect(page.locator(".feature-row").first()).toContainText("3 · 2");
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const download = page.waitForEvent("download");
    await page.getByText("Export CSV").click();
    const csv = await readFile(await (await download).path(), "utf8");
    assert.match(csv, /2027-12-31,2,0,2,1,2,/);
    assert.equal(csv.split("\r\n").length, 31);
    assert.ok(!csv.includes(admin) && !csv.includes(events[0].visitor));
    assert.ok(
      !JSON.stringify(
        await page.evaluate(() => ({ ...localStorage, ...sessionStorage })),
      ).includes(admin),
    );
    if (process.env.SHOT_DIR)
      await page.screenshot({
        path: process.env.SHOT_DIR + "/dashboard-" + width + ".jpg",
      });
    await page.getByText("Sign out").click();
    await expect(field).toBeVisible();
    await page.goto(url);
    await page.locator(".duel-banner").waitFor();
    if (!(await page.locator("aside").isVisible()))
      await page.getByLabel("Toggle sidebar").click();
    await page.getByLabel("Workspace settings").click();
    await page.getByText("Turn off analytics").click();
    await page.keyboard.press("Escape");
    const before = events.length;
    await page.reload();
    await page.locator(".duel-banner").click();
    await page.locator(".duel-reveal").waitFor();
    assert.equal(events.length, before);
    assert.equal(
      await page.evaluate(() => localStorage.getItem("council.analytics.v1")),
      "off",
    );
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      "Consent, event allowlist, dashboard sign-in, chart drilldown and CSV passed",
      width,
    );
  }
  const privatePage = await browser.newPage();
  await privatePage.addInitScript(() =>
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true }),
  );
  let privateCalls = 0;
  privatePage.on("request", (r) => {
    if (r.url().endsWith("/event")) privateCalls++;
  });
  await privatePage.addInitScript(() =>
    localStorage.setItem("council.analytics.v1", crypto.randomUUID()),
  );
  await privatePage.goto(url);
  await privatePage.getByText("Skip for now").click();
  await privatePage.locator(".duel-banner").waitFor();
  await expect(privatePage.getByText("Allow", { exact: true })).toHaveCount(0);
  await privatePage.locator(".duel-banner").click();
  await privatePage.locator(".duel-paths").waitFor();
  assert.equal(privateCalls, 0);
  console.log("Opt-out and browser privacy overrides passed");
} finally {
  await browser.close();
  if (db.status === "ready") {
    const keys = await db.keys(prefix + "*");
    if (keys.length) await db.del(...keys);
  }
  db.disconnect();
  server.close();
}
