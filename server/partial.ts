// Only display model text during inference. Commit after parsing the full response.
export function partialReplies(text: string, slugs: string[]) {
  function field(key: string) {
    const match = text.match(
      new RegExp('"' + key + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)'),
    );
    if (!match) return "";
    try {
      return JSON.parse('"' + match[1] + '"') as string;
    } catch {
      return "";
    }
  }
  return slugs
    .map((slug, i) => ({
      slug,
      body: field("answer" + (i + 1)),
      step: field("step" + (i + 1)),
    }))
    .filter((r) => r.body);
}
