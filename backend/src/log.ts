const MAX_LENGTH = 300;

/**
 * URLs de RPC privada carregam a chave na query ou no caminho, e a resposta de erro pode
 * repeti-la. Nada disso pode chegar ao log.
 */
export function redact(text: string): string {
  return text
    .replace(/\b(?:https?|wss?):\/\/[^\s"'<>]+/gi, '[url]')
    .replace(/(api[-_]?key|token|secret)(["']?\s*[=:]\s*["']?)[^\s"'&,}]+/gi, '$1$2[oculto]')
    .slice(0, MAX_LENGTH);
}

/** Registra só nome e mensagem: o objeto de erro inteiro pode conter a requisição à RPC. */
export function logError(context: string, error: unknown): void {
  const summary = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`[${context}] ${redact(summary)}`);
}
