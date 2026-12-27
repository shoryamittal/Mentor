export function generate(
  task: string,
  data: unknown,
  fields: string[],
  maxTokens: number,
  options?: { signal?: AbortSignal; onChunk?: (value: string) => void },
): Promise<Record<string, string>>;
