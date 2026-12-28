import { readdir, readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
const root = new URL("../dist-render/assets/", import.meta.url);
for (const name of await readdir(root)) {
  if (!/\.(js|css)$/.test(name)) continue;
  const file = await readFile(new URL(name, root));
  if (file.length > 1024)
    await writeFile(new URL(name + ".gz", root), gzipSync(file, { level: 9 }));
}
