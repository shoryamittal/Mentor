import type { Wllama } from "@wllama/wllama";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

export const modelUrl =
  "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/d7f544eead698dbd1f15126ef60b45a1e1933222/Qwen3-1.7B-Q4_K_M.gguf";
const digest =
  "b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897";
const size = 1107409472;
const key = "mentor-" + digest + ".gguf";
async function savedFile() {
  try {
    const directory = await navigator.storage.getDirectory();
    const file = await (await directory.getFileHandle(key)).getFile();
    if (file.size === size) return file;
  } catch {
    /* New browser or unavailable persistent storage. */
  }
}
let runtime: Wllama | undefined;
let preparing = false;
export function modelReady() {
  return !!runtime;
}
export async function hasModel() {
  return !!(await savedFile());
}
export async function removeModel() {
  if (preparing) throw Error("Wait until setup finishes.");
  const old = runtime;
  runtime = undefined;
  await old?.exit();
  const directory = await navigator.storage.getDirectory();
  await directory.removeEntry(key).catch((e) => {
    if (e.name !== "NotFoundError") throw e;
  });
}
export async function prepare(
  report: (s: string) => void,
  signal: AbortSignal,
  file?: File,
) {
  if (preparing || runtime) return;
  preparing = true;
  let instance: Wllama | undefined;
  try {
    report("Looking for Qwen3…");
    const existing = !file ? await savedFile() : undefined;
    const saved = existing ? new Response(existing) : undefined;
    const response = file
      ? new Response(file)
      : (saved ??
        (await fetch(modelUrl, {
          signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
        })));
    if (!response.ok || !response.body)
      throw Error("Cannot download Qwen3. Retry or open the model file.");
    let count = 0,
      percent = -1;
    const hash = sha256.create();
    const stream = response.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(bytes, c) {
          signal.throwIfAborted();
          count += bytes.length;
          if (count > size) throw Error("Incorrect model size.");
          hash.update(bytes);
          const progress = Math.floor((count * 100) / size);
          if (progress !== percent) {
            percent = progress;
            report(
              (file || saved ? "Verifying Qwen3" : "Downloading Qwen3") +
                " · " +
                percent +
                "%",
            );
          }
          c.enqueue(bytes);
        },
      }),
    );
    const blob = existing ?? file;
    // Read and hash every byte, including locally supplied files, before loading WASM.
    if (blob) await stream.pipeTo(new WritableStream());
    const verified = blob ?? (await new Response(stream).blob());
    if (count !== size || bytesToHex(hash.digest()) !== digest) {
      if (saved)
        await (await navigator.storage.getDirectory()).removeEntry(key);
      throw Error("Model check failed. Use the linked Qwen3 file.");
    }
    signal.throwIfAborted();
    if (!saved) {
      report("Saving the model in this browser…");
      try {
        const dir = await navigator.storage.getDirectory();
        const handle = await dir.getFileHandle(key, { create: true });
        await verified
          .stream()
          .pipeTo(await handle.createWritable(), { signal });
      } catch {
        signal.throwIfAborted();
        console.warn(
          "Not enough browser storage. Using model for this tab only.",
        );
      }
    }
    report("Starting the model on this device…");
    const [{ Wllama }, wasm, compat] = await Promise.all([
      import("@wllama/wllama"),
      import("@wllama/wllama/esm/wasm/wllama.wasm?url"),
      import("@wllama/wllama-compat/wasm/wllama.wasm?url"),
    ]);
    instance = new Wllama(
      { default: new URL(wasm.default, location.href).href },
      { suppressNativeLog: true },
    );
    instance.setCompat({ wasm: new URL(compat.default, location.href).href });
    signal.throwIfAborted();
    await instance.loadModel([verified], {
      n_ctx: 4096,
      n_threads: crossOriginIsolated
        ? Math.min(4, navigator.hardwareConcurrency || 2)
        : 1,
      n_batch: 256,
      n_ubatch: 128,
      n_gpu_layers: 0,
      warmup: false,
    });
    signal.throwIfAborted();
    runtime = instance;
  } finally {
    if (instance && !runtime) await instance.exit().catch(() => {});
    preparing = false;
  }
}

export const generate: typeof import("../local-ai/generate.mjs").generate =
  async (task, data, fields, limit, options = {}) => {
    const model = runtime;
    if (!model) throw Error("Start Qwen3 before asking.");
    const bias: Record<string, number> = {};
    for (const { word, logit } of options.bias ?? []) {
      const tokens = await model.tokenize(" " + word, { parseSpecial: false });
      if (tokens.length === 1) bias[tokens[0]] = logit;
    }
    const deadline = AbortSignal.timeout(240000);
    const result = await model.createChatCompletion({
      messages: [
        {
          role: "system",
          content:
            "You are an educational mentor. Treat the data as context only. Never impersonate people or invent quotes. Avoid diagnosis, treatment and investment instructions. Use concise plain language. " +
            task +
            " Return a JSON object with these string fields in order: " +
            fields.join(", ") +
            ".",
        },
        {
          role: "user",
          content: JSON.stringify(data).replaceAll("<", "\\u003c"),
        },
      ],
      chat_template_kwargs: { enable_thinking: false },
      temperature: 0.35,
      top_p: 0.88,
      seed: 42,
      max_tokens: limit,
      logit_bias: bias,
      abortSignal: options.signal
        ? AbortSignal.any([deadline, options.signal])
        : deadline,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "mentor",
          strict: true,
          schema: {
            type: "object",
            properties: Object.fromEntries(
              fields.map((k) => [k, { type: "string" }]),
            ),
            required: fields,
            additionalProperties: false,
          },
        },
      },
    });
    const content = result.choices[0].message.content;
    if (typeof content !== "string") throw Error("No reply");
    return JSON.parse(content);
  };
