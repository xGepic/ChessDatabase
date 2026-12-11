import { DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Api, TournamentRow } from '../api/api';
import { ScoreBar } from './score-bar';
import { dateSpan, pointsLabel } from './tournament-labels';
import { TPipe } from '../shared/i18n';

/** Every tournament (Event with Games), the latest first, with the Owner's score; each opens its Games. */
@Component({
  selector: 'app-tournaments-page',
  imports: [TPipe, RouterLink, ScoreBar, DecimalPipe],
  template: `
    <section class="card list-card">
      <header class="card-head">
        <h1>{{ 'Tournaments' | t }}</h1>
        @if (tournaments(); as list) { <span class="hint">{{ list.length }} {{ (list.length === 1 ? 'tournament' : 'tournaments') | t }}</span> }
      </header>
      @if (tournaments(); as list) {
        @if (list.length === 0) {
          <p class="empty" data-testid="no-tournaments">{{ 'No tournaments yet. Give a Game an Event (in New Game or its Details tab), or tick Games in the game list and use "Set tournament".' | t }}</p>
        } @else {
          <table class="game-table" data-testid="tournament-list">
            <thead><tr><th>{{ 'Tournament' | t }}</th><th>{{ 'Dates' | t }}</th><th class="num">{{ 'Games' | t }}</th><th class="num">{{ 'Points' | t }}</th><th>{{ 'My score' | t }}</th><th class="num">⌀ {{ 'Opponent' | t }}</th><th class="num" [title]="'Performance rating against rated Opponents (FIDE\\'s method)' | t">{{ 'Performance' | t }}</th></tr></thead>
            <tbody>
              @for (t of list; track t.id) {
                <tr tabindex="0" data-testid="tournament-row" (click)="open(t)" (keydown.enter)="open(t)">
                  <td><a [routerLink]="['/tournaments', t.id]" (click)="$event.stopPropagation()">{{ t.name }}</a></td>
                  <td class="mono">{{ dateSpan(t) }}</td>
                  <td class="num">{{ t.score.games }}</td>
                  <td class="num mono" data-testid="tournament-points">{{ pointsLabel(t.score) }}</td>
                  <td><div class="score-cell"><app-score-bar [score]="t.score" /><span class="score mono">{{ t.score.percent }}%</span></div></td>
                  <td class="num mono">{{ t.averageOpponentElo !== null ? (t.averageOpponentElo | number: '1.0-0') : '–' }}</td>
                  <td class="num mono" data-testid="tournament-performance">{{ t.performance ?? '–' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      } @else {
        <p class="empty">{{ 'Loading…' | t }}</p>
      }
    </section>
  `,
})
export class TournamentsPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly tournaments = toSignal(this.api.tournaments());
  protected readonly dateSpan = dateSpan;
  protected readonly pointsLabel = pointsLabel;

  protected open(t: TournamentRow) {
    this.router.navigate(['/tournaments', t.id]);
  }
}
