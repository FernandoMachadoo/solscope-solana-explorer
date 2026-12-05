import { Cluster } from './models';

export interface ExampleAccount {
  label: string;
  address: string;
}

// Programas nativos têm o mesmo endereço nas duas redes
const SHARED: ExampleAccount[] = [
  { label: 'Programa de votação', address: 'Vote111111111111111111111111111111111111111' },
  { label: 'Programa de tokens', address: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
];

export const EXAMPLE_ACCOUNTS: Record<Cluster, ExampleAccount[]> = {
  devnet: [
    ...SHARED,
    { label: 'USDC (devnet)', address: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU' },
  ],
  'mainnet-beta': [
    ...SHARED,
    { label: 'USDC', address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
  ],
};

/** Contas com atividade constante, de onde sai a transação de exemplo, em ordem de preferência. */
export const ACTIVE_ACCOUNTS = [SHARED[1].address, SHARED[0].address];
