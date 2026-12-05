import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TtlCache } from './cache.js';

test('expira entradas depois do TTL', () => {
  let now = 0;
  const cache = new TtlCache<string>(100, 10, () => now);
  cache.set('a', 'valor');

  now = 99;
  assert.equal(cache.get('a'), 'valor');
  now = 100;
  assert.equal(cache.get('a'), undefined);
});

test('remove a entrada mais antiga ao atingir o limite', () => {
  const cache = new TtlCache<number>(1000, 2);
  cache.set('a', 1);
  cache.set('b', 2);
  cache.set('c', 3);

  assert.equal(cache.get('a'), undefined);
  assert.equal(cache.get('b'), 2);
  assert.equal(cache.get('c'), 3);
});

test('getOrLoad só chama o loader em cache miss', async () => {
  const cache = new TtlCache<number>(1000);
  let calls = 0;
  const load = async () => ++calls;

  assert.equal(await cache.getOrLoad('a', load), 1);
  assert.equal(await cache.getOrLoad('a', load), 1);
  assert.equal(calls, 1);
});

test('cargas simultâneas da mesma chave são deduplicadas e falhas não são guardadas', async () => {
  const cache = new TtlCache<number>(1000);
  let calls = 0;
  const fail = async () => {
    calls += 1;
    throw new Error('falhou');
  };

  const results = await Promise.allSettled([
    cache.getOrLoad('a', fail),
    cache.getOrLoad('a', fail),
  ]);
  assert.ok(results.every((result) => result.status === 'rejected'));
  assert.equal(calls, 1);
  assert.equal(await cache.getOrLoad('a', async () => 7), 7);
});
