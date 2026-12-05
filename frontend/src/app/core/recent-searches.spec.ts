import { TestBed } from '@angular/core/testing';
import { ADDRESS_A, ADDRESS_B } from '../../testing/fixtures';
import { RecentSearches } from './recent-searches';

const KEY = 'solscope.recent';

describe('RecentSearches', () => {
  const create = () => TestBed.inject(RecentSearches);

  beforeEach(() => localStorage.clear());

  it('mantém a mais nova na frente, sem repetir, e salva', () => {
    const recent = create();

    recent.add(ADDRESS_A);
    recent.add(ADDRESS_B);
    recent.add(ADDRESS_A);

    expect(recent.items()).toEqual([ADDRESS_A, ADDRESS_B]);
    expect(JSON.parse(localStorage.getItem(KEY) ?? '')).toEqual([ADDRESS_A, ADDRESS_B]);
  });

  it('guarda no máximo cinco endereços', () => {
    const recent = create();
    const addresses = ['a', 'b', 'c', 'd', 'e', 'f'].map((char) => char.repeat(32));

    addresses.forEach((address) => recent.add(address));

    expect(recent.items()).toEqual(addresses.slice(1).reverse());
  });

  it('descarta itens salvos que não são endereços', () => {
    localStorage.setItem(KEY, JSON.stringify([ADDRESS_A, '../health', 42, null]));

    expect(create().items()).toEqual([ADDRESS_A]);
  });

  it.each(['{', '{"a":1}'])('começa vazio com o conteúdo salvo inválido %s', (value) => {
    localStorage.setItem(KEY, value);

    expect(create().items()).toEqual([]);
  });
});
