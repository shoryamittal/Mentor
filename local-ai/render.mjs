// A single resident sequence bounds the free service's working set. Each
// completion disposes its sequence before the next user's prompt is evaluated.
import {
  getLlama,
  LlamaCompletion,
  LlamaText,
  SpecialTokensText,
  TokenBias,
} from "node-llama-cpp";
import { fileURLToPath } from "node:url";

import openings from "./openings.json" with { type: "json" };
const llama = await getLlama({ gpu: false, build: "never" });
const model = await llama.loadModel({
  modelPath: fileURLToPath(new URL("../data/render.gguf", import.meta.url)),
  useMmap: false,
  useMlock: false,
  ignoreMemorySafetyChecks: true,
});
const context = await model.createContext({
  contextSize: 1024,
  batchSize: 64,
  threads: 1,
  ignoreMemorySafetyChecks: true,
});
const special = (s) => new SpecialTokensText(s);
let calls = 0;
let busy = 0;
let queue = Promise.resolve();
export class Busy extends Error {}
export async function complete({
  reading,
  question,
  previous,
  journal,
  proposal,
  bias,
  signal,
  retry,
}) {
  if (busy >= 3) throw new Busy();
  busy++;
  const run = queue.then(async () => {
    signal.throwIfAborted();
    const lead = retry ? "" : openings[reading.id];
    const prompt = LlamaText(
      special("<|im_start|>system\n"),
      "Give a practical example in two short sentences. Apply this method: " +
        (retry ? reading.probe + " " + reading.claim : reading.action) +
        " Preserve the user's constraints. Avoid names, quotes and numbers.",
      special("<|im_end|>\n<|im_start|>user\n"),
      [
        previous && "Previous question: " + previous,
        journal && "Background: " + journal,
        proposal && "Challenge this proposal: " + proposal,
        question,
        "Focus on " + reading.concept.toLowerCase() + ".",
      ]
        .filter(Boolean)
        .join("\n"),
      special("<|im_end|>\n<|im_start|>assistant\n"),
      lead,
    );
    if (prompt.tokenize(model.tokenizer).length > 930)
      throw Error("Context too long");
    const tokenBias = TokenBias.for(model);
    for (const { word, logit } of bias) {
      const tokens = model.tokenize(" " + word);
      if (tokens.length === 1) tokenBias.set(tokens[0], { logit });
    }
    const completion = new LlamaCompletion({
      contextSequence: context.getSequence(),
    });
    try {
      const raw = await completion.generateCompletion(prompt, {
        tokenBias,
        temperature: 0.1,
        topK: 50,
        seed: 42,
        maxTokens: 60,
        signal,
        customStopTriggers: ["\n\n", "<|im_end|>"],
      });
      if (raw.trim().length < 16) return "";
      const body = (lead + " " + raw.trim())
        .trim()
        .replace(/^[*\-•]\s*/, "")
        .match(/^.*?[.!?](?=\s|$)/s)?.[0];
      return body && body.length > lead.length + 12 ? body : "";
    } finally {
      completion.dispose({ disposeSequence: true });
      if (++calls % 6 === 0) global.gc?.();
    }
  });
  queue = run.catch(() => {});
  try {
    return await run;
  } finally {
    busy--;
  }
}
