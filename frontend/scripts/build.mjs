// Gera o build de produção, injetando a URL da API vinda da variável de ambiente API_URL.
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';

export const PLACEHOLDER = '<URL-API>';

const ENVIRONMENT_FILE = new URL('../src/environments/environment.production.ts', import.meta.url);
const OUTPUT_INDEX = new URL('../dist/frontend/browser/index.html', import.meta.url);
// Caracteres que não fecham a string TypeScript onde a URL é inserida
const SAFE_URL = /^[A-Za-z0-9._~:/[\]-]+$/;

/** Devolve a URL normalizada, ou null quando não há o que substituir. */
export function resolveApiUrl(env) {
  const raw = env.API_URL?.trim();
  if (!raw) {
    if (env.VERCEL) {
      throw new Error('Defina a variável de ambiente API_URL no projeto da Vercel.');
    }
    return null;
  }

  const url = URL.canParse(raw) ? new URL(raw) : null;
  const valid =
    url &&
    ['http:', 'https:'].includes(url.protocol) &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash;
  const normalized = valid ? url.href.replace(/\/+$/, '') : '';
  if (!SAFE_URL.test(normalized)) {
    throw new Error('API_URL inválida: use um endereço http(s) sem credenciais nem parâmetros.');
  }
  return normalized;
}

/** Redes sociais exigem endereço absoluto; sem domínio conhecido, fica o caminho relativo. */
export function absoluteOgImage(html, env) {
  const site =
    env.SITE_URL?.trim() ||
    (env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`);
  if (!site || !URL.canParse(site)) return html;
  const image = new URL('/og.png', site).href.replaceAll('"', '%22');
  return html.replace('content="/og.png"', () => `content="${image}"`);
}

export function injectApiUrl(source, apiUrl) {
  if (!source.includes(PLACEHOLDER)) {
    throw new Error(`Marcador ${PLACEHOLDER} não encontrado em environment.production.ts.`);
  }
  return source.replace(PLACEHOLDER, () => apiUrl);
}

/** Substitui o marcador só durante o build e devolve o arquivo original em seguida. */
export async function withApiUrl(file, apiUrl, task) {
  if (apiUrl === null) return task();

  const original = await readFile(file, 'utf8');
  await writeFile(file, injectApiUrl(original, apiUrl));
  try {
    return await task();
  } finally {
    await writeFile(file, original);
  }
}

function ngBuild(args) {
  const ng = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));
  return new Promise((resolve, reject) => {
    spawn(process.execPath, [ng, 'build', ...args], {
      stdio: 'inherit',
      cwd: fileURLToPath(new URL('..', import.meta.url)),
    })
      .on('error', reject)
      .on('close', (code) => resolve(code ?? 1));
  });
}

async function main() {
  const apiUrl = resolveApiUrl(process.env);
  if (apiUrl === null) {
    console.warn(`API_URL não definida: o build mantém o marcador ${PLACEHOLDER}.`);
  }
  // Ctrl+C encerra o ng; este processo continua vivo para restaurar o arquivo
  process.on('SIGINT', () => {});
  process.exitCode = await withApiUrl(ENVIRONMENT_FILE, apiUrl, () =>
    ngBuild(process.argv.slice(2)),
  );
  if (process.exitCode === 0) {
    const html = await readFile(OUTPUT_INDEX, 'utf8');
    await writeFile(OUTPUT_INDEX, absoluteOgImage(html, process.env));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
