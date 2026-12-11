import { Component, computed, input } from '@angular/core';
import { Score, scoreLabel } from './scores';
import { TPipe, t } from '../shared/i18n';

/** An evaluation for the bar: a score from White's side and White's winning chance in percent. */
export interface BarEvaluation extends Score {
  whitePercent: number;
}

/**
 * A vertical bar beside the board: White's share of the winning chances. It follows the running Engine
 * ("engine"), or, with the Engine off, Game Analysis's stored evaluation of the position ("analysis").
 */
@Component({
  selector: 'app-eval-bar',
  imports: [TPipe],
  template: `
    <div class="eval-bar" [class.idle]="!evaluation()" [class.flipped]="orientation() === 'black'" [class.stored]="source() === 'analysis'"
         role="meter" [attr.aria-label]="'Evaluation' | t" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="percent()"
         [attr.aria-valuetext]="label()" [attr.title]="title()" data-testid="eval-bar" [attr.data-source]="evaluation() ? source() : null">
      <div class="eval-white" [style.height.%]="percent()"></div>
      @if (evaluation()) { <span class="eval-label mono" [class.white-side]="percent() >= 50" data-testid="eval-label">{{ label() }}</span> }
    </div>
  `,
})
export class EvalBar {
  readonly evaluation = input<BarEvaluation | null>(null);
  readonly source = input<'engine' | 'analysis'>('engine');
  readonly orientation = input<'white' | 'black'>('white');

  protected readonly percent = computed(() => this.evaluation()?.whitePercent ?? 50);
  /** "Mate 0" is a finished checkmate: just "#". */
  protected readonly label = computed(() => {
    const e = this.evaluation();
    if (!e) return '';
    return e.mate === 0 ? '#' : scoreLabel(e);
  });
  protected readonly title = computed(() => {
    if (!this.evaluation()) return t('Switch the Engine on, or run Game Analysis, to see the evaluation');
    return this.source() === 'analysis' ? `${t('Game Analysis')}: ${this.label()}` : `${t('Engine')}: ${this.label()}`;
  });
}
