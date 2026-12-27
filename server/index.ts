import { forReading } from "../src/shared.ts";
import { searchCatalog } from "./catalog.ts";
import { readings } from "./library.ts";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { openStore } from "./store.ts";
import {
  answer,
  live,
  local,
  route,
  slugSchema,
  mentor,
  lesson,
} from "./engine.ts";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const date = z.iso.date(),
  id = z.uuid(),
  line = z.string().trim().min(1).max(4000);
const question = z
  .object({
    question: line,
    mode: z.enum(["Auto", "Direct", "Roundtable"]).default("Auto"),
    slug: slugSchema.optional(),
    sourceId: z.string().max(120).optional(),
    chatId: id.default(() => crypto.randomUUID()),
    date: date.default(() => new Date().toISOString().slice(0, 10)),
  })
  .refine((q) => q.mode !== "Direct" || q.slug)
  .refine(
    (q) =>
      q.sourceId === undefined ||
      (q.mode === "Direct" &&
        readings.some((r) => r.id === q.sourceId && r.slug === q.slug)),
  );
const change = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("journal"),
    entry: z.object({
      id,
      type: z.enum(["Goal", "Setback", "Lesson"]),
      date,
      text: line,
    }),
  }),
  z.object({
    op: z.literal("delete"),
    key: z.enum(["entries", "chats", "actions"]),
    id,
  }),
  z.object({
    op: z.literal("add"),
    text: line,
    source: z.string().max(120),
    date,
  }),
  z.object({ op: z.literal("check"), id, date, checked: z.boolean() }),
  z.object({ op: z.literal("learn"), slug: slugSchema }),
  z.object({ op: z.literal("daily"), date }),
  z.object({
    op: z.literal("profile"),
    name: line.max(48),
    memory: z.boolean(),
  }),
]);
export async function createApp(path: string, dev = false) {
  const app = express(),
    store = openStore(path);
  app.use(
    helmet({
      contentSecurityPolicy: dev
        ? false
        : { directives: { "upgrade-insecure-requests": null } },
      strictTransportSecurity: false,
    }),
  );
  app.use("/api", express.json({ limit: "32kb" }), (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (
      req.method === "POST" &&
      (!req.is("application/json") ||
        req.headers["sec-fetch-site"] === "cross-site")
    )
      return res.sendStatus(403);
    const cookie = req.headers.cookie?.match(
      /(?:^|; )council=([a-f0-9-]{36})(?:;|$)/,
    )?.[1];
    const owner = cookie ?? crypto.randomUUID();
    if (!cookie)
      res.cookie("council", owner, {
        httpOnly: true,
        sameSite: "strict",
        secure: req.secure || req.headers["x-forwarded-proto"] === "https",
        maxAge: 365 * 86400000,
      });
    res.locals.owner = owner;
    next();
  });
  app.use(
    ["/api/chat", "/api/lesson"],
    rateLimit({
      windowMs: 60_000,
      limit: 25,
      standardHeaders: true,
      legacyHeaders: false,
      validate: { xForwardedForHeader: false },
    }),
  );
  app.get("/api/catalog", (req, res) => {
    const parsed = z
      .object({
        query: z.string().max(200).default(""),
        slug: z.union([slugSchema, z.literal("")]).default(""),
        limit: z.coerce.number().int().min(1).max(2000).default(12),
        related: z.string().max(120).optional(),
      })
      .safeParse(req.query);
    if (!parsed.success) return res.sendStatus(400);
    const { query, slug, limit, related } = parsed.data;
    if (related) {
      const reading = readings.find((s) => s.id === related);
      if (!reading) return res.sendStatus(404);
      return res.json(
        searchCatalog(
          reading.concept + " " + reading.tags,
          reading.slug,
          3,
          reading.url,
        ),
      );
    }
    res.json(searchCatalog(query, slug, limit));
  });
  app.get("/api/data", (_, res) =>
    res.json({
      state: store.read(res.locals.owner).state,
      mentors: store.mentors,
      readings,
      live,
      local,
    }),
  );
  app.post("/api/lesson", async (req, res) => {
    const { slug, goal, sourceId } = z
      .object({
        slug: slugSchema,
        sourceId: z.string().max(120).optional(),
        goal: z.string().max(500).default(""),
      })
      .parse(req.body);
    const s = readings.find(
      (note) => note.id === sourceId && note.slug === slug,
    );
    if (sourceId !== undefined && !s)
      return res.status(400).json({ error: "Check the reading and mentor." });
    res.json(
      await lesson(s ? forReading(mentor(slug), s) : mentor(slug), goal),
    );
  });
  app.post(["/api/chat", "/api/chat/route"], async (req, res) => {
    const q = question.parse(req.body),
      owner = res.locals.owner;
    const { state, revision } = store.read(owner);
    const chat = state.chats.find((c) => c.id === q.chatId) ?? {
      id: q.chatId,
      turns: [],
    };
    if (req.path.endsWith("/route"))
      return res.json(await route(q, chat.turns));
    const entry = state.memory
      ? store.recall(owner, state.entries, q.question)
      : undefined;
    const history = chat.turns.map((turn) =>
      turn.memory &&
      (!state.memory || !state.entries.some((e) => e.id === turn.memory))
        ? {
            ...turn,
            replies: turn.replies.map((r) => ({ ...r, body: "", step: "" })),
            verdict: undefined,
          }
        : turn,
    );
    const stream = req.get("accept") === "application/x-ndjson";
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    const emit = (event: object) => {
      if (!res.destroyed) res.write(JSON.stringify(event) + "\n");
    };
    if (stream) res.type("application/x-ndjson").flushHeaders();
    const turn = await answer(
      q,
      history,
      entry,
      stream
        ? {
            signal: controller.signal,
            progress: (replies) => emit({ progress: replies }),
          }
        : undefined,
    );
    if (res.destroyed) return;
    chat.turns.push(turn);
    state.chats = [chat, ...state.chats.filter((c) => c.id !== chat.id)];
    store.update(owner, state, revision);
    if (stream) {
      emit({ state });
      res.end();
    } else res.json(state);
  });
  app.post("/api/change", (req, res) => {
    const owner = res.locals.owner,
      { state: s, revision } = store.read(owner),
      c = change.parse(req.body);
    switch (c.op) {
      case "journal":
        s.entries = [c.entry, ...s.entries.filter((e) => e.id !== c.entry.id)];
        break;
      case "delete":
        if (c.key === "entries")
          s.entries = s.entries.filter((e) => e.id !== c.id);
        if (c.key === "chats") s.chats = s.chats.filter((e) => e.id !== c.id);
        if (c.key === "actions")
          s.actions = s.actions.filter((e) => e.id !== c.id);
        break;
      case "add":
        if (!s.actions.some((a) => a.text === c.text && !a.done))
          s.actions.unshift({
            id: crypto.randomUUID(),
            text: c.text,
            source: c.source,
            done: "",
            created: c.date,
          });
        break;
      case "check": {
        const a = s.actions.find((a) => a.id === c.id);
        if (a) a.done = c.checked ? c.date : "";
        break;
      }
      case "learn":
        if (!s.lessons.includes(c.slug)) s.lessons.push(c.slug);
        break;
      case "daily":
        if (!s.days.includes(c.date)) s.days.push(c.date);
        break;
      case "profile":
        s.name = c.name;
        s.memory = c.memory;
        break;
    }
    store.update(
      owner,
      s,
      revision,
      c.op === "journal" || (c.op === "delete" && c.key === "entries"),
    );
    res.json(s);
  });
  app.use("/api", (_, res) => res.sendStatus(404));
  if (dev) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        fs: { deny: ["**/.env*", "**/.git/**", "**/data/**", "**/*.sqlite*"] },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    app.get("/{*path}", (_, res) => res.sendFile(resolve("dist/index.html")));
  }
  const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
    if (res.destroyed) return;
    if (res.headersSent) {
      res.end(
        JSON.stringify({
          error: "Unable to save your answer. Refresh and try again.",
        }) + "\n",
      );
      return;
    }
    if (err.message === "conflict")
      return res.status(409).json({
        error: "This workspace changed in another tab. Refresh and try again.",
      });
    if (err instanceof z.ZodError || err.status === 400 || err.status === 413)
      return res.status(400).json({ error: "Check your input and try again." });
    res
      .status(500)
      .json({ error: "Could not save changes. Please try again." });
  };
  app.use(errors);
  return { app, store };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { app } = await createApp(
    process.env.DB_PATH || "data/council.sqlite",
    process.argv.includes("--dev"),
  );
  app.listen(
    Number(process.env.PORT || 3000),
    process.argv.includes("--cloud")
      ? "0.0.0.0"
      : process.env.HOST || "127.0.0.1",
    () => console.log("Council ready"),
  );
}
