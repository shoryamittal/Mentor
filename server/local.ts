import { z } from "zod";
import { partialReplies } from "./partial.ts";
import type { Entry, Reply, Mentor, Question, Turn } from "../src/shared.ts";

export type Listener = {
  signal: AbortSignal;
  progress: (replies: Reply[]) => void;
};
async function infer(
  task: string,
  input: unknown,
  fields: string[],
  limit: number,
  options?: { signal?: AbortSignal; onChunk?: (value: string) => void },
) {
  const { generate } = await import("../local-ai/generate.mjs");
  const output = await generate(task, input, fields, limit, options);
  return z.record(z.string(), z.string().trim().min(2).max(2200)).parse(output);
}
export async function localAnswer(
  q: Question,
  panel: Mentor[],
  history: Turn[],
  entry?: Entry,
  listener?: Listener,
) {
  let partial = "";
  const debate = panel.length > 1;
  const fields = panel.flatMap((_, i) => [
    "answer" + (i + 1),
    "step" + (i + 1),
  ]);
  if (debate) fields.push("verdict");
  const advisors = panel.map((m) => ({
    name: m.name,
    principle: m.framework,
    meaning: m.idea,
    style: m.voice.slice(0, 70),
  }));
  const output = await infer(
    "Answer the latest question directly. Address the specific constraints mentioned by the user. Do not assume their circumstances. Apply each advisor’s principle to the user’s specific situation in order. Each answer is 2 sentences (under 55 words). Each step is a different concrete action the user can take today. Use journal context if relevant." +
      (debate
        ? " Start answers 2 and 3 by naming a flaw in the prior answer and arguing against it. End with a one-sentence verdict resolving the tradeoff."
        : ""),
    {
      advisors,
      previous: history.slice(-2).map((t) => ({
        question: t.question.slice(0, 500),
        answer: t.replies[0].body.slice(0, 500),
      })),
      journal: entry?.text.slice(0, 800),
      question: q.question,
    },
    fields,
    debate ? 750 : 300,
    listener && {
      signal: listener.signal,
      onChunk: (value) => {
        partial += value;
        listener.progress(
          partialReplies(
            partial,
            panel.map((m) => m.slug),
          ),
        );
      },
    },
  );
  return {
    replies: panel.map((m, i) => ({
      slug: m.slug,
      body: output["answer" + (i + 1)],
      step: output["step" + (i + 1)],
    })),
    verdict: output.verdict,
  };
}
export async function localLesson(m: Mentor, goal: string) {
  const result = await infer(
    "Teach the framework in relation to this goal. Explain the historical idea in two sentences, give one modern example, one action for today and one reflection question.",
    { goal, framework: m.framework, source: m.source, idea: m.idea },
    ["idea", "modern", "step", "reflection"],
    400,
  );
  return {
    slug: m.slug,
    live: true,
    idea: result.idea,
    modern: result.modern,
    step: result.step,
    reflection: result.reflection,
  };
}
