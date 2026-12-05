import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { absoluteOgImage, injectApiUrl, PLACEHOLDER, resolveApiUrl, withApiUrl } from './build.mjs';

test('sem API_URL fora da Vercel não há substituição', () => {
  assert.equal(resolveApiUrl({}), null);
});

test('na Vercel sem API_URL o build falha', () => {
  assert.throws(() => resolveApiUrl({ VERCEL: '1' }), /API_URL/);
  assert.throws(() => resolveApiUrl({ VERCEL: '1', API_URL: '  ' }), /API_URL/);
});

test('normaliza a barra final', () => {
  assert.equal(resolveApiUrl({ API_URL: 'https://api.example.com/' }), 'https://api.example.com');
});

test('recusa valores que não são uma URL http segura', () => {
  for (const value of [
    'api.example.com',
    'javascript:alert(1)',
    'https://someone@api.example.com',
    'https://api.example.com?x=1',
    "https://api.example.com/'+alert(1)+'",
  ]) {
    assert.throws(() => resolveApiUrl({ API_URL: value }), /inválida/, value);
  }
});

test('exige o marcador no arquivo', () => {
  assert.throws(() => injectApiUrl('nada aqui', 'https://api.example.com'), /Marcador/);
});

test('substitui durante a tarefa e restaura o arquivo, mesmo com erro', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'solscope-build-'));
  const file = join(directory, 'environment.ts');
  const original = `export const apiUrl = '${PLACEHOLDER}';\n`;
  await writeFile(file, original);
  try {
    await assert.rejects(
      withApiUrl(file, 'https://api.example.com', async () => {
        assert.match(await readFile(file, 'utf8'), /https:\/\/api\.example\.com/);
        throw new Error('falhou');
      }),
      /falhou/,
    );
    assert.equal(await readFile(file, 'utf8'), original);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('torna a imagem de compartilhamento absoluta quando o domínio é conhecido', () => {
  const html = '<meta property="og:image" content="/og.png" />';
  assert.equal(absoluteOgImage(html, {}), html);
  assert.match(
    absoluteOgImage(html, { VERCEL_PROJECT_PRODUCTION_URL: 'solscope.example.com' }),
    /content="https:\/\/solscope\.example\.com\/og\.png"/,
  );
});
