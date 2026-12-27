export function generate(
  task: string,
  data: unknown,
  fields: string[],
  maxTokens: number,
  options?: {
    bias?: { word: string; logit: number }[];
    signal?: AbortSignal;
    onChunk?: (value: string) => void;
  },
): Promise<Record<string, string>>;
