import { describe, expect, it } from 'vitest';

import { createAccessRequestGate } from './accessRequestGate';

describe('createAccessRequestGate', () => {
  it('aborts an in-flight request when an obstacle change invalidates access', () => {
    const gate = createAccessRequestGate();
    const first = gate.begin();

    gate.invalidate();

    expect(first.signal.aborted).toBe(true);
    expect(gate.isCurrent(first.id)).toBe(false);
  });

  it('keeps only the most recent request current', () => {
    const gate = createAccessRequestGate();
    const first = gate.begin();
    const second = gate.begin();

    expect(first.signal.aborted).toBe(true);
    expect(gate.isCurrent(first.id)).toBe(false);
    expect(gate.isCurrent(second.id)).toBe(true);
  });
});
