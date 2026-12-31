import { brains } from "../src/data/brains.generated.ts";
import type { Reading } from "../src/shared.ts";

export type Brain = {
  identity: { slug: string; pillar: string; diagnostic_question: string; bias: string };
  frameworks: {
    id: string; name: string; trigger_conditions: string[]; variables_required: string[];
    step_by_step_diagnostic: string[]; failure_modes: string[]; source_id: string;
  }[];
  heuristics_and_redlines: { rules: string[]; risk_class: string; risk_cap: number };
  voice_dna: { guidance: string; cadence: string; sentence_range: number[]; signature_lexicon: string[]; forbidden_phrases: string[] };
  cases_and_scars: { source_id: string; title: string; locator: string; url: string; kind: string; account: string; application: string }[];
  adversarial_edges: { peer: string; disagreement: string }[];
  verified_quotes: { text: string; url: string; locator: string; sha256: string; tags: string }[];
};
export const brainFor = (slug: string) => {
  const brain = brains[slug];
  if (!brain) throw Error("Unknown brain");
  return brain;
};
const tokens = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
const documents = Object.values(brains).flatMap((b) => b.frameworks).map((f) => {
  const words = tokens([f.name, ...f.trigger_conditions, ...f.variables_required].join(" "));
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return { id: f.id, words, counts };
});
const averageLength = documents.reduce((n, d) => n + d.words.length, 0) / documents.length;
const frequency = new Map<string, number>();
for (const d of documents)
  for (const w of d.counts.keys()) frequency.set(w, (frequency.get(w) ?? 0) + 1);
const generic = new Set(["unlock your potential", "in today’s fast-paced world", "leverage synergy"]);

// BM25 over the editorial framework index. Phrase matches reward specificity.
export function frameworkFit(query: string, reading: Reading) {
  const d = documents.find((x) => x.id === reading.id);
  if (!d) return 0;
  const q = [...new Set(tokens(query))];
  let score = 0;
  for (const w of q) {
    const tf = d.counts.get(w) ?? 0;
    const df = frequency.get(w) ?? 0;
    const idf = Math.log(1 + (documents.length - df + 0.5) / (df + 0.5));
    score += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * d.words.length / averageLength));
  }
  const normalized = tokens(query).join(" ");
  const phrase = tokens(reading.concept).join(" ");
  if (phrase && normalized.includes(phrase)) score += 2;
  for (const filler of generic) if (query.toLowerCase().includes(filler)) score -= 0.15;
  return Math.max(0, score);
}

export function validateRealism(slug: string, text: string) {
  const brain = brainFor(slug);
  const lower = text.toLowerCase();
  if (brain.voice_dna.forbidden_phrases.some((p) => lower.includes(p.toLowerCase()))) return false;
  const quoted = [...text.matchAll(/[“"]([^”"\n]+)[”"]/g)].map((m) => m[1]);
  return quoted.every((q) => brain.verified_quotes.some((v) => v.text === q)) &&
    !/[“”"]/.test(text.replace(/[“"]([^”"\n]+)[”"]/g, ""));
}
