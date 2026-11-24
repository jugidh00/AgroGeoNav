import { describe, expect, it, vi } from 'vitest';

import { removeCompletedSelectionGraphic } from './removeCompletedSelectionGraphic';
import { createSigpacRequestGate } from './sigpacRequestGate';

describe('removeCompletedSelectionGraphic', () => {
  it('removes the completed current selection graphic by identity', () => {
    const remove = vi.fn();
    const completedGraphic = { id: 'completed' };
    const newerGraphic = { id: 'newer' };

    expect(removeCompletedSelectionGraphic({ remove }, completedGraphic, true)).toBe(true);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(completedGraphic);
    expect(remove).not.toHaveBeenCalledWith(newerGraphic);
  });

  it('does not remove a newer selection for an obsolete response', () => {
    const remove = vi.fn();
    const gate = createSigpacRequestGate();
    const obsoleteRequest = gate.begin();
    const currentRequest = gate.begin();
    const obsoleteGraphic = { id: 'obsolete' };
    const currentGraphic = { id: 'current' };

    expect(removeCompletedSelectionGraphic({ remove }, obsoleteGraphic, gate.isCurrent(obsoleteRequest.id))).toBe(false);
    expect(removeCompletedSelectionGraphic({ remove }, currentGraphic, gate.isCurrent(currentRequest.id))).toBe(true);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(currentGraphic);
  });
});
