import { duelFor, outcomes } from "../src/duels.ts";
import { z } from "zod";
import { slugSchema } from "./engine.ts";
import type { State } from "../src/shared.ts";
import { goals, tools, deck, validFields } from "../src/growth.ts";
import profiles from "./canon.json" with { type: "json" };
import { readings } from "./evidence.ts";
const note = z.string().refine((id) => readings.some((r) => r.id === id));
const date = z.iso.date(),
  id = z.uuid(),
  line = z.string().trim().min(1).max(4000);
export const change = z.discriminatedUnion("op", [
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
    op: z.literal("duel"),
    date,
    key: z.string().max(32),
    side: z.union([z.literal(0), z.literal(1)]),
  }),
  z.object({
    op: z.literal("reviewDuel"),
    date,
    played: date,
    outcome: z.enum(outcomes),
  }),
  z.object({
    op: z.literal("welcome"),
    goal: z
      .number()
      .int()
      .min(-1)
      .max(goals.length - 1),
    date,
  }),
  z.object({
    op: z.literal("target"),
    target: z.union([z.literal(5), z.literal(15), z.literal(30)]),
  }),
  z.object({ op: z.literal("practice"), date, id: note }),
  z.object({ op: z.literal("save"), id: note, saved: z.boolean() }),
  z.object({
    op: z.literal("canvas"),
    doc: z
      .object({
        id,
        date,
        title: line.max(120),
        tool: z
          .number()
          .int()
          .min(0)
          .max(tools.length - 1),
        fields: z.array(z.string().max(240)).max(12),
      })
      .refine((d) => validFields(d.tool, d.fields)),
  }),
  z.object({
    op: z.literal("profile"),
    name: line.max(48),
    memory: z.boolean(),
  }),
]);
export function applyChange(s: State, c: z.infer<typeof change>) {
  switch (c.op) {
    case "duel": {
      if (
        s.duels?.some((p) => p.date === c.date) ||
        duelFor(s, c.date).key !== c.key
      )
        break;
      (s.duels ??= []).push({ date: c.date, key: c.key, side: c.side });
      applyChange(s, { op: "daily", date: c.date });
      break;
    }
    case "reviewDuel": {
      const record = s.duels?.find((p) => p.date === c.played);
      if (record && c.played < c.date && !record.outcome) {
        record.outcome = c.outcome;
        applyChange(s, { op: "daily", date: c.date });
      }
      break;
    }
    case "welcome": {
      if (s.welcome !== undefined) break;
      s.welcome = c.goal;
      const goal = goals[c.goal];
      if (goal) {
        applyChange(s, {
          op: "add",
          text: goal.action,
          source: profiles.find((m) => m.slug === goal.team[0])!.name,
          date: c.date,
        });
        applyChange(s, { op: "daily", date: c.date });
      }
      break;
    }
    case "target":
      s.target = c.target;
      break;
    case "save":
      s.saved = [
        ...new Set([
          ...(s.saved ?? []).filter((i) => i !== c.id),
          ...(c.saved ? [c.id] : []),
        ]),
      ];
      break;
    case "practice": {
      const events = (s.practice ??= []);
      if (events.some((x) => x.date === c.date && x.id === c.id)) break;
      if (!deck(profiles, readings, s, c.date).some((r) => r.id === c.id))
        throw Error("Invalid card");
      events.push({ date: c.date, id: c.id });
      applyChange(s, { op: "daily", date: c.date });
      break;
    }
    case "canvas":
      s.canvases = [
        c.doc,
        ...(s.canvases ?? []).filter((x) => x.id !== c.doc.id),
      ];
      break;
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
}
