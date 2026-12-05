interface Entry<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache<T> {
  private readonly entries = new Map<string, Entry<T>>();
  private readonly pending = new Map<string, Promise<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 500,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.ttlMs): void {
    // Map preserva a ordem de inserção: a primeira chave é a mais antiga
    if (!this.entries.has(key) && this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, { value, expiresAt: this.now() + ttlMs });
  }

  /**
   * Pedidos simultâneos da mesma chave compartilham uma única carga. Falhas não são guardadas;
   * `ttlFor` encurta a validade de um valor (0 = não guardar).
   */
  getOrLoad(key: string, load: () => Promise<T>, ttlFor?: (value: T) => number): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) return Promise.resolve(cached);

    let loading = this.pending.get(key);
    if (!loading) {
      loading = load()
        .then((value) => {
          const ttl = ttlFor ? ttlFor(value) : this.ttlMs;
          if (ttl > 0) this.set(key, value, ttl);
          return value;
        })
        .finally(() => this.pending.delete(key));
      this.pending.set(key, loading);
    }
    return loading;
  }
}
