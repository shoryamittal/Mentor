// Start a disposable, loopback-only Redis without persistence. Never use a
// database URL, a real visitor, or a production token in this test.
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as pause } from "node:timers/promises";
import express from "express";
import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { mountAnalytics } from "../server/analytics.ts";
import { backups, openBackup } from "../server/backup.ts";
import daily from "../backup-clock/api/daily.mjs";

const socket = createServer().listen(0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port;
socket.close();
await once(socket, "close");
async function startRedis() {
  const redis = spawn(process.env.REDIS_SERVER || "redis-server", [
    "--port",
    String(port),
    "--bind",
    "127.0.0.1",
    "--save",
    "",
    "--appendonly",
    "no",
  ]);
  await new Promise((resolve, reject) => {
    redis.on("error", reject);
    redis.on("exit", () => reject(Error("Redis stopped")));
    redis.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("Ready to accept connections")) resolve();
    });
  });
  return redis;
}
async function stopRedis() {
  const done = once(child, "exit");
  child.kill("SIGTERM");
  await done;
}
let child = await startRedis();
const admin = randomBytes(32).toString("hex"),
  cron = randomBytes(32).toString("hex"),
  key = randomBytes(32),
  salt = randomBytes(32).toString("hex");
const prefix = "restore:" + randomUUID() + ":";
let now = (Math.floor(Date.now() / 86400000) + 1) * 86400000,
  offline = false,
  corruptRead = false;
const clock = () => now;
const files = new Map();
const vault = {
  async files() {
    if (offline) throw Error();
    return [...files.keys()];
  },
  async read(path) {
    if (offline) throw Error();
    return corruptRead ? Buffer.alloc(100) : Buffer.from(files.get(path));
  },
  async write(path, bytes, days) {
    if (offline) throw Error();
    assert.ok(!files.has(path));
    assert.equal(days, path.includes("/daily/") ? 7 : 1);
    files.set(path, Buffer.from(bytes));
  },
};
const app = express();
const config = { url: "redis://127.0.0.1:" + port, admin, clock, salt, prefix };
let db = mountAnalytics(app, config);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port + "/api/analytics/";
const a = randomUUID();
const send = (endpoint, token = "", visitor = a, feature = "chat") =>
  fetch(url + endpoint, {
    method: endpoint === "report" ? "GET" : "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body:
      endpoint === "event" ? JSON.stringify({ visitor, feature }) : undefined,
  });
const report = async () => {
  const result = await send("report", admin);
  assert.equal(result.status, 200);
  return result.json();
};
const record = async (visitor = a) =>
  assert.equal((await send("event", "", visitor)).status, 204);
const ready = async () => {
  if (db.status !== "ready")
    await once(db, "ready", { signal: AbortSignal.timeout(8000) });
};
async function waitFor(test) {
  for (let n = 0; n < 150; n++) {
    if (await test()) return;
    await pause(30);
  }
  assert.fail("Timed out");
}
try {
  await ready();
  // Existing, pre-backup data. Simulate an ordinary web process replacement.
  await record();
  const before = (await report()).days;
  const visitorKey = (await db.keys(prefix + "v:*"))[0];
  const expires = await db.pexpiretime(visitorKey);
  db.disconnect();
  const next = express();
  db = mountAnalytics(next, { ...config, backup: { vault, cron, key } });
  next.get("/analytics", (_, res) =>
    res.sendFile("dist-render/index.html", { root: process.cwd() }),
  );
  next.use(express.static("dist-render"));
  server.removeAllListeners("request");
  server.on("request", next);
  await ready();
  await waitFor(
    async () => Number(await db.hget(prefix + "backup", "latest")) > 0,
  );
  assert.deepEqual((await report()).days, before);
  assert.equal(files.size, 1);
  const [path, data] = [...files][0];
  for (const text of [a, "visitors", admin, cron, salt, visitorKey.slice(-32)])
    assert.ok(!data.includes(text));
  assert.equal(openBackup(key, path, data).rows.length, 4);
  assert.throws(() => openBackup(randomBytes(32), path, data));
  assert.throws(() => openBackup(key, path.replace("daily", "hourly"), data));
  assert.throws(() => openBackup(key, path, data.subarray(0, -1)));
  assert.equal((await send("backup", admin)).status, 401);
  assert.equal((await send("report", cron)).status, 401);
  assert.equal((await send("backup")).status, 401);
  assert.equal((await send("backup", cron)).status, 200);
  assert.equal(files.size, 1);
  console.log(
    "Migration, expiry metadata, secret separation and encryption checks passed",
  );
  const worker = backups(db, prefix, clock, vault, key);
  const b = randomUUID();
  await Promise.all(Array.from({ length: 40 }, () => record(b)));
  await worker.run();
  assert.equal(files.size, 1);
  const pending = await report();
  assert.equal(pending.backup.pending, true);
  await stopRedis();
  await waitFor(() => db.status !== "ready");
  child = await startRedis();
  await ready();
  assert.deepEqual((await report()).days, pending.days);
  assert.equal(files.size, 1);
  console.log(
    "Real Redis restart recovered all 40 unsnapshotted writes without a browser retry",
  );
  now += 3600001;
  offline = true;
  await assert.rejects(worker.run());
  assert.equal((await report()).backup.failed, true);
  offline = false;
  await Promise.all(Array.from({ length: 25 }, () => worker.run()));
  assert.equal(files.size, 2);
  const saved = await report();
  assert.equal(saved.backup.pending, false);
  assert.equal(saved.backup.failed, false);
  assert.equal(saved.days.at(-1).usage.chat.uses, 41);
  await stopRedis();
  await waitFor(() => db.status !== "ready");
  child = await startRedis();
  await ready();
  const recovered = await report();
  assert.deepEqual(recovered.days, saved.days);
  assert.equal(recovered.backup.recovered, now);
  assert.equal(await db.pexpiretime(visitorKey), expires);
  await record(b);
  assert.equal(
    (await report()).days.at(-1).visitors,
    saved.days.at(-1).visitors,
  );
  console.log(
    "Actual Redis restart, automatic recovery, concurrent writes, deduplication and original TTL passed",
  );
  // A brief visit can be backed up before the service goes to sleep.
  now += 300001;
  await worker.run();
  assert.equal((await report()).backup.latest, now);
  const lastGood = now;
  now += 86400000;
  await record(b);
  corruptRead = true;
  await assert.rejects(worker.run());
  assert.equal((await report()).backup.latest, lastGood);
  corruptRead = false;
  now += 10;
  await worker.run();
  const dayTwo = await report();
  assert.equal(dayTwo.days.at(-1).returning, 1);
  assert.equal(dayTwo.days.at(-2).usage.chat.back, 1);
  assert.equal(dayTwo.backup.daily, now);
  const clean = new Map(files);
  files.get([...files.keys()].at(-1))[15] ^= 1;
  const scratch = async () => {
    const names = await db.keys(prefix + "*");
    if (names.length) await db.del(...names);
  };
  await scratch();
  await worker.ensure();
  assert.equal((await report()).backup.fallback, true);
  assert.deepEqual((await report()).days, dayTwo.days);
  const browser = await chromium.launch({
    executablePath: existsSync("/usr/bin/chromium")
      ? "/usr/bin/chromium"
      : undefined,
  });
  try {
    for (const width of [375, 1366]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      await page.goto(new URL("/analytics", url).href);
      await page.getByLabel("Owner key").fill(admin);
      await page.getByRole("button", { name: "Open dashboard" }).click();
      const status = page
        .getByRole("status")
        .filter({ hasText: "Last verified" });
      await expect(status).toContainText("Automatic backups");
      await expect(status).toContainText("a newer copy failed verification");
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(status).toHaveCount(0);
      await page.close();
    }
  } finally {
    await browser.close();
  }
  console.log(
    "Recovery notice and owner-only backup status on desktop and phone passed",
  );
  await scratch();
  corruptRead = true;
  await assert.rejects(worker.ensure());
  assert.equal((await send("event")).status, 503);
  assert.equal(await db.exists(worker.meta), 0);
  corruptRead = false;
  offline = true;
  await assert.rejects(worker.ensure());
  assert.equal(await db.exists(worker.meta), 0);
  offline = false;
  await worker.ensure();
  assert.equal(files.size, clean.size);
  await scratch();
  now += 91 * 86400000;
  await worker.ensure();
  assert.equal((await db.keys(prefix + "[dv]:*")).length, 0);
  console.log(
    "UTC rollover, corrupt archive fallback, unavailable vault, fail-closed recovery and retention passed",
  );
  const oldFetch = global.fetch;
  let calls = 0;
  try {
    process.env.CRON_SECRET = cron;
    global.fetch = async (path, opts) => {
      calls++;
      assert.equal(new URL(path).pathname, "/api/analytics/backup");
      assert.equal(opts.method, "POST");
      assert.equal(opts.headers.Authorization, "Bearer " + cron);
      return Response.json({ daily: Date.now() });
    };
    const request = async (token) => {
      const reply = {
        status(s) {
          this.code = s;
          return this;
        },
        end() {},
        setHeader() {},
      };
      await daily(
        { method: "GET", headers: { authorization: "Bearer " + token } },
        reply,
      );
      return reply.code;
    };
    assert.equal(await request(admin), 401);
    assert.equal(calls, 0);
    assert.equal(await request(cron), 204);
    assert.equal(calls, 1);
  } finally {
    global.fetch = oldFetch;
  }
  console.log("Authenticated daily schedule passed");
} finally {
  db.disconnect();
  server.close();
  if (child.exitCode === null) await stopRedis();
}
