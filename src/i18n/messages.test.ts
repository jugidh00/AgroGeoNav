import { describe, expect, it } from 'vitest';

import { en } from './en';
import { es } from './es';

function keysOf(value: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return child && typeof child === 'object' ? keysOf(child as Record<string, unknown>, path) : [path];
  });
}

describe('translation messages', () => {
  it('keeps Spanish and English keys in sync', () => {
    expect(keysOf(en)).toEqual(keysOf(es));
  });
});
