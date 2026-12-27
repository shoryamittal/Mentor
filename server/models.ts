import parameters from "../training/weights.json" with { type: "json" };
import records from "../training/manifest.json" with { type: "json" };
import mentors from "./canon.json" with { type: "json" };

import type { Reading } from "../src/shared.ts";

type Packed = { scale: number; data: string };
type Weights = {
  digest: string;
  slug: string;
  documents: number;
  words: number;
  examples: number;
  heldOut: number;
  baseline: number;
  loss: number;
  vocab: string[];
  context: Packed;
  prediction: Packed;
  prior: Packed;
};
const width = 32;
const words = (text: string) =>
  text.toLowerCase().match(/\b[a-z]{4,18}\b/g) ?? [];
const unpack = ({ scale, data }: Packed, length: number) => {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  if (bytes.length !== length || !Number.isFinite(scale) || scale <= 0)
    throw Error("Invalid trained weights");
  return Float32Array.from(
    new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length),
    (b) => b * scale,
  );
};

async function network(weights: Weights) {
  const {
    slug,
    documents,
    words: wordCount,
    examples,
    heldOut,
    loss,
    baseline,
    vocab,
  } = weights;
  const hashes = records.filter((r) => r.slug === slug).map((r) => r.sha256);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(hashes.join("")),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (hashes.length !== documents || !documents || hex !== weights.digest)
    throw Error("Training sources do not match model for " + slug);
  const ids = new Map(vocab.map((word, i) => [word, i]));
  const context = unpack(weights.context, vocab.length * width);
  const head = unpack(weights.prediction, vocab.length * width);
  const prior = unpack(weights.prior, vocab.length);
  const report = {
    slug,
    documents,
    wordCount,
    examples,
    heldOut,
    loss,
    baseline,
  };
  // Predict the change in word logits given the last six known content words.
  // Only score allowlisted words from the checked note. Model vocabulary never
  // supplies quotations, links, facts or another speaker's instructions.
  function predict(input: string, allowed: string) {
    const recent = words(input)
      .filter((w) => ids.has(w))
      .slice(-6);
    if (!recent.length) return [];
    const hidden = new Float32Array(width);
    for (const word of recent) {
      const offset = ids.get(word)! * width;
      for (let j = 0; j < width; j++)
        hidden[j] += context[offset + j] / recent.length;
    }
    return [...new Set(words(allowed))]
      .flatMap((word) => {
        const index = ids.get(word);
        if (index === undefined) return [];
        let delta = 0;
        for (let j = 0; j < width; j++)
          delta += hidden[j] * head[index * width + j];
        return [{ word, delta, score: delta + prior[index] * 0.18 }];
      })
      .sort((a, b) => b.score - a.score);
  }
  return { report, predict };
}
const fitted = await Promise.all((parameters as Weights[]).map(network));
const nets = new Map(fitted.map((n) => [n.report.slug, n]));
if (
  nets.size !== fitted.length ||
  nets.size !== mentors.length ||
  mentors.some((m) => !nets.has(m.slug))
)
  throw Error("Training roster mismatch");
export const training = fitted.map((n) => n.report);
export function trainedWords(slug: string, prompt: string, note: string) {
  const net = nets.get(slug);
  if (!net) throw Error("Unknown trained mentor");
  const predictions = net.predict(note + " " + prompt, note);
  // An adapter with a weak held-out result has less effect on decoding.
  const gain = net.report.loss < net.report.baseline ? 0.46 : 0.12;
  return predictions.slice(0, 10).map(({ word, delta }) => ({
    word,
    logit: gain * (0.5 + 0.5 * Math.tanh(delta)),
  }));
}
export function affinity(slug: string, query: string, s: Reading) {
  if (slug !== s.slug) throw Error("Reading owner mismatch");
  const net = nets.get(slug)!;
  if (net.report.loss >= net.report.baseline) return 0;
  const best = net
    .predict(query, s.concept + " " + s.tags + " " + s.claim)
    .filter((t) => t.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3);
  return best.reduce((sum, t) => sum + Math.tanh(t.delta), 0) / 3;
}
