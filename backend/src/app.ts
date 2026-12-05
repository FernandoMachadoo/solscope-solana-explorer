import { PublicKey } from '@solana/web3.js';
import cors from 'cors';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { clientKey } from './client-key.js';
import helmet from 'helmet';
import { CLUSTERS, config } from './config.js';
import type { Cluster } from './config.js';
import { logError } from './log.js';
import { isRateLimited } from './retry.js';
import { RpcBusyError, RpcTimeoutError } from './rpc.js';
import { connectRpc, createSolanaService } from './solana.js';
import type { SolanaService } from './solana.js';

const ADDRESS_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIGNATURE_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const DEFAULT_PAGE_SIZE = 10;
// Cada item do histórico custa uma chamada à RPC
const MAX_PAGE_SIZE = 15;
const RETRY_AFTER_SECONDS = 10;

class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function parseCluster(value: unknown): Cluster {
  if (value === undefined) return 'devnet';
  if (CLUSTERS.includes(value as Cluster)) return value as Cluster;
  throw new HttpError(400, 'Cluster inválido. Use devnet ou mainnet-beta.');
}

export function parseAddress(value: string): string {
  // O formato é conferido antes: decodificar base58 de um texto longo custa muita CPU
  if (ADDRESS_PATTERN.test(value)) {
    try {
      return new PublicKey(value).toBase58();
    } catch {
      // cai no erro abaixo
    }
  }
  throw new HttpError(400, 'Endereço Solana inválido.');
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const SIGNATURE_BYTES = 64;

function base58ByteLength(value: string): number {
  const leadingZeros = value.length - value.replace(/^1+/, '').length;
  let number = 0n;
  for (const char of value) number = number * 58n + BigInt(BASE58_ALPHABET.indexOf(char));
  return leadingZeros + (number === 0n ? 0 : Math.ceil(number.toString(16).length / 2));
}

export function parseSignature(value: string): string {
  // O formato é conferido antes: ele limita o tamanho do que será decodificado
  if (!SIGNATURE_PATTERN.test(value) || base58ByteLength(value) !== SIGNATURE_BYTES) {
    throw new HttpError(400, 'Assinatura de transação inválida.');
  }
  return value;
}

export function parseLimit(value: unknown): number {
  const limit = Number(value ?? DEFAULT_PAGE_SIZE);
  if (!Number.isInteger(limit) || limit < 1) return DEFAULT_PAGE_SIZE;
  return Math.min(limit, MAX_PAGE_SIZE);
}

function limiter(limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    keyGenerator: (req) => clientKey(req.ip),
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Muitas requisições. Aguarde um minuto e tente novamente.' },
  });
}

/** Erros do próprio Express (ex.: URL mal codificada) já trazem um status 4xx */
function clientStatus(error: unknown): number | undefined {
  const { status, statusCode } = (error ?? {}) as { status?: unknown; statusCode?: unknown };
  const code = status ?? statusCode;
  return typeof code === 'number' && code >= 400 && code < 500 ? code : undefined;
}

function handleError(error: unknown, _req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message });
    return;
  }
  const status = clientStatus(error);
  if (status) {
    res.status(status).json({ message: 'Requisição inválida.' });
    return;
  }
  if (error instanceof RpcBusyError || isRateLimited(error)) {
    res.set('Retry-After', String(RETRY_AFTER_SECONDS)).status(503).json({
      message:
        'A RPC da Solana atingiu o limite de requisições. Tente novamente em alguns segundos.',
    });
    return;
  }
  logError('api', error);
  if (error instanceof RpcTimeoutError) {
    res.status(504).json({ message: 'A rede Solana demorou demais para responder.' });
    return;
  }
  res.status(502).json({ message: 'Não foi possível consultar a rede Solana.' });
}

export interface AppOptions {
  service?: SolanaService;
  corsOrigins?: string[];
  /** Requisições por minuto e por IP */
  apiLimit?: number;
  accountLimit?: number;
  historyLimit?: number;
}

export function createApp({
  service = createSolanaService(connectRpc(config)),
  corsOrigins = config.corsOrigins,
  apiLimit = 120,
  accountLimit = 40,
  historyLimit = 30,
}: AppOptions = {}) {
  const app = express();

  app.disable('x-powered-by');
  // Atrás do proxy do Render, sem isso todos os clientes teriam o mesmo IP
  app.set('trust proxy', 1);
  // O frontend roda em outra origem, então os recursos precisam ser legíveis de fora
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: corsOrigins }));
  app.use('/api', limiter(apiLimit));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/network', async (req, res) => {
    res.json(await service.getNetwork(parseCluster(req.query.cluster)));
  });

  // Cada conta nova custa três chamadas RPC: um só IP não deve consumir todo o teto global
  app.get('/api/accounts/:address', limiter(accountLimit), async (req, res) => {
    const cluster = parseCluster(req.query.cluster);
    res.json(await service.getAccount(cluster, parseAddress(String(req.params.address))));
  });

  // O histórico é a rota mais cara, por isso tem um limite próprio e menor
  app.get('/api/accounts/:address/transactions', limiter(historyLimit), async (req, res) => {
    const cluster = parseCluster(req.query.cluster);
    const address = parseAddress(String(req.params.address));
    const before =
      typeof req.query.before === 'string' ? parseSignature(req.query.before) : undefined;
    res.json(await service.getHistory(cluster, address, parseLimit(req.query.limit), before));
  });

  app.get('/api/transactions/:signature', async (req, res) => {
    const cluster = parseCluster(req.query.cluster);
    const transaction = await service.getTransaction(cluster, parseSignature(req.params.signature));
    if (!transaction) throw new HttpError(404, 'Transação não encontrada neste cluster.');
    res.json(transaction);
  });

  app.use((_req, res) => {
    res.status(404).json({ message: 'Rota não encontrada.' });
  });
  app.use(handleError);

  return app;
}
