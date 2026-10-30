import { describe, expect, it } from 'vitest';

import { createAccessRequestGate } from './accessRequestGate';

describe('access request gate', () => {
  it('aborts and discards an older request after invalidation', () => {
    const gate = createAccessRequestGate();
    const first = gate.begin();
    const second = gate.begin();

    expect(first.signal.aborted).toBe(true);
    expect(gate.isCurrent(first.id)).toBe(false);
    expect(gate.isCurrent(second.id)).toBe(true);
  });
});
