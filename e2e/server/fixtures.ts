/**
 * Dados falsos, porém realistas, no formato que a RPC da Solana devolve. Tudo é derivado de
 * hashes de rótulos, então endereços e assinaturas são sempre os mesmos entre execuções.
 * Só os horários são relativos ao início do processo.
 */
import { createHash } from 'node:crypto';

export const CLUSTERS = ['devnet', 'mainnet-beta'] as const;
export type Cluster = (typeof CLUSTERS)[number];

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const LAMPORTS = 1_000_000_000;

function base58(bytes: Buffer): string {
  let number = BigInt(`0x${bytes.toString('hex')}`);
  let text = '';
  while (number > 0n) {
    text = ALPHABET[Number(number % 58n)] + text;
    number /= 58n;
  }
  return text;
}

const hash = (algorithm: 'sha256' | 'sha512', label: string) => {
  const bytes = createHash(algorithm).update(`solscope-e2e:${label}`).digest();
  // Sem zero à esquerda o comprimento em base58 representa exatamente 32 ou 64 bytes
  bytes[0] |= 0x40;
  return bytes;
};

export const addressOf = (label: string) => base58(hash('sha256', label));
export const signatureOf = (label: string) => base58(hash('sha512', label));

export const PROGRAMS = {
  system: '11111111111111111111111111111111',
  token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  token2022: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  associated: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  compute: 'ComputeBudget111111111111111111111111111111',
  vote: 'Vote111111111111111111111111111111111111111',
  stake: 'Stake11111111111111111111111111111111111111',
  memo: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
  swap: addressOf('programa-de-swap'),
  loader: 'NativeLoader1111111111111111111111111111111',
};

export const WALLET = addressOf('carteira-principal');
/** Existe na rede, mas o histórico sempre falha: exercita a falha parcial da tela. */
export const BROKEN_HISTORY = addressOf('historico-quebrado');
/** Nunca usado em nenhuma rede. */
export const EMPTY_ACCOUNT = addressOf('conta-sem-atividade');
export const UNKNOWN_SIGNATURE = signatureOf('transacao-inexistente');

const USDC: Record<Cluster, string> = {
  devnet: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
  'mainnet-beta': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
};

type Kind =
  'receive' | 'send' | 'swap' | 'stake' | 'memo' | 'tokenAccount' | 'failedSwap' | 'failedSend';

/** Do mais recente para o mais antigo: [tipo, minutos atrás, valor em SOL] */
const TIMELINE: [Kind, number, number][] = [
  ['receive', 4, 12.5],
  ['send', 26, 3.2],
  ['swap', 58, 8.75],
  ['failedSwap', 95, 0],
  ['receive', 180, 4.0821],
  ['memo', 260, 0],
  ['stake', 420, 15],
  ['tokenAccount', 700, 0.00203928],
  ['send', 1_150, 0.85],
  ['receive', 1_600, 22.4],
  ['swap', 2_100, 5.5],
  ['failedSend', 2_900, 0],
  ['receive', 3_500, 1.25],
  ['send', 4_400, 9.1],
  ['memo', 5_200, 0],
  ['receive', 6_300, 18],
  ['stake', 7_600, 10],
  ['send', 8_800, 2.45],
  ['swap', 10_100, 3.3],
  ['receive', 11_500, 7.77],
  ['send', 13_000, 1.1],
  ['tokenAccount', 14_800, 0.00203928],
  ['receive', 16_500, 30],
  ['send', 18_200, 4.6],
];

const key = (value: string) => ({ toBase58: () => value });

export interface FakeSignature {
  signature: string;
  slot: number;
  blockTime: number;
  err: object | null;
}

export interface ClusterData {
  samples: { slot: number; numSlots: number; numTransactions: number; samplePeriodSecs: number }[];
  epoch: {
    epoch: number;
    slotIndex: number;
    slotsInEpoch: number;
    absoluteSlot: number;
    blockHeight: number;
  };
  accounts: Map<string, { lamports: number; owner: string; executable: boolean }>;
  tokens: Map<string, { program: string; mint: string; amount: number; decimals: number }[]>;
  histories: Map<string, FakeSignature[]>;
  transactions: Map<string, unknown>;
}

const NETWORKS = {
  devnet: { slot: 391_482_117, height: 379_204_551, epoch: 906, tps: 164, balance: 148.235914 },
  'mainnet-beta': {
    slot: 372_915_604,
    height: 351_048_233,
    epoch: 863,
    tps: 3_842,
    balance: 2_417.508321,
  },
} satisfies Record<Cluster, object>;

function buildTransaction(
  cluster: Cluster,
  subject: string,
  kind: Kind,
  index: number,
  minutesAgo: number,
  sol: number,
  startedAt: number,
) {
  const id = `${cluster}:${subject}:${index}`;
  const signature = signatureOf(id);
  const slot = NETWORKS[cluster].slot - Math.round((minutesAgo * 60) / 0.4);
  const blockTime = startedAt - minutesAgo * 60;
  const other = addressOf(`contraparte:${index % 5}`);
  const validator = addressOf(`validador:${cluster}`);
  const fee = kind === 'swap' || kind === 'failedSwap' ? 85_000 : 5_000;
  const amount = Math.round(sol * LAMPORTS);
  const failed = kind === 'failedSwap' || kind === 'failedSend';
  const incoming = kind === 'receive';

  const payer = incoming ? other : subject;
  const target = incoming
    ? subject
    : kind === 'stake'
      ? addressOf(`conta-de-stake:${index}`)
      : kind === 'tokenAccount'
        ? addressOf(`conta-de-token:${index}`)
        : kind === 'swap'
          ? addressOf('pool-de-liquidez')
          : other;
  const moved = failed || kind === 'memo' ? 0 : amount;

  const instruction = (program: string, type?: string) => ({
    programId: key(program),
    ...(type && { parsed: { type } }),
  });
  const plans: Record<Kind, ReturnType<typeof instruction>[]> = {
    receive: [instruction(PROGRAMS.system, 'transfer')],
    send: [instruction(PROGRAMS.compute), instruction(PROGRAMS.system, 'transfer')],
    swap: [
      instruction(PROGRAMS.compute),
      instruction(PROGRAMS.associated, 'createIdempotent'),
      instruction(PROGRAMS.system, 'transfer'),
      instruction(PROGRAMS.token, 'syncNative'),
      instruction(PROGRAMS.swap),
      instruction(PROGRAMS.token, 'closeAccount'),
    ],
    stake: [
      instruction(PROGRAMS.system, 'createAccountWithSeed'),
      instruction(PROGRAMS.stake, 'initialize'),
      instruction(PROGRAMS.stake, 'delegate'),
    ],
    memo: [instruction(PROGRAMS.memo)],
    tokenAccount: [instruction(PROGRAMS.associated, 'create')],
    failedSwap: [instruction(PROGRAMS.compute), instruction(PROGRAMS.swap)],
    failedSend: [instruction(PROGRAMS.system, 'transfer')],
  };
  const instructions = plans[kind];

  const logs = instructions.flatMap((ix) => {
    const program = ix.programId.toBase58();
    const breaks = failed && ix === instructions.at(-1);
    return [
      `Program ${program} invoke [1]`,
      ...('parsed' in ix ? [`Program log: Instruction: ${ix.parsed?.type}`] : []),
      ...(program === PROGRAMS.memo ? ['Program log: Memo (len 18): "pagamento mensal"'] : []),
      ...(program === PROGRAMS.swap && !breaks ? ['Program log: swap executado na pool'] : []),
      `Program ${program} consumed ${1_200 + program.length * 97} of 200000 compute units`,
      ...(breaks
        ? [
            'Program log: Error: slippage tolerance exceeded',
            `Program ${program} failed: custom program error: 0x1771`,
          ]
        : [`Program ${program} success`]),
    ];
  });

  const payerBefore = 640 * LAMPORTS + index * 1_000_000;
  const targetBefore = 25 * LAMPORTS;
  const err = failed ? { InstructionError: [instructions.length - 1, { Custom: 6001 }] } : null;

  return {
    info: { signature, slot, blockTime, err },
    transaction: {
      slot,
      blockTime,
      transaction: {
        signatures: [signature],
        message: {
          accountKeys: [
            { pubkey: key(payer), signer: true, writable: true },
            { pubkey: key(target), signer: false, writable: true },
            { pubkey: key(validator), signer: false, writable: false },
          ],
          instructions,
        },
      },
      meta: {
        err,
        fee,
        preBalances: [payerBefore, targetBefore, LAMPORTS],
        postBalances: [payerBefore - moved - fee, targetBefore + moved, LAMPORTS],
        logMessages: logs,
      },
    },
  };
}

function buildCluster(cluster: Cluster, startedAt: number): ClusterData {
  const network = NETWORKS[cluster];

  const samples = Array.from({ length: 40 }, (_, age) => {
    const wave = Math.sin(age / 3.1) * 0.09 + Math.sin(age / 1.4) * 0.045;
    const tps = age === 0 ? network.tps : Math.round(network.tps * (1 + wave));
    return {
      slot: network.slot - age * 150,
      numSlots: 150,
      numTransactions: tps * 60,
      samplePeriodSecs: 60,
    };
  });

  const data: ClusterData = {
    samples,
    epoch: {
      epoch: network.epoch,
      slotIndex: 273_904,
      slotsInEpoch: 432_000,
      absoluteSlot: network.slot,
      blockHeight: network.height,
    },
    accounts: new Map(),
    tokens: new Map(),
    histories: new Map(),
    transactions: new Map(),
  };

  const register = (address: string, sol: number, owner: string, executable = false) =>
    data.accounts.set(address, { lamports: Math.round(sol * LAMPORTS), owner, executable });

  register(WALLET, network.balance, PROGRAMS.system);
  register(BROKEN_HISTORY, 3.5, PROGRAMS.system);
  register(PROGRAMS.token, 5.298, PROGRAMS.loader, true);
  register(PROGRAMS.vote, 0.000000001, PROGRAMS.loader, true);
  register(USDC[cluster], 389.2145, PROGRAMS.token);
  for (let index = 0; index < 5; index++) {
    register(addressOf(`contraparte:${index}`), 25 + index * 3.7, PROGRAMS.system);
  }

  const token = (label: string, amount: number, decimals: number, program = PROGRAMS.token) => ({
    program,
    mint: label,
    amount,
    decimals,
  });
  data.tokens.set(WALLET, [
    token(addressOf('mint:memecoin'), 1_250_000, 5),
    token(addressOf('mint:governanca'), 18_420.75, 6, PROGRAMS.token2022),
    token(USDC[cluster], 2_586.42, 6),
    token(addressOf('mint:liquid-staking'), 42.118203, 9),
    token(addressOf('mint:pontos'), 7.5, 2, PROGRAMS.token2022),
    token(addressOf('mint:nft'), 1, 0),
  ]);

  for (const subject of [WALLET, PROGRAMS.token, PROGRAMS.vote, USDC[cluster]]) {
    const history = TIMELINE.map(([kind, minutesAgo, sol], index) => {
      const built = buildTransaction(cluster, subject, kind, index, minutesAgo, sol, startedAt);
      data.transactions.set(built.info.signature, built.transaction);
      return built.info;
    });
    data.histories.set(subject, history);
  }

  return data;
}

export function buildData(now = Date.now()): Record<Cluster, ClusterData> {
  const startedAt = Math.floor(now / 1000);
  return {
    devnet: buildCluster('devnet', startedAt),
    'mainnet-beta': buildCluster('mainnet-beta', startedAt),
  };
}

/** Assinatura da n-ésima transação (0 = mais recente) do histórico de uma conta. */
export const historySignature = (cluster: Cluster, address: string, index: number) =>
  signatureOf(`${cluster}:${address}:${index}`);
