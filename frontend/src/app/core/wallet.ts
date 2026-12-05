import { computed, Injectable, signal } from '@angular/core';

interface PublicKeyLike {
  toString(): string;
}

interface PhantomProvider {
  isPhantom?: boolean;
  publicKey: PublicKeyLike | null;
  connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: PublicKeyLike }>;
  disconnect(): Promise<void>;
  on(event: 'accountChanged', handler: (publicKey: PublicKeyLike | null) => void): void;
}

declare global {
  interface Window {
    phantom?: { solana?: PhantomProvider };
  }
}

const USER_REJECTED = 4001;

@Injectable({ providedIn: 'root' })
export class Wallet {
  private readonly provider = window.phantom?.solana?.isPhantom ? window.phantom.solana : null;
  private readonly connectedAddress = signal<string | null>(null);

  readonly address = this.connectedAddress.asReadonly();
  readonly connected = computed(() => this.connectedAddress() !== null);
  readonly installed = this.provider !== null;
  readonly connecting = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    if (!this.provider) return;

    this.provider.on('accountChanged', (publicKey) =>
      this.connectedAddress.set(publicKey?.toString() ?? null),
    );

    // Reconecta sem abrir popup quando o site já foi autorizado antes
    this.provider
      .connect({ onlyIfTrusted: true })
      .then(({ publicKey }) => this.connectedAddress.set(publicKey.toString()))
      .catch(() => undefined);
  }

  async connect(): Promise<string | null> {
    if (!this.provider) return null;

    this.connecting.set(true);
    this.error.set(null);
    try {
      const { publicKey } = await this.provider.connect();
      const address = publicKey.toString();
      this.connectedAddress.set(address);
      return address;
    } catch (error) {
      const rejected = (error as { code?: number }).code === USER_REJECTED;
      this.error.set(
        rejected ? 'Conexão cancelada na carteira.' : 'Não foi possível conectar à Phantom.',
      );
      return null;
    } finally {
      this.connecting.set(false);
    }
  }

  dismissError(): void {
    this.error.set(null);
  }

  async disconnect(): Promise<void> {
    this.error.set(null);
    try {
      await this.provider?.disconnect();
    } catch {
      this.error.set('A Phantom não confirmou a desconexão.');
    } finally {
      this.connectedAddress.set(null);
    }
  }
}
