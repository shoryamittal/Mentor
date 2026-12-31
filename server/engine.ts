import { trainedWords } from "./models.ts";
import { brainFor, validateRealism } from "./brains.ts";
import { makeDossier, missingBrief, seatCouncil } from "./chair.ts";
import { relatedPage } from "./catalog.ts";
import {
  supportedNumbers,
  readings,
  isRelevant,
  staysOnTopic,
  selectReading,
  applicationPrompt,
  checkApplication,
  contextFor,
} from "./library.ts";
import {
  cloud,
  local,
  structured,
  localApplication,
  localLesson,
} from "./runtime.ts";
export { local };
import type { Listener } from "./local.ts";
import { z } from "zod";
import type {
  Mentor,
  Question,
  Turn,
  Entry,
  Reply,
  Lesson,
} from "../src/shared.ts";
import profiles from "./canon.json" with { type: "json" };

export const live = cloud || local;
const index = (slug: string) => profiles.findIndex((m) => m.slug === slug);
export const mentor = (slug: string) => profiles[index(slug)];
export const slugSchema = z.string().refine((s) => index(s) >= 0);
export function tagged(text: string) {
  const tag = text.match(/(?:^|\s)@([\p{L}-]+)/u)?.[1].toLowerCase();
  if (tag)
    return profiles.find((m) =>
      [m.slug, ...m.name.toLowerCase().split(" ")].includes(tag),
    );
}
const contrast: Record<string, string> = {
  "alex-hormozi": "nassim-taleb",
  "elon-musk": "warren-buffett",
  "nassim-taleb": "naval-ravikant",
  "david-goggins": "james-clear",
  "james-clear": "david-goggins",
  "jensen-huang": "bill-gates",
  "john-d-rockefeller": "nassim-taleb",
  "cal-newport": "jocko-willink",
  "andrew-huberman": "cal-newport",
  "marcus-aurelius": "jocko-willink",
  "naval-ravikant": "nassim-taleb",
  "warren-buffett": "elon-musk",
};
const tokenize = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
export function rank(text: string) {
  const words = new Set(tokenize(text));
  return profiles
    .map((m) => {
      const hits = tokenize(m.keywords).filter((w) => words.has(w));
      const match =
        text.toLowerCase().includes(m.name.toLowerCase()) ||
        m.name
          .toLowerCase()
          .split(" ")
          .some(
            (w) =>
              w.length >= 4 &&
              !["clear", "bill", "will"].includes(w) &&
              words.has(w),
          );
      const intent = /\b(overwhelmed|panic|calm|worry|worrying)\b/i.test(text)
        ? "marcus-aurelius"
        : /\b(grief|loss|hopeless|meaning)\b/i.test(text)
          ? "viktor-frankl"
          : /\b(risk|risky|downside)\b/i.test(text)
            ? "nassim-taleb"
            : /\b(habits?|consistent|routine)\b/i.test(text)
              ? "james-clear"
              : /\b(focus|distract\w*)\b/i.test(text)
                ? "cal-newport"
                : /\b(ai|gpu|nvidia)\b/i.test(text)
                  ? "jensen-huang"
                  : "";
      const score =
        (match ? 75 : 0) +
        (intent === m.slug ? 35 : 0) +
        hits.length * 20 +
        (m.slug === "charlie-munger" ? 1 : 0);
      return { slug: m.slug, score: Math.min(100, score) };
    })
    .sort((a, b) => b.score - a.score);
}

export async function route(q: Question, history: Turn[] = []) {
  if (q.challenge) {
    const prior = history.find((t) => t.id === q.challenge?.turnId);
    const target = prior?.replies.find((r) => r.slug === q.challenge?.slug);
    if (
      !prior ||
      !target ||
      prior.replies.length < 3 ||
      q.mode !== "Roundtable"
    )
      throw Error("Invalid challenge");
    const slugs = prior.replies
      .map((r) => r.slug)
      .filter((s) => s !== target.slug);
    return {
      slugs,
      scores: rank(q.question),
      classified: false,
      primaryMentorSlug: slugs[0],
      contrarianMentorSlug: slugs[1],
      routingRationale:
        "Cross-examination of " + mentor(target.slug).name + "’s proposal.",
    };
  }
  const lock = q.mode === "Direct" ? q.slug : tagged(q.question)?.slug;
  const previous = history.at(-1);
  let scores = rank(q.question);
  if (previous && scores[0].score <= 1)
    scores = rank(previous.question + " " + q.question);
  let primary = lock ?? scores[0].slug;
  let second = contrast[primary] ?? "charlie-munger";
  if (second === primary) second = "richard-feynman";
  let third =
    scores.find((m) => m.score >= 20 && ![primary, second].includes(m.slug))
      ?.slug ??
    (primary === "marcus-aurelius" ? "james-clear" : "marcus-aurelius");
  let rationale = "";
  let classified = false;
  if (cloud && (!lock || q.mode === "Roundtable")) {
    try {
      const result = await structured(
        "Choose three distinct complementary advisors for a dilemma. Respect locked primary if present. Score ALL listed mentors 0 to 100 by domain, emotional fit and need for comfort, execution, risk control or systems. Return {scores:[{slug,score}],primary,contrarian,third,rationale} with slugs and one short sentence explaining the primary choice.",
        {
          question: q.question,
          previous: previous?.question,
          locked: lock,
          mentors: profiles.map(({ slug, domain }) => ({ slug, domain })),
        },
        z.object({
          scores: z
            .array(
              z.object({ slug: slugSchema, score: z.number().min(0).max(100) }),
            )
            .length(profiles.length),
          primary: slugSchema,
          contrarian: slugSchema,
          third: slugSchema,
          rationale: z.string().min(1).max(500),
        }),
      );
      if (
        new Set(result.scores.map((s) => s.slug)).size === profiles.length &&
        new Set([lock ?? result.primary, result.contrarian, result.third])
          .size === 3
      ) {
        primary = lock ?? result.primary;
        second = result.contrarian;
        third = result.third;
        scores = result.scores;
        rationale = lock && result.primary !== lock ? "" : result.rationale;
        classified = true;
      }
    } catch {
      console.warn("Using local routing");
    }
  }
  const m = mentor(primary);
  const seats = q.mode === "Roundtable"
    ? classified && !q.brief ? [primary, second, third]
      : seatCouncil(primary, [second, third, ...scores.map((s) => s.slug)], q.brief)
    : [primary];
  return {
    scores,
    classified,
    primaryMentorSlug: primary,
    contrarianMentorSlug: second,
    slugs: seats,
    routingRationale:
      rationale ||
      (lock
        ? "You selected " + m.name + "."
        : "Routed to " +
          m.name +
          " for a perspective on " +
          m.topic.toLowerCase() +
          "."),
  };
}
const guard =
  "Give practical, concrete educational guidance using the provided source, framework and historical context. Do not speak as the real person, invent quotes or sources, diagnose or prescribe, or give individualized financial advice. Distinguish modern applications from historical positions. Use plain text, no Markdown.";
const paragraph = z.string().trim().min(1).max(2200);
export async function answer(
  q: Question,
  history: Turn[],
  entry?: Entry,
  listener?: Listener,
): Promise<Turn> {
  if (q.mode === "Roundtable" && q.brief && missingBrief(q.brief).length)
    throw Error(missingBrief(q.brief).join(" "));
  const r = await route(q, history);
  const panel = r.slugs.map(mentor);
  const base = {
    id: crypto.randomUUID(),
    date: q.date,
    question: q.question,
    mode: q.mode,
    rationale: r.routingRationale,
    memory: entry?.id,
  };

  const replies: Reply[] = [];
  const prior =
    q.challenge && history.find((t) => t.id === q.challenge?.turnId);
  const target = prior?.replies.find((a) => a.slug === q.challenge?.slug);
  const proposed =
    target &&
    selectReading(
      mentor(target.slug),
      { ...q, mode: "Direct", sourceId: target.sourceId },
      history,
    );
  // Only the original exercise and validated generated text can be challenged.
  // Never forward recalled journal text from a curated prompt.
  const proposal =
    target && proposed
      ? [
          target.generated && target.body.slice(0, 270),
          proposed.action.slice(0, 300),
        ]
          .filter(Boolean)
          .join(" ")
      : undefined;
  const picked = panel.map((m) => {
    const pin = prior?.replies.find((a) => a.slug === m.slug)?.sourceId;
    return selectReading(
      m,
      pin ? { ...q, mode: "Direct", sourceId: pin } : q,
      history,
    );
  });
  for (const [i, m] of panel.entries()) {
    const source = picked[i];
    listener?.signal.throwIfAborted();
    const limited = !q.challenge && !isRelevant(m, source, q, history);
    const pending = {
      limited,
      slug: m.slug,
      sourceId: source.id,
      body: "",
      step: "",
    };
    // Send a source preview right away. Publish generated prose only after checks.
    listener?.progress([...replies, pending]);
    const input = contextFor(
      m,
      source,
      q,
      history,
      entry,
      proposal || replies.at(-1)?.step,
    );
    let result: { body: string } | undefined;
    try {
      if (!limited && local)
        result = await localApplication(input, listener?.signal);
      if (!limited && cloud) {
        const { lexicalBias, ...context } = input;
        result = await structured(
          guard + " " + applicationPrompt,
          { ...context, focusVocabulary: lexicalBias.map((t) => t.word) },
          z.object({ body: paragraph }).strict(),
        );
      }
      const valid = (body: string) =>
        checkApplication(m, body) &&
        validateRealism(m.slug, body) &&
        supportedNumbers(body, q.question, source) &&
        staysOnTopic(source, body) &&
        !replies.some((r) => r.body === body);
      if (result && !valid(result.body)) {
        // One bounded local revision. No rejected text is put back in context.
        result = local
          ? await localApplication(
              {
                ...input,
                requiredFocus:
                  source.probe +
                  " Begin with a specific example using the idea of " +
                  source.concept +
                  ". Answer in one direct sentence without quoting anyone.",
              },
              listener?.signal,
            )
          : undefined;
        if (result && !valid(result.body)) result = undefined;
      }
    } catch {
      listener?.signal.throwIfAborted();
      console.warn("Guidance unavailable. Using the selected exercise.");
    }
    const recall =
      entry && i === 0
        ? "\n\nYour journal mentions “" +
          entry.text.slice(0, 140) +
          (entry.text.length > 140 ? "…" : "") +
          "” Which part of that experience matters here?"
        : "";
    replies.push({
      ...pending,
      further: relatedPage(q.question, source),
      generated: !!result,
      body:
        q.brief && q.mode === "Roundtable" && !proposed
          ? [
              brainFor(m.slug).identity.diagnostic_question,
              source.concept + " · " + source.claim,
              result?.body ?? source.action,
            ].join("\n\n")
          : result?.body ??
        (proposed
          ? "The proposed step applies " +
            proposed.concept.toLowerCase() +
            ". " +
            (i
              ? "What could make that step backfire? "
              : "What evidence would justify taking that step? ") +
            m.challenge +
            " "
          : i
            ? m.challenge + " "
            : "") +
          source.probe +
          recall,
      step: source.action,
    });
  }
  const dossier = q.mode === "Roundtable" && q.brief && panel.length >= 2
    ? makeDossier(q.brief, replies, picked) : undefined;
  const verdict =
    panel.length >= 3
      ? [
          "First, apply " +
            picked[0].concept.toLowerCase() +
            ". " +
            replies[0].step,
          "Before going further, check the tradeoff raised by " +
            panel[1].name +
            ". " +
            replies[1].step,
          "Use " +
            panel[2].name +
            "’s question to review the result. " +
            panel[2].signature,
        ].join("\n\n")
      : undefined;
  return { ...base, live: replies.some((r) => r.generated), replies, verdict, dossier };
}
// Lessons use the same evidence boundary as chat. The curated idea is always
// retained; model-written examples, steps and reflections are not accepted
// just because their JSON is valid or they avoid impersonation.
function validLesson(
  m: Mentor,
  goal: string,
  candidate: Pick<Lesson, "modern" | "step" | "reflection">,
) {
  const source = readings.find(
    (r) => r.slug === m.slug && r.concept === m.framework,
  );
  if (!source) return false;
  const text = [candidate.modern, candidate.step, candidate.reflection].join(
    " ",
  );
  const knownContext = [
    goal,
    m.idea,
    m.modern,
    m.step,
    m.reflection,
    "24-hour step",
  ].join(" ");
  return (
    checkApplication(m, text) &&
    staysOnTopic(source, candidate.modern) &&
    staysOnTopic(source, text) &&
    supportedNumbers(text, knownContext, source)
  );
}

export async function lesson(m: Mentor, goal: string): Promise<Lesson> {
  if (local)
    try {
      const learned = await localLesson(m, goal);
      if (validLesson(m, goal, learned)) return learned;
    } catch {
      console.warn("Using local lesson");
    }
  if (cloud)
    try {
      const result = await structured(
        guard +
          " Teach this single framework in the context of the learning goal without quotes or personal attributions. Return {idea,modern,step,reflection}. Include the historical context in idea, one contemporary example in modern, a practical 24-hour step, and one reflection question. Keep each field under 65 words.",
        {
          principle: m.framework,
          idea: m.idea,
          method: m.voice,
          focusVocabulary: trainedWords(
            m.slug,
            goal,
            m.framework + " " + m.idea + " " + m.step,
          ).map((t) => t.word),
          goal,
        },
        z.object({
          idea: paragraph,
          modern: paragraph,
          step: paragraph,
          reflection: paragraph,
        }),
      );
      if (validLesson(m, goal, result))
        return { ...result, idea: m.idea, slug: m.slug, live: true };
    } catch {
      console.warn("Using local lesson");
    }
  const { slug, idea, modern, step, reflection } = m;
  return { slug, idea, modern, step, reflection, live: false };
}
