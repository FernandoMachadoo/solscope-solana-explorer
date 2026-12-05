// Garante que a CSP de frontend/vercel.json continua compatível com o index.html.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { URL } from 'node:url';

const frontend = new URL('../../frontend/', import.meta.url);
const read = (path) => readFileSync(new URL(path, frontend), 'utf8');

const config = JSON.parse(read('vercel.json'));
const headers = new Map(
  config.headers
    .find((rule) => rule.source === '/(.*)')
    .headers.map(({ key, value }) => [key, value]),
);
const csp = new Map(
  headers
    .get('Content-Security-Policy')
    .split(';')
    .map((directive) => directive.trim().split(/\s+/))
    .map(([name, ...values]) => [name, values]),
);

/** O navegador normaliza as quebras de linha antes de calcular o hash. */
function inlineScriptHashes(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes]) => !/\ssrc\s*=/i.test(attributes))
    .map(([, , code]) => code.replace(/\r\n?/g, '\n'))
    .map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
}

function assertHashesMatch(path) {
  const found = inlineScriptHashes(read(path));
  const allowed = csp.get('script-src').filter((value) => value.startsWith("'sha256-"));
  assert.deepEqual(
    allowed.toSorted(),
    found.toSorted(),
    `Hash divergente: atualize script-src em frontend/vercel.json para ${found.join(' ')}`,
  );
}

test('os hashes da CSP correspondem aos scripts inline do index.html', () => {
  assertHashesMatch('src/index.html');
});

const built = 'dist/frontend/browser/index.html';

test(
  'os hashes da CSP correspondem aos scripts inline do build',
  { skip: !existsSync(new URL(built, frontend)) && !process.env.CI && 'sem build local' },
  () => {
    assertHashesMatch(built);
    // Manipuladores inline (ex.: onload do CSS crítico) seriam bloqueados pela CSP
    assert.doesNotMatch(read(built), /<[a-z][^>]*\son[a-z]+\s*=/i);
  },
);

test('a CSP não libera script arbitrário nem origens de desenvolvimento', () => {
  const scripts = csp.get('script-src');
  for (const unsafe of ["'unsafe-inline'", "'unsafe-eval'", '*', 'https:', 'data:']) {
    assert.ok(!scripts.includes(unsafe), unsafe);
  }
  assert.deepEqual(csp.get('connect-src'), ["'self'", 'https://solscope-api-qd5j.onrender.com']);
  assert.deepEqual(csp.get('object-src'), ["'none'"]);
  assert.deepEqual(csp.get('frame-ancestors'), ["'none'"]);
  assert.doesNotMatch(headers.get('Content-Security-Policy'), /localhost|127\.0\.0\.1/);
});

test('os demais headers de segurança estão presentes', () => {
  assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(headers.get('X-Frame-Options'), 'DENY');
  for (const name of ['Strict-Transport-Security', 'Referrer-Policy', 'Permissions-Policy']) {
    assert.ok(headers.get(name), name);
  }
});
