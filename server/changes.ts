import { z } from "zod";
import { slugSchema } from "./engine.ts";
import type { State } from "../src/shared.ts";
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
    op: z.literal("profile"),
    name: line.max(48),
    memory: z.boolean(),
  }),
]);
export function applyChange(s: State, c: z.infer<typeof change>) {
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
}
