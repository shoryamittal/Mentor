import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { randomUUID, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { mountAnalytics } from "../server/analytics.ts";
import { backups } from "../server/backup.ts";
import { record } from "../server/record.ts";
import { Redis } from "ioredis";

const url = "redis://127.0.0.1:" + Number(process.env.TEST_REDIS_PORT || 6379);
const db = new Redis(url);
await once(db, "ready");
const root = "delivery-test:" + randomUUID() + ":";
const prefix = root + "live:";
const clock = () => Date.now();
const files = new Map();
const vault = {
  files: async () => [...files.keys()],
  read: async (p) => files.get(p),
  write: async (p, d) => files.set(p, d),
};
const admin = randomBytes(32).toString("hex"),
  salt = randomBytes(32).toString("hex"),
  key = randomBytes(32),
  cron = randomBytes(32).toString("hex");
const backup = { vault, cron, key };
const app = express();
let client = mountAnalytics(app, { url, prefix, admin, salt, backup });
app.use(express.static("dist-render"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
const worker = backups(db, prefix, clock, vault, key);
async function clear(p) {
  assert.ok(p.startsWith(root));
  const keys = await db.keys(p + "*");
  if (keys.length) await db.del(...keys);
}
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  await expect.poll(() => files.size).toBe(1);
  const visitor = randomUUID();
  const send = (id, feature = "chat", at = Date.now()) =>
    fetch(base + "/api/analytics/event", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": id,
        "X-Event-Time": String(at),
      },
      body: JSON.stringify({ visitor, feature }),
    });
  const report = async () => {
    const result = await fetch(base + "/api/analytics/report", {
      headers: { Authorization: "Bearer " + admin },
    });
    assert.equal(result.status, 200);
    return result.json();
  };
  const id = randomUUID();
  assert.equal((await send("junk")).status, 400);
  const results = await Promise.all(Array.from({ length: 48 }, () => send(id)));
  assert.ok(results.every((r) => r.status === 202));
  assert.equal((await report()).days.at(-1).usage.chat.uses, 1);
  await clear(prefix);
  await worker.ensure();
  assert.equal((await report()).days.at(-1).usage.chat.uses, 1);
  assert.equal((await send(id)).status, 202);
  assert.equal((await report()).days.at(-1).usage.chat.uses, 1);
  await db.hset(worker.meta, "changed", Date.now() - 350000);
  await worker.run();
  assert.equal((await send(id)).status, 204);
  await clear(prefix);
  await worker.ensure();
  assert.equal((await send(id)).status, 204);
  assert.equal((await report()).days.at(-1).usage.chat.uses, 1);
  console.log(
    "48 duplicate requests, loss before snapshot, retry and receipt recovery passed",
  );

  // Wait for a real, coalesced early snapshot, with no manual backup call.
  const newID = randomUUID();
  assert.equal((await send(newID, "quiz")).status, 202);
  await expect
    .poll(async () => (await send(newID, "quiz")).status, {
      timeout: 12000,
      intervals: [600, 1000, 1500],
    })
    .toBe(204);
  assert.equal((await report()).days.at(-1).usage.quiz.uses, 1);
  console.log("Automatic early checkpoint and durable receipt confirmed");
  // Exhaust early snapshot slots so this section cannot be covered by
  // the three-second timer during a slow browser run.
  await db.hset(worker.meta, "early", 4);
  const page = await browser.newPage();
  const attempts = [];
  let fail = true;
  await page.route("**/api/analytics/event", async (route) => {
    const req = route.request();
    attempts.push({
      id: req.headers()["idempotency-key"],
      feature: req.postDataJSON().feature,
    });
    if (fail) return route.abort();
    return route.continue();
  });
  await page.goto(base);
  await page.getByText("Skip for now").click();
  await page.getByRole("button", { name: "Allow", exact: true }).click();
  const pending = () =>
    page.evaluate(() =>
      Object.keys(localStorage).filter((k) =>
        k.startsWith("council.pending.v1."),
      ),
    );
  await expect.poll(() => attempts.length).toBeGreaterThan(0);
  const original = attempts[0].id;
  assert.ok((await pending()).some((k) => k.endsWith(original)));
  fail = false;
  await page.reload();
  await expect
    .poll(() => attempts.filter((a) => a.id === original).length)
    .toBeGreaterThan(1);
  await expect.poll(() => report().then((r) => r.days.at(-1).visitors)).toBe(2);
  await page.context().setOffline(true);
  await page.locator(".duel-banner").click();
  await expect
    .poll(() => pending().then((rows) => rows.length))
    .toBeGreaterThan(2);
  await page.context().setOffline(false);
  await expect
    .poll(() => attempts.some((a) => a.feature === "duelView"))
    .toBe(true);
  const uses = async () =>
    (await report()).days.at(-1).usage.duelView?.uses ?? 0;
  await expect.poll(uses).toBe(1);
  // Simultaneous loss of the web process buffer and the live database.
  // Recreate the app with the same private snapshots and no local state.
  client.disconnect();
  await clear(prefix);
  const replacement = express();
  client = mountAnalytics(replacement, { url, prefix, admin, salt, backup });
  replacement.use(express.static("dist-render"));
  server.removeAllListeners("request");
  server.on("request", replacement);
  if (client.status !== "ready") await once(client, "ready");
  await expect.poll(uses).toBe(0);
  await page.reload();
  await expect.poll(uses).toBe(1);
  await page.reload();
  await expect
    .poll(() => attempts.filter((e) => e.feature === "duelView").length)
    .toBeGreaterThanOrEqual(3);
  assert.equal(await uses(), 1);
  assert.equal((await report()).days.at(-1).visitors, 2);
  console.log(
    "Browser recovered unsaved feature use after loss of both server copies, exactly once",
  );
  await page.keyboard.press("Escape");
  await page.getByLabel("Workspace settings").click();
  await page.getByText("Turn off analytics").click();
  assert.deepEqual(await pending(), []);
  await page.close();
  console.log(
    "Real browser network failure, reload, offline delivery and consent revocation passed",
  );

  // Deliver browser retries in reverse chronological order across midnight.
  const p = root + "queue:",
    meta = p + "backup";
  const init = () => db.hset(meta, "revision", 0, "saved", 0);
  await init();
  const now = Date.now(),
    day = 86400000,
    who = randomBytes(16).toString("hex");
  const entry = (offset, feature) => ({
    id: randomBytes(16).toString("hex"),
    visitor: who,
    at: now - offset * day,
    feature,
  });
  const events = [
    entry(0, "chat"),
    entry(2, "duel"),
    entry(1, "practice"),
    entry(2, "action"),
  ];
  for (const event of [...events, ...events])
    await record(db, p, meta, event, now);
  const totals = async () =>
    Promise.all(
      [2, 1, 0].map((i) =>
        db.hgetall(
          p + "d:" + new Date(now - day * i).toISOString().slice(0, 10),
        ),
      ),
    );
  const expected = await totals();
  assert.deepEqual(
    expected.map((x) => [x.visitors, x.returning || "0", x.previous || "0"]),
    [
      ["1", "0", "0"],
      ["1", "1", "1"],
      ["1", "1", "1"],
    ],
  );
  assert.equal(expected[0]["back:duel"], "1");
  assert.equal(expected[1]["back:practice"], "1");
  assert.equal(expected[2].chat, "1");
  await clear(p);
  await init();
  for (const event of [...events].reverse())
    await record(db, p, meta, event, now);
  assert.deepEqual(await totals(), expected);
  console.log("Out-of-order UTC cohorts, features and duplicate replay passed");
} finally {
  await browser.close();
  server.close();
  client.disconnect();
  await clear(root);
  db.disconnect();
}
