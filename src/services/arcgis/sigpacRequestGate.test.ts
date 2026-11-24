import { describe, expect, it } from 'vitest';

import { createSigpacRequestGate } from './sigpacRequestGate';

describe('createSigpacRequestGate', () => {
  it('invalidates an older request when a newer selection begins', () => {
    const gate = createSigpacRequestGate();
    const first = gate.begin();
    const second = gate.begin();

    expect(first.signal.aborted).toBe(true);
    expect(gate.isCurrent(first.id)).toBe(false);
    expect(gate.isCurrent(second.id)).toBe(true);
  });
});
