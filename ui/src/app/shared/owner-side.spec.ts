import { describe, expect, it } from 'vitest';
import { OUTCOMES, outcomeLabel, outcomeOf, resultFor } from './owner-side';

describe('owner side', () => {
  it('turns every outcome into a board result and back, for either colour', () => {
    for (const { value } of OUTCOMES)
      for (const colour of ['white', 'black'] as const) expect(outcomeOf(resultFor(value, colour), colour)).toBe(value);
  });

  it('reads a board result from the Owner\'s side', () => {
    expect(outcomeOf('0-1', 'black')).toBe('won');
    expect(outcomeOf('0-1', 'white')).toBe('lost');
    expect(outcomeLabel({ result: '1/2-1/2', ownerColour: 'white' })).toBe('drawn');
  });
});
