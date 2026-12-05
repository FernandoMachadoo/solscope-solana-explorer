import { Injectable, signal } from '@angular/core';
import { isAddress } from './query';
import { readStorage, writeStorage } from './storage';

const STORAGE_KEY = 'solscope.recent';
const MAX_ITEMS = 5;

function load(): string[] {
  try {
    const parsed = JSON.parse(readStorage(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((item) => typeof item === 'string' && isAddress(item))
      : [];
  } catch {
    return [];
  }
}

@Injectable({ providedIn: 'root' })
export class RecentSearches {
  private readonly list = signal<string[]>(load());

  readonly items = this.list.asReadonly();

  add(address: string): void {
    const next = [address, ...this.list().filter((item) => item !== address)].slice(0, MAX_ITEMS);
    this.list.set(next);
    writeStorage(STORAGE_KEY, JSON.stringify(next));
  }
}
