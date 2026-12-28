import express from "express";
import { readFileSync, accessSync } from "node:fs";
import { fileURLToPath } from "node:url";
const base = fileURLToPath(new URL("../dist-render/", import.meta.url));
const html = readFileSync(base + "index.html", "utf8");
for (const [, asset] of html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g))
  accessSync(base + asset);
const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: https://huggingface.co https://*.huggingface.co https://*.hf.co; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  });
  next();
});
app.get("/healthz", (_req, res) =>
  res.json({ status: "ok", model: "Qwen3-1.7B", inference: "browser" }),
);
app.use(
  express.static(base, {
    setHeaders(res, path) {
      if (path.startsWith(base + "assets/"))
        res.set("Cache-Control", "public,max-age=31536000,immutable");
    },
  }),
);
const server = app.listen(Number(process.env.PORT || 10000), "0.0.0.0", () =>
  console.log("Serving The Mentor Council with on-device AI"),
);
process.on("SIGTERM", () => server.close());
