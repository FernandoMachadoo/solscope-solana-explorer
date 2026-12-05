import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientKey } from './client-key.js';

test('IPv4 e IPv4 mapeado são usados inteiros', () => {
  assert.equal(clientKey('203.0.113.7'), '203.0.113.7');
  assert.equal(clientKey('::ffff:203.0.113.7'), '::ffff:203.0.113.7');
});

test('endereços IPv6 do mesmo /64 dividem a chave', () => {
  assert.equal(clientKey('2001:db8:0:1::1'), clientKey('2001:0db8:0000:0001:ffff:1:2:3'));
  assert.notEqual(clientKey('2001:db8:0:1::1'), clientKey('2001:db8:0:2::1'));
});

test('sem IP ainda há uma chave', () => {
  assert.equal(clientKey(undefined), 'desconhecido');
});
