import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Api, GameSummary, Score, OwnerOpeningScore, OwnerStatistics, OwnerColour, outcomeOf, problemMessage, resultLabel } from '../api/api';
import { Icon } from '../shared/icon';
import { dateLabel } from '../shared/dates';
import { ScoreBar } from './score-bar';
import { PlayerTitle } from '../shared/player-title';
import { pointsLabel } from './tournament-labels';
import { TPipe, t } from '../shared/i18n';

/**
 * My statistics, the Owner's own figures: score overall, by colour and by opening, average opponent rating,
 * and the highlights (best win and draw, worst loss, shortest and longest Game), over all the Owner's Games. Clicking an opening lists its Games.
 */
@Component({
  selector: 'app-owner-statistics-page',
  imports: [TPipe, PlayerTitle, ScoreBar, NgTemplateOutlet, Icon],
  template: `
    <div class="stats">
      <h1 class="sr-only">{{ 'My statistics' | t }}</h1>
      @if (stats(); as s) {
        <section class="card">
          <header class="card-head"><h2>{{ 'Score' | t }}</h2><span class="spacer"></span><span class="hint">{{ s.score.games }} {{ 'Games' | t }}</span></header>
          <div class="score-rows">
            @for (row of [{ key: 'Overall', label: 'Win rate overall', score: s.score }, { key: 'With White', label: 'Win rate with White', score: s.white }, { key: 'With Black', label: 'Win rate with Black', score: s.black }]; track row.key) {
              <span>{{ row.label | t }}</span>
              <span class="mono score-percent" [attr.data-testid]="'stats-' + row.key" [title]="'Games won' | t">{{ winRate(row.score) }}</span>
              <span class="mono score-wld" [title]="'Won / drawn / lost' | t">{{ row.score.wins }}/{{ row.score.draws }}/{{ row.score.losses }}</span>
            }
          </div>
          <div class="score-rows accuracy-rows" data-testid="stats-accuracy">
            @for (row of [{ key: 'overall', label: 'Average Accuracy overall', value: s.accuracy.overall, games: s.accuracy.games },
                          { key: 'white', label: 'Average Accuracy with White', value: s.accuracy.white, games: s.accuracy.whiteGames },
                          { key: 'black', label: 'Average Accuracy with Black', value: s.accuracy.black, games: s.accuracy.blackGames }]; track row.key) {
              <span>{{ row.label | t }}</span>
              <span class="mono score-percent" [attr.data-testid]="'accuracy-' + row.key">{{ row.value === null ? '–' : row.value + '%' }}</span>
              <span class="hint score-wld">{{ '{0} analysed' | t: row.games }}</span>
            }
          </div>
          <div class="stat-tiles">
            <div class="stat-tile">
              <span class="hint">{{ 'Average opponent rating' | t }}</span>
              <strong class="mono" data-testid="stats-opponent-elo">{{ s.averageOpponentElo ?? '–' }}</strong>
              <span class="hint">{{ (s.ratedOpponentGames === 1 ? 'over {0} rated Opponent; unrated ones left out' : 'over {0} rated Opponents; unrated ones left out') | t: s.ratedOpponentGames }}</span>
            </div>
            <div class="stat-tile">
              <span class="hint">{{ 'Performance rating' | t }}</span>
              <strong class="mono" data-testid="stats-performance">{{ s.performance ?? '–' }}</strong>
              <span class="hint">{{ "FIDE's method, over the same Games" | t }}</span>
            </div>
          </div>
        </section>

        <section class="card" data-testid="stats-highlights">
          <header class="card-head"><h2>{{ 'Highlights' | t }}</h2></header>
          <dl class="highlights">
            <div>
              <dt>{{ 'Best win' | t }}</dt>
              <dd>
                @if (s.highlights.bestWin; as g) {
                  <strong class="highlight-figure mono" data-testid="best-win-elo" [title]="'The Opponent\\'s Elo' | t">{{ g.opponentElo }}</strong>
                  <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: g, testid: 'best-win', hideElo: true }" />
                } @else { <span class="hint">{{ 'No win against a rated Opponent.' | t }}</span> }
              </dd>
            </div>
            <div>
              <dt>{{ 'Best draw' | t }}</dt>
              <dd>
                @if (s.highlights.bestDraw; as g) {
                  <strong class="highlight-figure mono" data-testid="best-draw-elo" [title]="'The Opponent\\'s Elo' | t">{{ g.opponentElo }}</strong>
                  <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: g, testid: 'best-draw', hideElo: true }" />
                } @else { <span class="hint">{{ 'No draw against a rated Opponent.' | t }}</span> }
              </dd>
            </div>
            <div>
              <dt>{{ 'Worst loss' | t }}</dt>
              <dd>
                @if (s.highlights.worstLoss; as g) {
                  <strong class="highlight-figure mono" data-testid="worst-loss-elo" [title]="'The Opponent\\'s Elo' | t">{{ g.opponentElo }}</strong>
                  <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: g, testid: 'worst-loss', hideElo: true }" />
                } @else { <span class="hint">{{ 'No loss against a rated Opponent.' | t }}</span> }
              </dd>
            </div>
            <div>
              <dt>{{ 'Best tournament' | t }}</dt>
              <dd>
                @if (s.highlights.bestTournament; as t) {
                  <strong class="highlight-figure mono" data-testid="best-tournament-performance" [title]="'Performance rating' | t">{{ t.performance }}</strong>
                  <button type="button" class="highlight-game" data-testid="best-tournament" (click)="openTournament(t.id)" [title]="'Open the tournament' | t">
                    <span class="highlight-name">{{ t.name }}</span>
                    <span class="mono highlight-elo">{{ pointsLabel(t.score) }}</span>
                    @if (t.to) { <span class="hint mono">{{ dateLabel(t.to) }}</span> }
                  </button>
                } @else { <span class="hint">{{ 'No tournament with 3 Games against rated Opponents.' | t }}</span> }
              </dd>
            </div>
            <div>
              <dt>{{ 'Shortest Game' | t }}</dt>
              <dd><ng-container *ngTemplateOutlet="length; context: { $implicit: s.highlights.shortestGame, testid: 'shortest-game' }" /></dd>
            </div>
            <div>
              <dt>{{ 'Longest Game' | t }}</dt>
              <dd><ng-container *ngTemplateOutlet="length; context: { $implicit: s.highlights.longestGame, testid: 'longest-game' }" /></dd>
            </div>
          </dl>
        </section>

        <section class="card stats-wide">
          <header class="card-head">
            <h2>{{ 'My openings' | t }}</h2>
            <div class="segmented" role="radiogroup" [attr.aria-label]="'My colour' | t">
              @for (c of colours; track c.value) {
                <button type="button" role="radio" [attr.data-testid]="'openings-' + c.value" [attr.aria-checked]="openingColour() === c.value"
                        [class.on]="openingColour() === c.value" (click)="openingColour.set(c.value)">
                  <span class="colour-dot" [class.black]="c.value === 'black'"></span>{{ c.label }}
                  <span class="segment-count">{{ openingCount(s, c.value) }}</span></button>
              }
            </div>
          </header>
          <p class="hint card-note">{{ (openingColour() === 'white' ? 'Your score in each opening, from the Games where you had White.' : 'Your score in each opening, from the Games where you had Black.') | t }}</p>
          <table class="game-table" data-testid="stats-openings">
            <thead><tr><th>ECO</th><th>{{ 'Opening' | t }}</th><th class="num">{{ 'Games' | t }}</th><th>{{ 'My score' | t }}</th></tr></thead>
            <tbody>
              @for (o of shownOpenings(); track (o.eco ?? '') + o.ownerColour) {
                <tr tabindex="0" data-testid="stats-opening" [title]="'Show these Games' | t" (click)="openOpening(o)" (keydown.enter)="openOpening(o)">
                  <td class="mono">{{ o.eco ?? '–' }}</td>
                  <td>{{ o.name ?? ('No moves' | t) }}</td>
                  <td class="num">{{ o.score.games }}</td>
                  <td><div class="score-cell"><app-score-bar [score]="o.score" /><span class="score mono">{{ o.score.percent }}%</span></div></td>
                </tr>
              } @empty {
                <tr><td colspan="4" class="hint">{{ (openingColour() === 'white' ? 'No Games with White match these filters.' : 'No Games with Black match these filters.') | t }}</td></tr>
              }
            </tbody>
          </table>
        </section>
      } @else if (error()) {
        <p class="field-error stats-wide" role="alert">{{ error() }}</p>
      } @else {
        <p class="empty stats-wide">{{ 'Loading…' | t }}</p>
      }
    </div>

    <!-- The Games of one opening and colour, newest first; clicking one opens it. -->
    <dialog #openingDialog class="opening-dialog" aria-labelledby="opening-dialog-title" (close)="opening.set(null)"
            (click)="$event.target === openingDialog && openingDialog.close()">
      @if (opening(); as o) {
        <header class="card-head">
          <h2 id="opening-dialog-title">
            @if (o.eco) { <span class="mono">{{ o.eco }}</span> } {{ o.name ?? ('No moves' | t) }}
          </h2>
          <span class="hint">{{ (o.ownerColour === 'white' ? 'as White' : 'as Black') | t }} · {{ o.games.length }} {{ (o.games.length === 1 ? 'Game' : 'Games') | t }}</span>
          <span class="spacer"></span>
          <button type="button" class="icon-button" (click)="openingDialog.close()" [title]="'Close (Esc)' | t" [attr.aria-label]="'Close' | t"><app-icon name="close" /></button>
        </header>
        <div class="opening-dialog-body">
          <table class="game-table" data-testid="opening-games">
            <thead><tr><th>{{ 'Date' | t }}</th><th>{{ 'Opponent' | t }}</th><th class="num">{{ 'Elo' | t }}</th><th>{{ 'Result' | t }}</th><th>{{ 'Event' | t }}</th></tr></thead>
            <tbody>
              @for (g of o.games; track g.id) {
                <tr tabindex="0" data-testid="opening-game" (click)="openGame(g.id)" (keydown.enter)="openGame(g.id)">
                  <td class="mono">{{ dateLabel(g.date) }}</td>
                  <td><app-player-title [title]="g.opponentTitle" />{{ g.opponent.name }}</td>
                  <td class="num mono">{{ g.opponentElo ?? '' }}</td>
                  <td><span class="mono">{{ resultLabel(g.result) }}</span>{{ ' ' }}<span class="hint">{{ outcomeText(g) }}</span></td>
                  <td>{{ g.event?.name ?? '' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </dialog>

    <!-- A highlighted Game: the Opponent (with title, and Elo unless the figure beside it is the Elo) and the date; opens the Game. -->
    <ng-template #gameLink let-g let-testid="testid" let-hideElo="hideElo">
      <button type="button" class="highlight-game" [attr.data-testid]="testid" (click)="openGame(g.id)" [title]="'Open the Game' | t">
        <app-player-title [title]="g.opponentTitle" />
        <span class="highlight-name">{{ g.opponent.name }}</span>
        @if (!hideElo && g.opponentElo; as elo) { <span class="mono highlight-elo">{{ elo }}</span> }
        @if (g.date) { <span class="hint mono">{{ dateLabel(g.date) }}</span> }
      </button>
    </ng-template>

    <!-- A Game's length in moves, then the Game. -->
    <ng-template #length let-l let-testid="testid">
      @if (l) {
        <strong class="highlight-figure mono" [attr.data-testid]="testid" [title]="(l.moves === 1 ? '1 move' : '{0} moves') | t: l.moves">{{ l.moves }}</strong>
        <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: l.game, testid: testid + '-game' }" />
      } @else { <span class="hint">{{ 'No Games with moves.' | t }}</span> }
    </ng-template>
  `,
})
export class OwnerStatisticsPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  protected readonly stats = signal<OwnerStatistics | null>(null);
  protected readonly error = signal('');

  constructor() {
    this.api.ownerStatistics().subscribe({
      next: (stats) => this.stats.set(stats),
      error: (e) => this.error.set(problemMessage(e)),
    });
  }

  protected readonly dateLabel = dateLabel;
  protected readonly resultLabel = resultLabel;
  protected readonly pointsLabel = pointsLabel;

  /** The share of Games won, in percent (draws are not wins); a dash without Games. */
  protected winRate(score: Score): string {
    return score.games ? `${Math.round((score.wins / score.games) * 100)}%` : '–';
  }

  protected readonly colours: { value: OwnerColour; label: string }[] = [
    { value: 'white', label: t('As White') },
    { value: 'black', label: t('As Black') },
  ];
  /** Which of the Owner's colours "My openings" lists. */
  protected readonly openingColour = signal<OwnerColour>('white');
  protected readonly shownOpenings = computed(() => (this.stats()?.openings ?? []).filter((o) => o.ownerColour === this.openingColour()));

  /** How many Games the Owner played with that colour (over the openings shown for it). */
  protected openingCount(s: OwnerStatistics, colour: OwnerColour): number {
    return s.openings.filter((o) => o.ownerColour === colour).reduce((sum, o) => sum + o.score.games, 0);
  }

  /** The opening whose Games the dialog lists, or null while it is closed. */
  protected readonly opening = signal<OwnerOpeningScore | null>(null);
  private readonly openingDialog = viewChild.required<ElementRef<HTMLDialogElement>>('openingDialog');

  protected openOpening(o: OwnerOpeningScore) {
    this.opening.set(o);
    this.openingDialog().nativeElement.showModal();
  }

  /** "won", "drawn" or "lost", from the Owner's side. */
  protected outcomeText(g: GameSummary): string {
    const outcome = outcomeOf(g.result, g.ownerColour);
    return outcome ? t(outcome === 'draw' ? 'drawn' : outcome) : '';
  }

  protected openGame(id: number) {
    this.router.navigate(['/games', id]);
  }

  protected openTournament(id: number) {
    this.router.navigate(['/tournaments', id]);
  }
}
