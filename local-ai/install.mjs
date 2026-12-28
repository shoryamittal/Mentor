import { mkdir, rename } from "node:fs/promises";
import { existsSync, createReadStream, createWriteStream } from "node:fs";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";

const dir = new URL("../data/", import.meta.url);
await mkdir(dir, { recursive: true });
const render = process.argv.includes("--render");
const filename = render ? "render.gguf" : "qwen.gguf";
const path = new URL(filename, dir),
  partial = new URL(filename + ".part", dir);
const sha = render
  ? "7e6f72643caafc9a68256686638c4d7916f2cec76d1df478d4c3ddcd95a6aed4"
  : "b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897";
async function valid(file) {
  if (!existsSync(file)) return false;
  const h = createHash("sha256");
  for await (const bytes of createReadStream(file)) h.update(bytes);
  return h.digest("hex") === sha;
}
if (!(await valid(path))) {
  console.log(
    render
      ? "Fetching LFM2.5-350M for Render"
      : "Downloading Qwen3 1.7B Q4_K_M (1.11 GB) from Hugging Face.",
  );
  const url = render
    ? "https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf"
    : "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/d7f544eead698dbd1f15126ef60b45a1e1933222/Qwen3-1.7B-Q4_K_M.gguf";
  const response = await fetch(url);
  if (!response.ok) throw new Error("Download failed: " + response.status);
  await pipeline(response.body, createWriteStream(partial));
  if (!(await valid(partial))) throw new Error("Model verification failed");
  await rename(partial, path);
}
await import(render ? "./render.mjs" : "./generate.mjs");
console.log("Local model verified and loaded. Restart the app to use it.");
