import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redact } from './log.js';

test('remove URLs e chaves do texto registrado', () => {
  const text = redact(
    'request to https://x.quiknode.pro/abc123/ failed; api-key=abc123 "token":"abc123"',
  );
  assert.doesNotMatch(text, /abc123|quiknode/);
});

test('limita o tamanho da linha', () => {
  assert.equal(redact('a'.repeat(5000)).length, 300);
});
