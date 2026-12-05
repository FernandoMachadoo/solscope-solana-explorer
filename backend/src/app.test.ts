import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram } from '@solana/web3.js';
import { createApp, parseSignature } from './app.js';
import type { AppOptions } from './app.js';
import { RpcBudget, RpcBusyError, RpcTimeoutError } from './rpc.js';
import { createSolanaService } from './solana.js';
import type { RpcClient } from './solana.js';
import { TOKEN_PROGRAMS } from './tokens.js';

const ADDRESS = Keypair.generate().publicKey.toBase58();
const signatureOf = (char: string) => char.repeat(87);
const servers: { close(): void }[] = [];
after(() => servers.forEach((server) => server.close()));

function parsedTx(signature: string) {
  return {
    slot: 1,
    blockTime: 1_700_000_000,
    transaction: {
      signatures: [signature],
      message: {
        accountKeys: [{ pubkey: new PublicKey(ADDRESS), signer: true, writable: true }],
        instructions: [{ programId: SystemProgram.programId, parsed: { type: 'transfer' } }],
      },
    },
    meta: {
      err: null,
      fee: 5000,
      preBalances: [LAMPORTS_PER_SOL],
      postBalances: [0],
      logMessages: Array.from({ length: 300 }, () => 'x'.repeat(2000)),
      innerInstructions: [],
    },
  };
}

function tokenAccount(mint: string, uiAmount: number) {
  return {
    account: { data: { parsed: { info: { mint, tokenAmount: { uiAmount, decimals: 6 } } } } },
  };
}

type Overrides = Partial<Record<keyof RpcClient, (...args: never[]) => unknown>>;

function fakeClient(overrides: Overrides = {}) {
  const calls: Record<string, number> = {};
  const methods: Overrides = {
    getRecentPerformanceSamples: () => [],
    getEpochInfo: () => ({ epoch: 1, slotIndex: 1, slotsInEpoch: 10, absoluteSlot: 11 }),
    getAccountInfoAndContext: () => ({ value: null }),
    getParsedTokenAccountsByOwner: () => ({ value: [] }),
    getSignaturesForAddress: () => [],
    getParsedTransaction: (signature: string) => parsedTx(signature),
    ...overrides,
  };
  const client = Object.fromEntries(
    Object.entries(methods).map(([name, method]) => [
      name,
      async (...args: never[]) => {
        calls[name] = (calls[name] ?? 0) + 1;
        return method!(...args);
      },
    ]),
  ) as unknown as RpcClient;
  return { client, calls };
}

async function start(overrides: Overrides = {}, options: AppOptions = {}, budget?: RpcBudget) {
  const { client, calls } = fakeClient(overrides);
  const service = createSolanaService(() => ({ client, budget }));
  const server = createApp({ service, ...options }).listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = async (path: string, headers?: Record<string, string>) => {
    const response = await fetch(base + path, { headers });
    return { response, status: response.status, body: await response.json() };
  };
  return { get, calls };
}

const signatures =
  (...chars: string[]) =>
  () =>
    chars.map((char) => ({ signature: signatureOf(char), slot: 1, blockTime: 1, err: null }));

test('responde com cabeçalhos de segurança, sem x-powered-by e com CORS da porta 4201', async () => {
  const { get } = await start();
  const { response, status } = await get('/health', { Origin: 'http://localhost:4201' });

  assert.equal(status, 200);
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:4201');
});

test('rota desconhecida e URL mal codificada respondem JSON com status 4xx', async () => {
  const { get } = await start();

  const unknown = await get('/api/nada');
  assert.equal(unknown.status, 404);
  assert.equal(typeof unknown.body.message, 'string');

  const malformed = await get('/api/accounts/%E0%A4%A');
  assert.equal(malformed.status, 400);
  assert.equal(typeof malformed.body.message, 'string');
});

test('rejeita endereço, assinatura e cluster inválidos sem chamar a RPC', async () => {
  const { get, calls } = await start();

  for (const path of [
    `/api/accounts/${'A'.repeat(5000)}`,
    '/api/accounts/curto',
    `/api/accounts/${'0'.repeat(44)}`,
    '/api/transactions/abc',
    `/api/accounts/${ADDRESS}/transactions?before=abc`,
    '/api/network?cluster=testnet',
  ]) {
    assert.equal((await get(path)).status, 400, path);
  }
  assert.deepEqual(calls, {});
});

test('429 do limite por IP responde JSON, com teto menor no histórico', async () => {
  const { get } = await start({}, { historyLimit: 1 });
  const path = `/api/accounts/${ADDRESS}/transactions`;

  assert.equal((await get(path)).status, 200);
  const limited = await get(path);
  assert.equal(limited.status, 429);
  assert.equal(typeof limited.body.message, 'string');
  assert.equal((await get('/api/network')).status, 200);
});

test('limita o tamanho da página do histórico', async () => {
  let requested = 0;
  const { get } = await start({
    getSignaturesForAddress: (_key: never, options: { limit: number }) => {
      requested = options.limit;
      return [];
    },
  } as Overrides);

  await get(`/api/accounts/${ADDRESS}/transactions?limit=1000`);
  assert.equal(requested, 15);
});

test('pedidos simultâneos compartilham a mesma carga', async () => {
  const { get, calls } = await start({
    getEpochInfo: async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { epoch: 1, slotIndex: 1, slotsInEpoch: 10, absoluteSlot: 11 };
    },
  });

  await Promise.all(Array.from({ length: 10 }, () => get('/api/network')));
  assert.equal(calls.getEpochInfo, 1);
});

test('soma contas do mesmo mint e inclui Token-2022', async () => {
  const { get } = await start({
    getParsedTokenAccountsByOwner: (_owner: never, filter: { programId: PublicKey }) => ({
      value: filter.programId.equals(TOKEN_PROGRAMS[0])
        ? [tokenAccount('A', 0.1), tokenAccount('A', 0.2), tokenAccount('B', 0)]
        : [tokenAccount('C', 5)],
    }),
  } as Overrides);

  const { body } = await get(`/api/accounts/${ADDRESS}`);
  assert.deepEqual(body.tokens, [
    { mint: 'C', amount: 5, decimals: 6 },
    { mint: 'A', amount: 0.3, decimals: 6 },
  ]);
  assert.equal(body.tokensUnavailable, undefined);
});

test('falha na consulta de tokens não derruba a conta', async () => {
  const { get } = await start({
    getParsedTokenAccountsByOwner: () => {
      throw new Error('indisponível');
    },
  });

  const { status, body } = await get(`/api/accounts/${ADDRESS}`);
  assert.equal(status, 200);
  assert.deepEqual(body.tokens, []);
  assert.equal(body.tokensUnavailable, true);
});

test('corta a lista de tokens muito grande e informa o total', async () => {
  const { get } = await start({
    getParsedTokenAccountsByOwner: (_owner: never, filter: { programId: PublicKey }) => ({
      value: filter.programId.equals(TOKEN_PROGRAMS[0])
        ? Array.from({ length: 150 }, (_, i) => tokenAccount(`m${i}`, i + 1))
        : [],
    }),
  } as Overrides);

  const { body } = await get(`/api/accounts/${ADDRESS}`);
  assert.equal(body.tokens.length, 100);
  assert.equal(body.tokensTruncated, true);
  assert.equal(body.tokenCount, 150);
});

test('erro em uma transação deixa só aquela linha parcial', async () => {
  const { get } = await start({
    getSignaturesForAddress: signatures('a', 'b', 'c'),
    getParsedTransaction: (signature: string) => {
      if (signature === signatureOf('a')) throw new Error('resposta inesperada');
      return parsedTx(signature);
    },
  } as Overrides);

  const { status, body } = await get(`/api/accounts/${ADDRESS}/transactions`);
  assert.equal(status, 200);
  assert.deepEqual(
    body.items.map((item: { partial: boolean }) => item.partial),
    [true, false, false],
  );
});

test('depois de um timeout o histórico para de insistir', async () => {
  const { get, calls } = await start({
    getSignaturesForAddress: signatures('a', 'b', 'c', 'd', 'e', 'f'),
    getParsedTransaction: () => {
      throw new RpcTimeoutError();
    },
  });

  const { status, body } = await get(`/api/accounts/${ADDRESS}/transactions`);
  assert.equal(status, 200);
  assert.equal(body.items.length, 6);
  assert.ok(calls.getParsedTransaction <= 2);
});

test('com o teto quase esgotado o histórico sai parcial sem buscar transações', async () => {
  const { get, calls } = await start(
    { getSignaturesForAddress: signatures('a', 'b') },
    {},
    new RpcBudget(5),
  );

  const { body } = await get(`/api/accounts/${ADDRESS}/transactions`);
  assert.ok(body.items.every((item: { partial: boolean }) => item.partial));
  assert.equal(calls.getParsedTransaction, undefined);
});

test('transação inexistente fica em cache negativo', async () => {
  const { get, calls } = await start({ getParsedTransaction: () => null });
  const path = `/api/transactions/${signatureOf('z')}`;

  assert.equal((await get(path)).status, 404);
  assert.equal((await get(path)).status, 404);
  assert.equal(calls.getParsedTransaction, 1);
});

test('detalhe corta logs grandes', async () => {
  const { get } = await start();
  const { body } = await get(`/api/transactions/${signatureOf('a')}`);

  assert.equal(body.logs.length, 200);
  assert.equal(body.logs[0].length, 1000);
  assert.equal(body.logsTruncated, true);
});

test('traduz falhas da RPC em 503, 504 e 502', async (t) => {
  t.mock.method(console, 'error', () => {});
  const cases: [Error, number][] = [
    [new RpcBusyError(), 503],
    [new RpcTimeoutError(), 504],
    [new Error('quebrou'), 502],
  ];

  for (const [error, expected] of cases) {
    const { get } = await start({
      getEpochInfo: () => {
        throw error;
      },
    });
    const { status, body, response } = await get('/api/network');
    assert.equal(status, expected);
    assert.equal(typeof body.message, 'string');
    if (expected === 503) assert.equal(response.headers.get('retry-after'), '10');
  }
});

test('assinatura com formato aceito mas que não tem 64 bytes é recusada', () => {
  assert.throws(() => parseSignature('1'.repeat(88)), /Assinatura/);
  assert.equal(parseSignature('1'.repeat(64)), '1'.repeat(64));
});
