import mentors from "../server/canon.json";
import { answer, lesson, local, mentor } from "../server/engine.ts";
import { readings } from "../server/library.ts";
import { training } from "../server/models.ts";
import { searchCatalog } from "../server/catalog.ts";
import { applyChange, change } from "../server/changes.ts";
import {
  forReading,
  type Reply,
  type Question,
  type State,
  type Entry,
} from "./shared";

const key = "mentor-council.workspace.v1";
function read(): State {
  const raw = localStorage.getItem(key);
  if (raw) {
    const state: State = JSON.parse(raw);
    if (local && !localStorage.getItem(key + ".serverConsent"))
      state.memory = false;
    return state;
  }
  return {
    name: "My workspace",
    entries: [],
    actions: [],
    chats: [],
    lessons: [],
    days: [],
    memory: !local,
  };
}
function save(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    throw Error(
      "Couldn’t save to this browser. Export your workspace and free up storage.",
    );
  }
  return state;
}
export function request(path: string, payload?: unknown) {
  const state = read();
  if (path === "data")
    return { mentors, state, readings, training, local, live: local };
  if (path === "lesson" && local) {
    const { slug, sourceId, goal } = payload as {
      slug: string;
      sourceId?: string;
      goal: string;
    };
    const m = mentor(slug);
    const s = readings.find((r) => r.slug === slug && r.id === sourceId);
    if (sourceId && !s) throw Error("Wrong mentor");
    return lesson(s ? forReading(m, s) : m, goal);
  }
  if (path !== "change") throw Error("This action needs a server.");
  const update = change.parse(payload);
  applyChange(state, update);
  save(state);
  if (local && update.op === "profile")
    localStorage.setItem(key + ".serverConsent", "1");
  return state;
}
function recall(entries: Entry[], question: string) {
  const ignore = new Set(
    "this that with from have want what when where which will would should about your just help more need make better".split(
      " ",
    ),
  );
  const tokens = (s: string) =>
    new Set(
      (s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])
        .filter((w) => !ignore.has(w))
        .map((w) => w.replace(/s$/, "")),
    );
  const terms = tokens(question);
  let hit: Entry | undefined,
    best = 0;
  for (const entry of entries) {
    const matches = [...tokens(entry.text)].filter((w) => terms.has(w)).length;
    if (matches > best) {
      best = matches;
      hit = entry;
    }
  }
  return hit;
}
export async function chat(
  payload: object,
  signal: AbortSignal,
  progress: (items: Reply[]) => void,
) {
  signal.throwIfAborted();
  const q = payload as Question;
  const before = localStorage.getItem(key);
  const state = read();
  const thread = state.chats.find((c) => c.id === q.chatId) ?? {
    id: q.chatId,
    turns: [],
  };
  const entry = state.memory ? recall(state.entries, q.question) : undefined;
  const history = thread.turns.map((t) =>
    t.memory && (!state.memory || !state.entries.some((e) => e.id === t.memory))
      ? { ...t, replies: t.replies.map((r) => ({ ...r, step: "", body: "" })) }
      : t,
  );
  const turn = await answer(q, history, entry, { signal, progress });
  signal.throwIfAborted();
  if (localStorage.getItem(key) !== before)
    throw Error(
      "This workspace changed in another tab. Refresh and try again.",
    );
  thread.turns.push(turn);
  state.chats = [thread, ...state.chats.filter((c) => c.id !== q.chatId)];
  return save(state);
}
export function findPages(params: URLSearchParams) {
  const note = readings.find((r) => r.id === params.get("related"));
  if (note)
    return searchCatalog(
      note.concept + " " + note.tags,
      note.slug,
      3,
      note.url,
    );
  return searchCatalog(
    params.get("query") ?? "",
    params.get("slug") ?? "",
    Number(params.get("limit")),
    "",
    params.get("set") === "training",
  );
}
