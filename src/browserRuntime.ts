import { readings } from "../server/evidence.ts";
import type { contextFor } from "../server/library.ts";
import type { Mentor } from "./shared";

export const local = import.meta.env.MODE === "render",
  cloud = false;
export function structured(): never {
  throw Error("Cloud inference requires the Node server.");
}
async function application(
  principle: string,
  data: object,
  signal?: AbortSignal,
) {
  const reading = readings.find((r) => r.concept === principle);
  if (!local || !reading) throw Error("No hosted model");
  const res = await fetch("/api/application", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug: reading.slug, sourceId: reading.id, ...data }),
  });
  if (!res.ok) throw Error("AI unavailable");
  const result = await res.json();
  if (result.sourceId !== reading.id || typeof result.body !== "string")
    throw Error("Mismatched reading");
  return { body: result.body as string };
}
export function localApplication(
  input: ReturnType<typeof contextFor>,
  signal?: AbortSignal,
) {
  return application(
    input.principle,
    {
      question: input.question,
      previous: input.previous.at(-1)?.question,
      journal: input.journal,
      proposal: input.proposalToChallenge,
    },
    signal,
  );
}
export async function localLesson(m: Mentor, goal: string) {
  const { body } = await application(m.framework, {
    question: goal.trim() || m.reflection,
  });
  return {
    slug: m.slug,
    idea: m.idea,
    live: true,
    modern: body,
    step: m.step,
    reflection: m.reflection,
  };
}
