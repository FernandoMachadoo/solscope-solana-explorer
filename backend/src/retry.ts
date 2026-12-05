const DEFAULT_DELAYS_MS = [400, 1000];
// HTTP 429 chega como "429 Too Many Requests: ..."; um "429" solto pode ser parte de um endereço
const RATE_LIMIT_MESSAGE = /^429\b|\b429 Too Many Requests\b|\bToo Many Requests\b/i;
const RATE_LIMIT_CODES: unknown[] = [429, -32429];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function isRateLimited(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    RATE_LIMIT_CODES.includes((error as { code?: unknown }).code) ||
    RATE_LIMIT_MESSAGE.test(error.message)
  );
}

/** Repete a chamada apenas em erro 429; qualquer outra falha sobe na hora. */
export async function withRetry<T>(
  task: () => Promise<T>,
  delaysMs: number[] = DEFAULT_DELAYS_MS,
): Promise<T> {
  for (const delay of delaysMs) {
    try {
      return await task();
    } catch (error) {
      if (!isRateLimited(error)) throw error;
      await wait(delay);
    }
  }
  return task();
}
