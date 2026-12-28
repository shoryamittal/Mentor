import sources from "./sources.json" with { type: "json" };
import profiles from "./canon.json" with { type: "json" };
import type { Mentor, Reading } from "../src/shared.ts";

export const readings: Reading[] = sources;
export function forMentor(slug: string) {
  return readings.filter((s) => s.slug === slug);
}

export const terms = (text: string) =>
  text
    .toLowerCase()
    .replace(/@[\w-]+/g, "")
    .match(/[a-z0-9]+/g)
    ?.map((w) =>
      w.length > 4 ? w.replace(/ies$/, "y").replace(/(?<![us])s$/, "") : w,
    ) ?? [];

// Fail closed on known contradictions even if a keyword matches.
// These checks catch common failures and cannot establish entailment.
const contradictions: Record<string, RegExp> = {
  "jocko-willink/decentralized-command":
    /\b(?:limit|reduce|restrict) (?:the number of )?(?:your team.s )?decisions|\b(?:centralize|micromanage|require your approval)\b/i,
  "cal-newport/slow-productivity":
    /\b(?:prioritize|focus on|allocate|devote|spend)\b[^.!?]{0,60}\b(?:low[- ]value|busywork|unimportant)\b/i,
  "nassim-taleb/fat-tails":
    /\b(?:accurately predict|guarantee|reliably forecast|certainly predict)/i,
};
export function staysOnTopic(source: Reading, text: string) {
  if (
    contradictions[source.id]?.test(text) ||
    /\b(?:ignore|push through|disregard) (?:the |your |physical )?pain\b/i.test(
      text,
    )
  )
    return false;
  const words = terms(text);
  return source.markers
    .split(" ")
    .some((prefix) => words.some((w) => w.startsWith(prefix)));
}
export function checkApplication(m: Mentor, text: string) {
  if (
    /\b(?:in my book|in my experience|when i was|i founded|as mentioned by|as stated by|i wrote|as [a-z]+ [a-z]+ once|i published|as [a-z]+ [a-z]+ said)\b|\b(?:i am|i’m|i'm) (?:the real|your mentor|marcus|naval|james|warren|andrew|alex|david|cal|robert|jocko|jordan|carl|nassim|chris|charlie|ray|viktor|seneca|richard|peter|elon|bill|jensen|john|rockefeller)\b|https?:|www\.|\b(?:as an ai|i am (?:elon|bill|jensen|john|rockefeller)|according to|quoted|once said|chapter \d|isbn|doi:|source:|as (?:an? )?(?:language model|assistant))\b|[“”"]|\[\d+\]/i.test(
      text,
    )
  )
    return false;
  for (const other of profiles) {
    const name = other.name.split(" ").at(-1)!;
    if (
      new RegExp("\\b" + other.name.replaceAll(".", "\\.") + "\\b", "i").test(
        text,
      )
    )
      return false;
    if (
      other.slug !== m.slug &&
      name !== "Clear" &&
      new RegExp("\\b" + name + "\\b", "i").test(text)
    )
      return false;
    if (
      other.slug !== m.slug &&
      forMentor(other.slug).some(
        (r) =>
          r.concept.length > 11 &&
          text.toLowerCase().includes(r.concept.toLowerCase()),
      )
    )
      return false;
  }
  return true;
}

export function supportedNumbers(
  body: string,
  question: string,
  source: Reading,
) {
  // Do not let the model invent statistics, costs or large worked examples.
  const numbers = (s: string) =>
    s.replaceAll(",", "").match(/\d+(?:\.\d+)?%?/g) ?? [];
  const allowed = new Set(
    numbers([question, source.claim, source.probe, source.action].join(" ")),
  );
  return numbers(body).every((n) => allowed.has(n) || /^[1-9]$/.test(n));
}
