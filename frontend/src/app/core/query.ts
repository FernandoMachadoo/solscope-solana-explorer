const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;

export function isAddress(value: string): boolean {
  return ADDRESS.test(value);
}

export function isSignature(value: string): boolean {
  return SIGNATURE.test(value);
}

/** Endereços têm de 32 a 44 caracteres em base58; assinaturas, de 64 a 88. */
export function routeForQuery(value: string): string[] | null {
  const query = value.trim();
  if (isAddress(query)) return ['/conta', query];
  return isSignature(query) ? ['/tx', query] : null;
}
