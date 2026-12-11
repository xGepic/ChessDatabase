import { Component, input } from '@angular/core';
import { Score } from '../api/api';
import { TPipe } from '../shared/i18n';

/** Won, drawn and lost as one bar, from the Owner's side. */
@Component({
  selector: 'app-score-bar',
  imports: [TPipe],
  template: `
    <div class="score-bar" role="img" [attr.aria-label]="'{0} won, {1} drawn, {2} lost' | t: score().wins : score().draws : score().losses"
         [title]="'{0} won, {1} drawn, {2} lost' | t: score().wins : score().draws : score().losses">
      <span class="won" [style.flex-grow]="score().wins"></span>
      <span class="drawn" [style.flex-grow]="score().draws"></span>
      <span class="lost" [style.flex-grow]="score().losses"></span>
    </div>
  `,
})
export class ScoreBar {
  readonly score = input.required<Score>();
}
