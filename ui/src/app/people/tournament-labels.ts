import { dateLabel } from '../shared/dates';
import { Score } from '../api/api';

/** "14.05.2026 – 18.05.2026", one date when they match, "" when no Game is dated. */
export function dateSpan(t: { from: string | null; to: string | null }): string {
  if (!t.from || !t.to) return '';
  return t.from === t.to ? dateLabel(t.from) : `${dateLabel(t.from)} – ${dateLabel(t.to)}`;
}

/** Points as a tournament crosstable shows them: "4½/7". */
export function pointsLabel(score: Score): string {
  const doubled = score.wins * 2 + score.draws;
  const whole = Math.floor(doubled / 2);
  const half = doubled % 2 === 1 ? '½' : '';
  return `${whole === 0 && half ? '' : whole}${half}/${score.games}`;
}
