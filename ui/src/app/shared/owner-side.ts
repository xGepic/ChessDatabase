import { GameResult, OwnerColour } from '../api/api';
import { t } from './i18n';

/**
 * A Game from the Owner's side. Stored Games keep the board result (1-0, 0-1, ½-½) and the Owner's
 * colour; how the Owner did follows from the two.
 */
export type Outcome = 'won' | 'lost' | 'draw';

export const OUTCOMES: { value: Outcome; label: string }[] = [
  { value: 'won', label: t('I won') },
  { value: 'lost', label: t('I lost') },
  { value: 'draw', label: t('Remis') },
];

export function resultFor(outcome: Outcome, ownerColour: OwnerColour): GameResult {
  if (outcome === 'draw') return '1/2-1/2';
  return (outcome === 'won') === (ownerColour === 'white') ? '1-0' : '0-1';
}

export function outcomeOf(result: GameResult | null, ownerColour: OwnerColour | null): Outcome | null {
  if (!result || !ownerColour) return null;
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (ownerColour === 'white') ? 'won' : 'lost';
}

/** "won", "drawn" or "lost" for a Game, in the chosen language; "" without a result. */
export function outcomeLabel(game: { result: GameResult; ownerColour: OwnerColour }): string {
  const outcome = outcomeOf(game.result, game.ownerColour);
  return outcome ? t(outcome === 'draw' ? 'drawn' : outcome) : '';
}
