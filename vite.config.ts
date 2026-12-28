import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// Browser builds have no access to server inference providers or their keys.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: "../local-ai/generate.mjs",
        replacement: fileURLToPath(new URL("./src/device.ts", import.meta.url)),
      },
      {
        find: /^\.\/runtime\.ts$/,
        replacement: fileURLToPath(
          new URL("./src/browserRuntime.ts", import.meta.url),
        ),
      },
    ],
  },
});
