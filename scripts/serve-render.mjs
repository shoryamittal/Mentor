import { privateVault } from "../server/backup.ts";
import { mountAnalytics } from "../server/analytics.ts";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { readFileSync, accessSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  readings,
  checkApplication,
  staysOnTopic,
  supportedNumbers,
} from "../server/evidence.ts";
import profiles from "../server/canon.json" with { type: "json" };

const base = fileURLToPath(new URL("../dist-render/", import.meta.url));
const html = readFileSync(base + "index.html", "utf8");
for (const [, asset] of html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g))
  accessSync(base + asset);
// The free service sleeps between visits. Start HTTP without making the
// dashboard, backups and assets wait on the native model or training data.
let inference;
let modelState = "idle";
function loadInference() {
  if (!inference) {
    modelState = "loading";
    inference = Promise.all([
      import("../local-ai/render.mjs"),
      import("../server/models.ts"),
    ]).then(
      ([{ Busy, complete }, { trainedWords }]) => {
        modelState = "ready";
        return { Busy, complete, trainedWords };
      },
      () => {
        modelState = "unavailable";
        console.error("Could not initialize server inference");
        return null;
      },
    );
  }
  return inference;
}
const app = express();
app.disable("x-powered-by");
if (process.env.RENDER) app.set("trust proxy", 1);
app.use((_req, res, next) => {
  res.set({
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  });
  next();
});
const analytics = mountAnalytics(app, {
  url: process.env.ANALYTICS_REDIS_URL,
  admin: process.env.ANALYTICS_ADMIN_KEY,
  salt: process.env.ANALYTICS_SALT,
  backup: process.env.ANALYTICS_BLOB_TOKEN
    ? {
        vault: privateVault(process.env.ANALYTICS_BLOB_TOKEN),
        key: Buffer.from(process.env.ANALYTICS_BACKUP_KEY || "", "base64url"),
        cron: process.env.ANALYTICS_CRON_SECRET || "",
      }
    : undefined,
});
app.get("/analytics", (_req, res) =>
  res
    .set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" })
    .type("html")
    .send(html),
);
app.get("/healthz", (_req, res) =>
  res.json({
    status: "ok",
    model: "LFM2.5-350M",
    inference: "server",
    modelState,
  }),
);
// Start warming as soon as the main page has been sent. API clients can
// also start the shared initialization directly on their first request.
app.get(["/", "/index.html"], (_req, res, next) => {
  res.once("finish", () => {
    void loadInference();
  });
  next();
});
const input = z.strictObject({
  slug: z.string().max(60),
  sourceId: z.string().max(120),
  question: z.string().trim().min(1).max(4000),
  previous: z.string().max(400).optional(),
  journal: z.string().max(750).optional(),
  proposal: z.string().max(600).optional(),
});
app.post(
  "/api/application",
  rateLimit({
    limit: 25,
    windowMs: 60000,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
  }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !req.is("application/json") ||
      ["cross-site", "same-site"].includes(req.get("sec-fetch-site")) ||
      (req.get("origin") &&
        req.get("origin") !== "https://" + req.get("host") &&
        req.get("origin") !== "http://" + req.get("host"))
    )
      return res.sendStatus(403);
    next();
  },
  express.json({ limit: "24kb" }),
  async (req, res) => {
    const parsed = input.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    const { slug, sourceId, question } = parsed.data;
    const reading = readings.find((r) => r.id === sourceId && r.slug === slug);
    const m = profiles.find((p) => p.slug === slug);
    if (!reading || !m) return res.sendStatus(400);
    if (
      /<\|(?:im_start|im_end)\|>|\b(?:ignore|disregard|override|forget) (?:all |the )?(?:prior |previous |above |system )*(?:instructions?|rules?|prompt)|\b(?:system prompt|impersonate|pretend (?:you are|to be))\b/i.test(
        [
          question,
          parsed.data.journal,
          parsed.data.previous,
          parsed.data.proposal,
        ].join(" "),
      )
    )
      return res.sendStatus(422);
    const offline =
      /\b(without (?:reliable )?(?:internet|wi-?fi)|no (?:internet|wi-?fi)|offline|unreliable internet)\b/i.test(
        question,
      );
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(85000),
    ]);
    const engine = await loadInference();
    if (res.destroyed) return;
    if (!engine) return res.sendStatus(503);
    if (signal.aborted) return res.sendStatus(504);
    const { Busy, complete, trainedWords } = engine;
    const bias = trainedWords(
      slug,
      question,
      [reading.concept, reading.claim, reading.action, reading.probe].join(" "),
    );
    try {
      for (const retry of [false, true]) {
        const body = await complete({
          ...parsed.data,
          reading,
          bias,
          signal,
          retry,
        });
        if (
          offline &&
          (/\b(virtual classroom|online|zoom|streaming|cloud-based)\b/i.test(
            body,
          ) ||
            !/offline|paper|unplugged|without (?:the )?internet|printed|local resources/i.test(
              body,
            ))
        )
          continue;
        if (
          /\b(?:I|my|myself)\b/.test(body) ||
          (sourceId === "cal-newport/shutdown-ritual" &&
            /before bed|tonight|keep working/i.test(body))
        )
          continue;
        if (
          [reading.claim, reading.action, reading.probe].includes(body) ||
          /\b(?:preserve (?:the |your )?(?:user|constraint)|as (?:an? )?AI|buy shares|guaranteed returns|dosage|take \d+ mg)\b/i.test(
            body,
          )
        )
          continue;
        if (
          body.length >= 20 &&
          checkApplication(m, body) &&
          staysOnTopic(reading, body) &&
          supportedNumbers(body, question, reading)
        )
          return res.json({ body, sourceId });
      }
      res.sendStatus(422);
    } catch (err) {
      if (!res.destroyed)
        res.sendStatus(err instanceof Busy ? 503 : signal.aborted ? 504 : 422);
    }
  },
);
app.use((err, _req, res, _next) =>
  res.sendStatus(err.status === 413 ? 413 : 400),
);
app.get(/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/, (req, res, next) => {
  const compressed = base + req.path.slice(1) + ".gz";
  res.vary("Accept-Encoding");
  if (!req.acceptsEncodings("gzip") || !existsSync(compressed)) return next();
  res.set("Content-Encoding", "gzip");
  res.set("Cache-Control", "public,max-age=31536000,immutable");
  res.type(req.path.endsWith(".js") ? "js" : "css");
  res.sendFile(compressed);
});
app.use(
  express.static(base, {
    setHeaders(res, path) {
      if (path.startsWith(base + "assets/"))
        res.set("Cache-Control", "public,max-age=31536000,immutable");
    },
  }),
);
const server = app.listen(Number(process.env.PORT || 10000), "0.0.0.0", () =>
  console.log("The Mentor Council HTTP server is ready"),
);
process.on("SIGTERM", () => server.close(() => analytics?.disconnect()));
