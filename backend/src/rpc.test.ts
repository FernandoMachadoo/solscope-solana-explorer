// Exercita a Connection real do web3.js contra um servidor RPC falso local (sem internet)
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { Keypair } from '@solana/web3.js';
import { isRateLimited } from './retry.js';
import { RpcBudget, RpcBusyError, RpcTimeoutError } from './rpc.js';
import { connectRpc, createSolanaService } from './solana.js';

const servers: ReturnType<typeof createServer>[] = [];
after(() => {
  for (const server of servers) {
    server.closeAllConnections();
    server.close();
  }
});

async function fakeRpc(handler: RequestListener, settings = {}) {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/?api-key=chave`;
  return connectRpc({
    rpcUrls: { devnet: url, 'mainnet-beta': url },
    rpcTimeoutMs: 2000,
    rpcCallsPer10s: 60,
    ...settings,
  });
}

const reply =
  (result: unknown): RequestListener =>
  (req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ jsonrpc: '2.0', id: JSON.parse(body).id, result }));
    });
  };

const accountResult = { context: { slot: 1 }, value: null };

test('lê a resposta de uma RPC saudável', async () => {
  const rpc = await fakeRpc(reply(accountResult));
  const { value } = await rpc('devnet').client.getAccountInfoAndContext(
    Keypair.generate().publicKey,
  );
  assert.equal(value, null);
});

test('RPC que não responde estoura o prazo', async () => {
  const rpc = await fakeRpc(() => {}, { rpcTimeoutMs: 100 });
  await assert.rejects(rpc('devnet').client.getEpochInfo(), RpcTimeoutError);
});

test('teto esgotado impede a chamada de sair', async () => {
  let received = 0;
  const handler = reply(accountResult);
  const rpc = await fakeRpc(
    (req, res) => {
      received += 1;
      handler(req, res);
    },
    { rpcCallsPer10s: 1 },
  );
  const key = Keypair.generate().publicKey;

  await rpc('devnet').client.getAccountInfoAndContext(key);
  await assert.rejects(rpc('devnet').client.getAccountInfoAndContext(key), RpcBusyError);
  assert.equal(received, 1);
});

test('HTTP 429 é reconhecido como limite de requisições', async () => {
  const rpc = await fakeRpc((_req, res) => {
    res.writeHead(429).end('slow down');
  });
  await assert.rejects(rpc('devnet').client.getEpochInfo(), isRateLimited);
});

test('conta continua respondendo quando só os tokens falham', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  const rpc = await fakeRpc((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const { id, method } = JSON.parse(body);
      if (method === 'getAccountInfo') {
        res.end(JSON.stringify({ jsonrpc: '2.0', id, result: accountResult }));
      } else {
        res.writeHead(500).end(`falha em http://rpc.exemplo/?api-key=segredo`);
      }
    });
  });

  const account = await createSolanaService(rpc).getAccount(
    'devnet',
    Keypair.generate().publicKey.toBase58(),
  );
  assert.equal(account.tokensUnavailable, true);
  const output = logged.mock.calls.map((call) => String(call.arguments[0])).join('\n');
  assert.ok(output.length > 0);
  assert.doesNotMatch(output, /segredo|rpc\.exemplo/);
});

test('o balde repõe fichas com o tempo', () => {
  let now = 0;
  const budget = new RpcBudget(2, 1000, () => now);
  assert.ok(budget.take());
  assert.ok(budget.take());
  assert.equal(budget.take(), false);
  now = 500;
  assert.ok(budget.take());
  assert.equal(budget.take(), false);
});
