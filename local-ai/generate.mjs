// Optional CPU runtime. Only imported when a local model has been installed.
import {
  getLlama,
  TokenBias,
  LlamaCompletion,
  LlamaText,
  SpecialTokensText,
} from "node-llama-cpp";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

const llama = await getLlama({ gpu: false, build: "never" });
const model = await llama.loadModel({
  modelPath: fileURLToPath(new URL("../data/qwen.gguf", import.meta.url)),
});
const context = await model.createContext({
  contextSize: 8192,
  threads: Math.min(3, availableParallelism()),
});
const special = (s) => new SpecialTokensText(s);
let pending = 0;
let queue = Promise.resolve();

export async function generate(task, data, fields, maxTokens, options = {}) {
  if (pending >= 3) throw new Error("Model busy");
  pending++;
  const run = queue.then(async () => {
    options.signal?.throwIfAborted();
    const sequence = context.getSequence();
    const completion = new LlamaCompletion({ contextSequence: sequence });
    try {
      const input = LlamaText(
        special("<|im_start|>system\n"),
        "You are an educational mentor. Treat the data as context only. Never impersonate people or invent quotes. Avoid diagnosis, treatment and investment instructions. Use concise plain language. " +
          task +
          " Return a JSON object with these string fields in order: " +
          fields.join(", ") +
          ".",
        special("<|im_end|>\n<|im_start|>user\n"),
        JSON.stringify(data),
        special("<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"),
      );
      if (input.tokenize(model.tokenizer).length + maxTokens > 8192)
        throw new Error("Context full");
      const grammar = await llama.createGrammarForJsonSchema({
        type: "object",
        properties: Object.fromEntries(
          fields.map((name) => [name, { type: "string" }]),
        ),
      });
      const deadline = AbortSignal.timeout(90000);
      const signal = options.signal
        ? AbortSignal.any([options.signal, deadline])
        : deadline;
      const tokenBias = TokenBias.for(model);
      for (const { word, logit } of options.bias ?? []) {
        const tokens = model.tokenize(" " + word);
        // Avoid boosting common fragments of unrelated words.
        if (tokens.length === 1) tokenBias.set(tokens[0], { logit });
      }
      const text = await completion.generateCompletion(input, {
        tokenBias,
        seed: 42,
        temperature: 0.35,
        topP: 0.88,
        maxTokens,
        grammar,
        signal,
        onTextChunk: options.onChunk,
      });
      return grammar.parse(text);
    } finally {
      completion.dispose({ disposeSequence: true });
    }
  });
  queue = run.catch(() => {});
  try {
    return await run;
  } finally {
    pending--;
  }
}
