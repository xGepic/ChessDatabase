import { DecimalPipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { Api, GameSummary, OwnerColour, Tournament, outcomeOf, problemMessage, resultLabel } from '../api/api';
import { ScoreBar } from './score-bar';
import { dateSpan, pointsLabel } from './tournament-labels';
import { dateLabel } from '../shared/dates';
import { PlayerTitle } from '../shared/player-title';
import { TPipe } from '../shared/i18n';

/** One tournament: the Owner's score in it and its Games in round order. */
@Component({
  selector: 'app-tournament-page',
  imports: [TPipe, PlayerTitle, RouterLink, ScoreBar, DecimalPipe],
  template: `
    @if (state(); as s) {
      @if (s.tournament; as t) {
        <section class="card list-card">
          <header class="card-head">
            <h1 data-testid="tournament-name">{{ t.name }}</h1>
            <span class="hint mono">{{ dateSpan(t) }}</span>
            <span class="spacer"></span>
            <a routerLink="/tournaments">{{ 'All tournaments' | t }}</a>
          </header>
          <div class="head-to-head">
            <span class="big-score mono" data-testid="tournament-score">{{ pointsLabel(t.score) }}</span>
            <app-score-bar [score]="t.score" />
            <span class="hint">{{ '{0} won · {1} drawn · {2} lost' | t: t.score.wins : t.score.draws : t.score.losses }}
              @if (t.averageOpponentElo !== null) { · ⌀ {{ 'Opponent' | t }} {{ t.averageOpponentElo | number: '1.0-0' }} }
              @if (t.performance !== null) { · <span [title]="'Against rated Opponents (FIDE\\'s method)' | t">{{ 'Performance' | t }} <span class="mono" data-testid="tournament-performance">{{ t.performance }}</span></span> }</span>
          </div>
          <table class="game-table" data-testid="tournament-games">
            <thead><tr><th>{{ 'Round' | t }}</th><th>{{ 'Date' | t }}</th><th>{{ 'Opponent' | t }}</th><th class="num">{{ 'Elo' | t }}</th><th>{{ 'I played' | t }}</th><th>{{ 'Result' | t }}</th><th>ECO</th></tr></thead>
            <tbody>
              @for (g of t.games; track g.id) {
                <tr tabindex="0" data-testid="tournament-game" (click)="openGame(g.id)" (keydown.enter)="openGame(g.id)">
                  <td class="mono">{{ g.round ?? '' }}</td>
                  <td class="mono">{{ dateLabel(g.date) }}</td>
                  <td><app-player-title [title]="g.opponentTitle" /><a routerLink="/players" [queryParams]="{ player: g.opponent.id }" (click)="$event.stopPropagation()" [title]="'Show all Games against them' | t">{{ g.opponent.name }}</a></td>
                  <td class="num" [class.unrated]="!opponentElo(g)">{{ opponentElo(g) ?? ('unrated' | t) }}</td>
                  <td><span class="colour-dot" [class.black]="g.ownerColour === 'black'"></span>{{ (g.ownerColour === 'white' ? 'White' : 'Black') | t }}</td>
                  <td class="mono"><span class="outcome" [attr.data-outcome]="outcome(g.result, g.ownerColour)">{{ resultLabel(g.result) }}</span></td>
                  <td class="mono" [title]="g.openingName ?? ''">{{ g.eco ?? '' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      } @else {
        <p class="empty" role="alert">{{ s.error }}</p>
      }
    } @else {
      <p class="empty">{{ 'Loading…' | t }}</p>
    }
  `,
})
export class TournamentPage {
  protected readonly dateLabel = dateLabel;
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  /** Route parameter: the Event's id. */
  readonly id = input.required<string>();

  protected readonly state = toSignal(
    toObservable(this.id).pipe(
      switchMap((id) =>
        this.api.tournament(Number(id)).pipe(
          switchMap((tournament: Tournament) => of({ tournament, error: '' })),
          catchError((e) => of({ tournament: null, error: problemMessage(e) })),
        ),
      ),
    ),
  );
  protected readonly dateSpan = dateSpan;
  protected readonly pointsLabel = pointsLabel;
  protected readonly resultLabel = resultLabel;
  protected readonly outcome = outcomeOf;

  protected opponentElo(g: GameSummary): number | null {
    return g.ownerColour === ('white' as OwnerColour) ? g.blackElo : g.whiteElo;
  }

  protected openGame(id: number) {
    this.router.navigate(['/games', id]);
  }
}
