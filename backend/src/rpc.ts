const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;

/** A RPC não respondeu dentro do prazo. */
export class RpcTimeoutError extends Error {
  override readonly name = 'RpcTimeoutError';

  constructor() {
    super('A RPC não respondeu a tempo.');
  }
}

/** O teto de chamadas desta API foi atingido; a chamada nem chegou a sair. */
export class RpcBusyError extends Error {
  override readonly name = 'RpcBusyError';

  constructor() {
    super('Teto de chamadas à RPC atingido.');
  }
}

/** Balde de fichas: permite rajadas até a capacidade e repõe continuamente ao longo da janela. */
export class RpcBudget {
  private tokens: number;
  private updatedAt: number;

  constructor(
    private readonly capacity: number,
    private readonly windowMs = 10_000,
    private readonly now: () => number = Date.now,
  ) {
    this.tokens = capacity;
    this.updatedAt = now();
  }

  available(): number {
    const now = this.now();
    const refill = ((now - this.updatedAt) / this.windowMs) * this.capacity;
    this.tokens = Math.min(this.capacity, this.tokens + Math.max(0, refill));
    this.updatedAt = now;
    return Math.floor(this.tokens);
  }

  take(): boolean {
    if (this.available() < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

async function readLimited(response: Response, maxBytes: number): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Sair do laço com erro cancela o stream e libera a conexão
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new Error('Resposta da RPC grande demais.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * fetch usado pela Connection: é o único ponto por onde passa toda chamada à RPC (inclusive as
 * repetições), então o teto, o prazo e o limite de tamanho valem para todas.
 */
export function createRpcFetch(
  budget: RpcBudget,
  timeoutMs: number,
  maxBytes = MAX_RESPONSE_BYTES,
): typeof fetch {
  return async (input, init) => {
    if (!budget.take()) throw new RpcBusyError();
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const response = await fetch(input, { ...init, signal });
      const body = await readLimited(response, maxBytes);
      return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    } catch (error) {
      if (signal.aborted) throw new RpcTimeoutError();
      throw error;
    }
  };
}
