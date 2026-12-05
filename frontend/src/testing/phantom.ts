type Key = { toString(): string };

const keyOf = (address: string): Key => ({ toString: () => address });

/** Dublê da extensão Phantom. Instalar antes de injetar `Wallet`, que a lê ao ser criado. */
export function installPhantom(address: string) {
  let listener: ((publicKey: Key | null) => void) | undefined;
  const provider = {
    isPhantom: true,
    publicKey: null,
    // Por padrão o site ainda não foi autorizado: a reconexão silenciosa falha
    connect: vi.fn((options?: { onlyIfTrusted?: boolean }) =>
      options?.onlyIfTrusted
        ? Promise.reject(new Error('não autorizado'))
        : Promise.resolve({ publicKey: keyOf(address) }),
    ),
    disconnect: vi.fn(() => Promise.resolve()),
    on: vi.fn((_event: 'accountChanged', handler: (publicKey: Key | null) => void) => {
      listener = handler;
    }),
  };
  window.phantom = { solana: provider };
  return {
    provider,
    changeAccount: (next: string | null) => listener?.(next === null ? null : keyOf(next)),
  };
}

export function removePhantom(): void {
  delete window.phantom;
}
