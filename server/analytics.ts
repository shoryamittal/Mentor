import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import { createHmac, timingSafeEqual } from "node:crypto";
import { backups, type Vault } from "./backup.ts";
import { Redis } from "ioredis";
import { z } from "zod";
import { features, type MetricDay, type Report } from "../src/metrics.ts";

const event = z.strictObject({
  visitor: z.uuidv4(),
  feature: z.enum(["visit", ...features]),
});
const dayMs = 86400000;
const retention = 90;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

// Atomically count a visitor only once per UTC day even across tabs. A browser
// record holds only its latest day and today's feature flags. No event log.
const count = `
if KEYS[4] then
 if redis.call('HEXISTS',KEYS[4],'revision')==0 then return -1 end
 redis.call('HINCRBY',KEYS[4],'revision',1)
 redis.call('HSET',KEYS[4],'changed',ARGV[5])
end
local day=ARGV[1]
local feature=ARGV[2]
local ttl=tonumber(ARGV[3])
local last=redis.call('HGET',KEYS[1],'last')
if last and last>day then return 0 end
if last~=day then
 redis.call('HINCRBY',KEYS[2],'visitors',1)
 if last then redis.call('HINCRBY',KEYS[2],'returning',1) end
 if last==ARGV[4] then
  redis.call('HINCRBY',KEYS[2],'previous',1)
  if redis.call('EXISTS',KEYS[3])==1 then
   for _,name in ipairs(redis.call('HKEYS',KEYS[1])) do
    if name~='last' then redis.call('HINCRBY',KEYS[3],'back:'..name,1) end
   end
  end
 end
 redis.call('DEL',KEYS[1])
 redis.call('HSET',KEYS[1],'last',day)
 redis.call('EXPIRE',KEYS[1],ttl)
 redis.call('EXPIRE',KEYS[2],ttl)
end
if feature~='visit' then
 redis.call('HINCRBY',KEYS[2],feature,1)
 if redis.call('HSETNX',KEYS[1],feature,1)==1 then
  redis.call('HINCRBY',KEYS[2],'u:'..feature,1)
 end
end
return 1`;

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
  if (db && backup) {
    const tick = () => {
      if (db.status === "ready") void backup.run().catch(() => {});
    };
    db.on("ready", tick);
    const timer = setInterval(tick, 60000);
    timer.unref();
    db.on("end", () => clearInterval(timer));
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
      if (!db || db.status !== "ready") return res.sendStatus(503);
      const id = createHmac("sha256", salt!)
        .update(input.data.visitor)
        .digest("hex")
        .slice(0, 32);
      const now = clock(),
        day = iso(now);
      try {
        await backup?.ensure();
        const result = await db.eval(
          count,
          backup ? 4 : 3,
          prefix + "v:" + id,
          prefix + "d:" + day,
          prefix + "d:" + iso(now - dayMs),
          ...(backup ? [backup.meta] : []),
          day,
          input.data.feature,
          retention * 86400,
          iso(now - dayMs),
          now,
        );
        if (result === -1) throw Error();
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
      await backup?.ensure();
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
