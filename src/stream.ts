import type { State, Reply } from "./shared";

export async function streamChat(
  payload: object,
  signal: AbortSignal,
  progress: (replies: Reply[]) => void,
): Promise<State> {
  if (
    import.meta.env.MODE === "standalone" ||
    import.meta.env.MODE === "render"
  )
    return (await import("./standalone")).chat(payload, signal, progress);
  const res = await fetch("/api/chat", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/x-ndjson",
    },
    body: JSON.stringify(payload),
  });
  if (res.status === 429)
    throw Error("Too many requests. Please wait a minute.");
  if (!res.ok || !res.body)
    throw Error("Unable to reach the Council. Try again.");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (pending + value).split("\n");
    pending = lines.pop()!;
    for (const line of lines) {
      const item = JSON.parse(line);
      if (item.error) throw Error(item.error);
      if (item.state) return item.state;
      if (item.progress) progress(item.progress);
    }
  }
  throw Error("Connection interrupted. Please refresh your history.");
}
