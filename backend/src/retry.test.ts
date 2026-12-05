import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isRateLimited, withRetry } from './retry.js';

const rateLimit = () => new Error('429 Too Many Requests');

test('repete em erro 429 até conseguir', async () => {
  let calls = 0;
  const result = await withRetry(async () => {
    calls += 1;
    if (calls < 3) throw rateLimit();
    return 'ok';
  }, [0, 0]);

  assert.equal(result, 'ok');
  assert.equal(calls, 3);
});

test('desiste depois de esgotar as tentativas', async () => {
  let calls = 0;
  const task = async () => {
    calls += 1;
    throw rateLimit();
  };

  await assert.rejects(withRetry(task, [0, 0]), isRateLimited);
  assert.equal(calls, 3);
});

test('não repete outros erros', async () => {
  let calls = 0;
  const task = async () => {
    calls += 1;
    throw new Error('conta inválida');
  };

  await assert.rejects(withRetry(task, [0, 0]), /conta inválida/);
  assert.equal(calls, 1);
});

test('não confunde 429 dentro de um endereço com limite de requisições', () => {
  assert.equal(isRateLimited(new Error('failed to get info about account Ab429cd: erro')), false);
  assert.equal(isRateLimited(new Error('429 Too Many Requests: {}')), true);
  assert.equal(isRateLimited(Object.assign(new Error('limite'), { code: 429 })), true);
});
