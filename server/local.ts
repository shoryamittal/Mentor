import { trainedWords } from "./models.ts";
import { z } from "zod";
import { applicationPrompt, type contextFor } from "./library.ts";
import type { Reply, Mentor } from "../src/shared.ts";

export type Listener = {
  signal: AbortSignal;
  progress: (replies: Reply[]) => void;
};
async function infer(
  task: string,
  input: unknown,
  fields: string[],
  limit: number,
  options?: { signal?: AbortSignal; bias?: ReturnType<typeof trainedWords> },
) {
  const { generate } = await import("../local-ai/generate.mjs");
  const output = await generate(task, input, fields, limit, options);
  return z.record(z.string(), z.string().trim().min(2).max(2200)).parse(output);
}
export async function localApplication(
  input: ReturnType<typeof contextFor>,
  signal?: AbortSignal,
) {
  const { lexicalBias, ...context } = input;
  const { body } = await infer(applicationPrompt, context, ["body"], 140, {
    bias: lexicalBias,
    signal,
  });
  return { body };
}
export async function localLesson(m: Mentor, goal: string) {
  const result = await infer(
    "Apply only this principle to the goal. Give a modern example, an action for today and a reflection question. No quotes, source names, or biographical claims.",
    { goal, framework: m.framework, source: m.source, idea: m.idea },
    ["modern", "step", "reflection"],
    400,
    {
      bias: trainedWords(
        m.slug,
        goal,
        m.framework + " " + m.idea + " " + m.step,
      ),
    },
  );
  return {
    slug: m.slug,
    live: true,
    idea: m.idea,
    modern: result.modern,
    step: result.step,
    reflection: result.reflection,
  };
}
