import type { Redis } from "ioredis";
import { dayMs, record, type Entry } from "./record.ts";

// A bounded second copy on the Render web process covers an independent
// Redis restart, even if the visitor has closed the page. No raw IDs.
export function liveBuffer(
  db: Redis,
  prefix: string,
  meta: string,
  clock: () => number,
) {
  const pending = new Map<string, Entry>();
  let lastGeneration: string | undefined;
  let restoring: Promise<void> | undefined;
  function remember(entry: Entry) {
    if (!pending.has(entry.id)) {
      if (pending.size >= 5000) pending.delete(pending.keys().next().value!);
      pending.set(entry.id, entry);
    }
  }
  async function replay() {
    const generation = await db.hget(meta, "generation");
    if (!generation) throw Error("Missing live store");
    if (lastGeneration === generation) return;
    for (const [id, entry] of pending) {
      if (clock() - entry.at > dayMs) pending.delete(id);
      else if ((await record(db, prefix, meta, entry, clock())) === 2)
        pending.delete(id);
    }
    lastGeneration = generation;
  }
  async function confirm() {
    const saved = await db.hget(meta, "saved");
    if (saved === null) return;
    const ids = Array.from(pending.keys());
    for (let i = 0; i < ids.length; i += 200) {
      const batch = ids.slice(i, i + 200);
      const query = db.pipeline();
      for (const id of batch) query.hget(prefix + "e:" + id, "seen");
      const values = await query.exec();
      if (!values || (await db.hget(meta, "generation")) !== lastGeneration)
        return;
      for (const [index, [err, seen]] of values.entries()) {
        const id = batch[index],
          item = pending.get(id);
        if (
          !err &&
          item &&
          ((seen !== null && Number(seen) <= Number(saved)) ||
            clock() - item.at > dayMs)
        )
          pending.delete(id);
      }
    }
  }
  return {
    remember,
    confirm,
    restore: () =>
      (restoring ??= replay().finally(() => {
        restoring = undefined;
      })),
  };
}
