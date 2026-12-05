import { signatureOf } from '../../testing/fixtures';
import { isAddress, isSignature, routeForQuery } from './query';

describe('limites de endereço e assinatura', () => {
  it.each([
    [31, false],
    [32, true],
    [44, true],
    [45, false],
  ])('endereço com %i caracteres: %s', (length, valid) => {
    expect(isAddress('a'.repeat(length))).toBe(valid);
  });

  it.each([
    [63, false],
    [64, true],
    [88, true],
    [89, false],
  ])('assinatura com %i caracteres: %s', (length, valid) => {
    expect(isSignature('a'.repeat(length))).toBe(valid);
  });

  it.each(['0', 'O', 'I', 'l', '/', ' '])('recusa o caractere "%s", fora do base58', (char) => {
    expect(isAddress(char + 'a'.repeat(39))).toBe(false);
    expect(isSignature(char + signatureOf('a').slice(1))).toBe(false);
  });

  it('recusa a busca vazia', () => {
    expect(routeForQuery('   ')).toBeNull();
  });
});
