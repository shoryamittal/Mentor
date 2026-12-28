import { features, type Feature } from "./metrics";

type Pending = {
  id: string;
  visitor: string;
  feature: Feature | "visit";
  at: number;
  retry: number;
  attempt: number;
};
const prefix = "council.pending.v1.";
const lifetime = 86400000;
const memory = new Map<string, Pending>();
const inFlight = new Set<string>();
const valid = new Set<string>([...features, "visit"]);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function save(item: Pending) {
  try {
    localStorage.setItem(prefix + item.id, JSON.stringify(item));
  } catch {
    memory.set(item.id, item);
  }
}
function remove(id: string) {
  memory.delete(id);
  try {
    localStorage.removeItem(prefix + id);
  } catch {
    /* private storage */
  }
}
function items() {
  const result = new Map(memory);
  try {
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(prefix)) continue;
      const id = name.slice(prefix.length);
      try {
        const item = JSON.parse(localStorage.getItem(name) ?? "null");
        if (
          !uuid.test(id) ||
          item.id !== id ||
          !uuid.test(item.visitor) ||
          !valid.has(item.feature) ||
          !Number.isSafeInteger(item.at) ||
          !Number.isSafeInteger(item.retry) ||
          !Number.isSafeInteger(item.attempt) ||
          Date.now() - item.at >= lifetime ||
          item.at > Date.now() + 60000
        )
          throw Error();
        result.set(id, item);
      } catch {
        remove(id);
      }
    }
  } catch {
    /* use in-memory entries */
  }
  return [...result.values()];
}
export function discard() {
  for (const item of items()) remove(item.id);
}

// One storage entry per event avoids losing another tab's pending writes.
// Only the fixed vocabulary is sent. Never serialize arbitrary storage content.
async function deliver(item: Pending, permission: () => string | null) {
  const { id, visitor, feature, at } = item;
  if (inFlight.has(id)) return;
  if (permission() !== visitor || Date.now() - at >= lifetime) {
    remove(id);
    return;
  }
  if (!navigator.onLine) return;
  inFlight.add(id);
  try {
    let delay = 0;
    try {
      const result = await fetch("/api/analytics/event", {
        method: "POST",
        body: JSON.stringify({ visitor, feature }),
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": id,
          "X-Event-Time": String(at),
        },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        keepalive: true,
        mode: "same-origin",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      if (
        result.status === 204 ||
        result.status === 400 ||
        result.status === 403
      ) {
        remove(id);
        return;
      }
      delay = Number(result.headers.get("Retry-After")) * 1000;
    } catch {
      /* retry on the next network opportunity */
    }
    if (permission() !== visitor) {
      remove(id);
      return;
    }
    // An acknowledgment in another tab must not be undone by a late failure.
    if (!memory.has(id) && !localStorage.getItem(prefix + id)) return;
    item.retry =
      Date.now() +
      Math.min(
        300000,
        delay > 0 ? delay : 2000 * 2 ** Math.min(item.attempt, 7),
      );
    item.attempt++;
    save(item);
  } finally {
    inFlight.delete(id);
  }
}
export function enqueue(
  feature: Pending["feature"],
  permission: () => string | null,
) {
  const visitor = permission();
  if (!visitor || !uuid.test(visitor) || !valid.has(feature)) return;
  const item = {
    id: crypto.randomUUID(),
    visitor,
    feature,
    at: Date.now(),
    retry: Date.now() + 20000,
    attempt: 0,
  };
  save(item);
  void deliver(item, permission).catch(() => {});
}
export function retryDelivery(permission: () => string | null) {
  function resume(immediate = false) {
    const visitor = permission();
    if (!visitor) {
      discard();
      return;
    }
    let slots = 5 - inFlight.size;
    for (const item of items()) {
      if (item.visitor !== visitor) {
        remove(item.id);
        continue;
      }
      if (slots <= 0) break;
      if (inFlight.has(item.id) || (!immediate && item.retry > Date.now()))
        continue;
      slots--;
      void deliver(item, permission).catch(() => {});
    }
  }
  const wake = () => resume(true);
  const check = () => resume();
  wake();
  const timer = window.setInterval(check, 5000);
  window.addEventListener("online", wake);
  window.addEventListener("analytics-change", check);
  window.addEventListener("storage", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("online", wake);
    window.removeEventListener("analytics-change", check);
    window.removeEventListener("storage", check);
    document.removeEventListener("visibilitychange", check);
  };
}
