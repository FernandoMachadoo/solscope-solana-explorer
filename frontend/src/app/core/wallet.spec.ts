import { TestBed } from '@angular/core/testing';
import { ADDRESS_A, ADDRESS_B } from '../../testing/fixtures';
import { installPhantom, removePhantom } from '../../testing/phantom';
import { Wallet } from './wallet';

describe('Wallet', () => {
  const create = () => TestBed.inject(Wallet);

  afterEach(removePhantom);

  it('sem a extensão, não conecta nem falha', async () => {
    const wallet = create();

    expect(wallet.installed).toBe(false);
    await expect(wallet.connect()).resolves.toBeNull();
    await wallet.disconnect();
    expect(wallet.error()).toBeNull();
  });

  it('ignora um provedor que não é a Phantom', () => {
    const { provider } = installPhantom(ADDRESS_A);
    provider.isPhantom = false;

    expect(create().installed).toBe(false);
    expect(provider.connect).not.toHaveBeenCalled();
  });

  it('reconecta sem popup quando o site já foi autorizado', async () => {
    const { provider } = installPhantom(ADDRESS_A);
    provider.connect.mockResolvedValue({ publicKey: { toString: () => ADDRESS_A } });

    const wallet = create();

    expect(provider.connect).toHaveBeenCalledWith({ onlyIfTrusted: true });
    await vi.waitFor(() => expect(wallet.address()).toBe(ADDRESS_A));
  });

  it('conecta a pedido e acompanha a troca e a saída da conta', async () => {
    const { changeAccount } = installPhantom(ADDRESS_A);
    const wallet = create();
    expect(wallet.connected()).toBe(false);

    const connecting = wallet.connect();
    expect(wallet.connecting()).toBe(true);

    await expect(connecting).resolves.toBe(ADDRESS_A);
    expect(wallet.connecting()).toBe(false);
    expect(wallet.connected()).toBe(true);
    changeAccount(ADDRESS_B);
    expect(wallet.address()).toBe(ADDRESS_B);
    changeAccount(null);
    expect(wallet.connected()).toBe(false);
  });

  it.each([
    [{ code: 4001 }, 'Conexão cancelada na carteira.'],
    [new Error('x'), 'Não foi possível conectar à Phantom.'],
  ])('explica a falha de conexão', async (failure, message) => {
    const { provider } = installPhantom(ADDRESS_A);
    const wallet = create();
    provider.connect.mockRejectedValue(failure);

    await expect(wallet.connect()).resolves.toBeNull();

    expect(wallet.error()).toBe(message);
    expect(wallet.connecting()).toBe(false);
    wallet.dismissError();
    expect(wallet.error()).toBeNull();
  });

  it('esquece a conta mesmo se a Phantom não confirmar a desconexão', async () => {
    const { provider } = installPhantom(ADDRESS_A);
    const wallet = create();
    await wallet.connect();
    provider.disconnect.mockRejectedValue(new Error('x'));

    await wallet.disconnect();

    expect(wallet.address()).toBeNull();
    expect(wallet.error()).toBe('A Phantom não confirmou a desconexão.');
  });
});
