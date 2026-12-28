import { liveBuffer } from "./buffer.ts";
import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { dayMs, iso, record } from "./record.ts";
import { backups, type Vault } from "./backup.ts";
import { Redis } from "ioredis";
import { z } from "zod";
import { features, type MetricDay, type Report } from "../src/metrics.ts";

const event = z.strictObject({
  visitor: z.uuidv4(),
  feature: z.enum(["visit", ...features]),
});
const retention = 90;

export function mountAnalytics(
  app: Express,
  config: {
    url?: string;
    admin?: string;
    salt?: string;
    clock?: () => number;
    prefix?: string;
    backup?: { vault: Vault; key: Buffer; cron: string };
  },
) {
  const { url, admin, salt, clock = Date.now, prefix = "council:v1:" } = config;
  const configured = !!(
    url &&
    admin &&
    admin.length >= 32 &&
    salt &&
    salt.length >= 32
  );
  const db = configured
    ? new Redis(url!, {
        connectTimeout: 4000,
        commandTimeout: 4000,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        autoResendUnfulfilledCommands: false,
        retryStrategy: (n) => Math.min(15000, 500 * n),
      })
    : null;
  db?.on("error", () => {}); // Keep analytics failures isolated from chat and avoid logging credentials.
  const backup =
    db && config.backup
      ? backups(db, prefix, clock, config.backup.vault, config.backup.key)
      : null;
  const buffer =
    db && backup ? liveBuffer(db, prefix, backup.meta, clock) : null;
  async function prepare() {
    await backup?.ensure();
    await buffer?.restore();
  }
  let schedule = () => {};
  if (db && backup) {
    const tick = () => {
      if (db.status !== "ready") return;
      void (async () => {
        await prepare();
        await backup.run();
        await buffer?.confirm();
      })().catch(() => {});
    };
    // Coalesce bursts without waiting for the minute timer. The snapshot
    // budget is enforced in Redis across web service instances.
    let pending: NodeJS.Timeout | undefined;
    schedule = () => {
      pending ??= setTimeout(() => {
        pending = undefined;
        tick();
      }, 3000);
      pending.unref();
    };
    db.on("ready", tick);
    const timer = setInterval(tick, 60000);
    timer.unref();
    db.on("end", () => {
      clearInterval(timer);
      clearTimeout(pending);
    });
  }
  const authorized = (authorization: string | undefined, secret?: string) => {
    if (!secret || secret.length < 32) return false;
    const expected = Buffer.from("Bearer " + secret);
    const supplied = Buffer.from(authorization ?? "");
    return (
      expected.length === supplied.length && timingSafeEqual(expected, supplied)
    );
  };
  const router = express.Router();
  app.use("/api/analytics", router);
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.get("sec-fetch-site") &&
      !["same-origin", "none"].includes(req.get("sec-fetch-site")!)
    )
      return res.sendStatus(403);
    if (
      req.get("origin") &&
      req.get("origin") !== "https://" + req.get("host") &&
      req.get("origin") !== "http://" + req.get("host")
    )
      return res.sendStatus(403);
    next();
  });
  const limit = (max: number) =>
    rateLimit({
      limit: max,
      windowMs: 60000,
      legacyHeaders: false,
      standardHeaders: true,
      validate: { xForwardedForHeader: false },
    });
  router.post("/backup", limit(10), async (req, res) => {
    if (!authorized(req.get("authorization"), config.backup?.cron))
      return res.sendStatus(401);
    if (!backup || db?.status !== "ready") return res.sendStatus(503);
    try {
      await prepare();
      await backup.run();
      const { daily, latest } = await backup.status();
      if (!daily || iso(daily) !== iso(clock())) throw Error();
      res.json({ daily, latest });
    } catch {
      res.sendStatus(503);
    }
  });
  router.post(
    "/event",
    limit(180),
    express.json({ limit: "512b" }),
    async (req, res) => {
      if (req.get("dnt") === "1" || req.get("sec-gpc") === "1")
        return res.sendStatus(204);
      const input = event.safeParse(req.body);
      if (!input.success) return res.sendStatus(400);
      if (!db) return res.sendStatus(503);
      const uuid = req.get("Idempotency-Key");
      if (uuid !== undefined && !z.uuidv4().safeParse(uuid).success)
        return res.sendStatus(400);
      const digest = (data: string) =>
        createHmac("sha256", salt!).update(data).digest("hex").slice(0, 32);
      const visitor = digest(input.data.visitor);
      const now = clock(),
        feature = input.data.feature;
      const id = digest([visitor, uuid ?? randomUUID(), feature].join("/"));
      const time = Number(req.get("X-Event-Time"));
      const at =
        uuid && Number.isSafeInteger(time) && time <= now && time >= now - dayMs
          ? time
          : now;
      const entry = { id, visitor, at, feature };
      try {
        if (db.status !== "ready") throw Error();
        await prepare();
        const result = await record(db, prefix, backup?.meta, entry, now);
        if (result !== 2) buffer?.remember(entry);
        if (result === 1 && uuid) schedule();
        if (backup && uuid && result !== 2) {
          // Keep a local retry copy until a verified snapshot covers this receipt.
          res.set("Retry-After", result === 1 ? "15" : "300").sendStatus(202);
          return;
        }
        res.sendStatus(204);
      } catch {
        res.sendStatus(503);
      }
    },
  );
  router.get("/report", limit(30), async (req, res) => {
    if (!configured) return res.sendStatus(503);
    if (!authorized(req.get("authorization"), admin))
      return res.sendStatus(401);
    if (!db || db.status !== "ready") return res.sendStatus(503);
    const now = clock();
    try {
      await prepare();
      const dates = Array.from({ length: retention }, (_, i) =>
        iso(now - (retention - 1 - i) * dayMs),
      );
      const query = db.pipeline();
      for (const date of dates) query.hgetall(prefix + "d:" + date);
      const rows = await query.exec();
      if (!rows || rows.some(([err]) => err)) throw Error();
      const days = dates.map((date, i): MetricDay => {
        const raw = rows[i][1] as Record<string, string>;
        const usage: MetricDay["usage"] = {};
        for (const f of features)
          if (raw[f])
            usage[f] = {
              uses: Number(raw[f]),
              users: Number(raw["u:" + f] || 0),
              back: Number(raw["back:" + f] || 0),
            };
        return {
          date,
          visitors: Number(raw.visitors || 0),
          returning: Number(raw.returning || 0),
          previous: Number(raw.previous || 0),
          usage,
        };
      });
      const report: Report = {
        asOf: new Date(now).toISOString(),
        backup: await backup?.status(),
        since: days.find((d) => d.visitors)?.date ?? iso(now),
        days,
      };
      res.json(report);
    } catch {
      res.sendStatus(503);
    }
  });
  return db;
}
