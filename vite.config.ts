import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// Browser builds have no access to server inference providers or their keys.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^\.\/runtime\.ts$/,
        replacement: fileURLToPath(
          new URL("./src/browserRuntime.ts", import.meta.url),
        ),
      },
    ],
  },
});
