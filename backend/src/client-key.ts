import { isIPv6 } from 'node:net';

/**
 * Chave do rate limit: IPv4 por endereço, IPv6 pelo prefixo /64, porque um único
 * cliente costuma controlar o bloco inteiro e poderia rotacionar endereços.
 */
export function clientKey(ip: string | undefined): string {
  if (!ip) return 'desconhecido';
  if (!isIPv6(ip) || ip.includes('.')) return ip;
  const [head, tail] = ip.split('::');
  const first = head ? head.split(':') : [];
  const last = tail ? tail.split(':') : [];
  const zeros = Array<string>(Math.max(8 - first.length - last.length, 0)).fill('0');
  const groups = [...first, ...zeros, ...last].slice(0, 4);
  return `${groups.map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`;
}
