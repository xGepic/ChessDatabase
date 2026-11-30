import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { Api, GameSummary, OwnerOpeningScore, PhaseFigures, OwnerStatistics, Streak, outcomeOf, problemMessage, resultLabel } from '../api/api';
import { Icon } from '../shared/icon';
import { dateFromLabel, dateLabel } from '../shared/dates';
import { TimeChart, ratingPoints } from '../shared/time-chart';
import { ScoreBar } from './score-bar';

const FILTERS = ['from', 'to'] as const;

/**
 * My statistics, the Owner's own figures: score overall, by colour and by opening, rating history, average
 * opponent rating and the highlights (best win and draw, worst loss, biggest upset,
 * best Accuracy, longest streaks) and where in a Game the Owner loses points. One date range applies to every figure. Clicking an opening lists its Games.
 */
@Component({
  selector: 'app-owner-statistics-page',
  imports: [TimeChart, ScoreBar, NgTemplateOutlet, Icon],
  template: `
    <div class="stats">
      <section class="card stats-wide">
        <header class="card-head"><h1>My statistics</h1></header>
        <form class="filters" aria-label="Limit every figure" (submit)="$event.preventDefault()">
          <label>From <input class="date" data-testid="stats-from" placeholder="DD.MM.YYYY" [value]="dateLabel(value('from'))"
                              (change)="setFilter('from', dateFromLabel($any($event.target).value.trim()))" /></label>
          <label>To <input class="date" data-testid="stats-to" placeholder="DD.MM.YYYY" [value]="dateLabel(value('to'))"
                            (change)="setFilter('to', dateFromLabel($any($event.target).value.trim()))" /></label>
          @if (filtered()) { <button type="button" class="link-button" (click)="clear()">Clear filters</button> }
        </form>
        @if (error()) { <p class="field-error filter-error" role="alert">{{ error() }}</p> }
      </section>

      @if (stats(); as s) {
        <section class="card">
          <header class="card-head"><h2>Score</h2><span class="spacer"></span><span class="hint">{{ s.score.games }} Games</span></header>
          <div class="score-rows">
            @for (row of [{ label: 'Overall', score: s.score }, { label: 'With White', score: s.white }, { label: 'With Black', score: s.black }]; track row.label) {
              <span>{{ row.label }}</span>
              <app-score-bar [score]="row.score" />
              <span class="mono" [attr.data-testid]="'stats-' + row.label">{{ row.score.games ? row.score.percent + '%' : '–' }}</span>
              <span class="hint">{{ row.score.wins }}/{{ row.score.draws }}/{{ row.score.losses }}</span>
            }
          </div>
          <div class="stat-tile">
            <span class="hint">Average opponent rating</span>
            <strong class="mono" data-testid="stats-opponent-elo">{{ s.averageOpponentElo ?? '–' }}</strong>
            <span class="hint">over {{ s.ratedOpponentGames }} rated {{ s.ratedOpponentGames === 1 ? 'Opponent' : 'Opponents' }}; unrated ones left out</span>
          </div>
        </section>

        <section class="card">
          <header class="card-head"><h2>My rating</h2></header>
          <div class="card-body">
            <app-time-chart [points]="rating()" label="My rating history" valueName="Elo"
                            emptyText="No Games with your Elo and a date." (open)="openGame($event)" />
          </div>
        </section>

        <section class="card stats-highlights" data-testid="stats-highlights">
          <header class="card-head"><h2>Highlights</h2></header>
          <dl class="highlights">
            <div>
              <dt>Best win</dt>
              <dd>
                @if (s.highlights.bestWin; as g) {
                  <strong class="highlight-figure mono" data-testid="best-win-elo" title="The Opponent's Elo">{{ opponentElo(g) }}</strong>
                  <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: g, testid: 'best-win', hideElo: true }" />
                } @else { <span class="hint">No win against a rated Opponent.</span> }
              </dd>
            </div>
            <div>
              <dt>Best draw</dt>
              <dd>
                @if (s.highlights.bestDraw; as g) {
                  <strong class="highlight-figure mono" data-testid="best-draw-elo" title="The Opponent's Elo">{{ opponentElo(g) }}</strong>
                  <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: g, testid: 'best-draw', hideElo: true }" />
                } @else { <span class="hint">No draw against a rated Opponent.</span> }
              </dd>
            </div>
            <div>
              <dt>Worst loss</dt>
              <dd>
                @if (s.highlights.worstLoss; as g) {
                  <strong class="highlight-figure mono" data-testid="worst-loss-elo" title="The Opponent's Elo">{{ opponentElo(g) }}</strong>
                  <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: g, testid: 'worst-loss', hideElo: true }" />
                } @else { <span class="hint">No loss against a rated Opponent.</span> }
              </dd>
            </div>
            <div>
              <dt>Biggest upset</dt>
              <dd>
                @if (s.highlights.biggestUpset; as u) {
                  <strong class="highlight-figure mono" data-testid="biggest-upset">+{{ u.eloGap }}</strong>
                  <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: u.game, testid: 'biggest-upset-game' }" />
                } @else { <span class="hint">No win against a higher-rated Opponent.</span> }
              </dd>
            </div>
            <div>
              <dt>Best Accuracy</dt>
              <dd>
                @if (s.highlights.bestAccuracy; as a) {
                  <strong class="highlight-figure mono" data-testid="best-accuracy">{{ a.accuracy.toFixed(1) }}%</strong>
                  <ng-container *ngTemplateOutlet="gameLink; context: { $implicit: a.game, testid: 'best-accuracy-game' }" />
                } @else { <span class="hint">No analysed Games.</span> }
              </dd>
            </div>
            <div>
              <dt>Winning streak</dt>
              <dd><ng-container *ngTemplateOutlet="streak; context: { $implicit: s.highlights.longestWinningStreak, testid: 'winning-streak' }" /></dd>
            </div>
            <div>
              <dt>Unbeaten streak</dt>
              <dd><ng-container *ngTemplateOutlet="streak; context: { $implicit: s.highlights.longestUnbeatenStreak, testid: 'unbeaten-streak' }" /></dd>
            </div>
          </dl>
        </section>

        <section class="card stats-wide" data-testid="stats-phases">
          <header class="card-head">
            <h2>Where I lose points</h2><span class="spacer"></span>
            <span class="hint">{{ s.analysedGames }} analysed {{ s.analysedGames === 1 ? 'Game' : 'Games' }}</span>
          </header>
          @if (s.analysedGames === 0) {
            <p class="empty">No analysed Games here. Run Game Analysis on your Games to see where you lose points.</p>
          } @else {
            <table class="game-table phase-table">
              <thead>
                <tr><th>Phase</th><th class="num">My moves</th><th class="num">Accuracy</th>
                  <th class="num" title="Inaccuracies">?!</th><th class="num" title="Mistakes">?</th><th class="num" title="Blunders">??</th>
                  <th class="num" title="Mistakes and blunders per 100 of my moves">Errors per 100 moves</th></tr>
              </thead>
              <tbody>
                @for (p of s.phases; track p.phase) {
                  <tr [attr.data-testid]="'phase-' + p.phase" [class.worst]="p.phase === worstPhase()">
                    <td>{{ phaseNames[p.phase] }}</td>
                    <td class="num mono">{{ p.moves }}</td>
                    <td class="num mono">{{ p.accuracy !== null ? p.accuracy.toFixed(1) + '%' : '–' }}</td>
                    <td class="num mono">{{ p.moves ? p.inaccuracies : '–' }}</td>
                    <td class="num mono">{{ p.moves ? p.mistakes : '–' }}</td>
                    <td class="num mono">{{ p.moves ? p.blunders : '–' }}</td>
                    <td class="num mono">{{ errorRate(p) }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <p class="hint phase-note">Opening until pieces come off or the back ranks empty; endgame from 6 or fewer pieces besides pawns and kings (as Lichess divides games).
              @if (worstPhase(); as w) { You lose most in the <strong>{{ phaseNames[w].toLowerCase() }}</strong>. }</p>
          }
        </section>

        <section class="card stats-wide">
          <header class="card-head"><h2>By opening</h2></header>
          <table class="game-table" data-testid="stats-openings">
            <thead><tr><th>ECO</th><th>Opening</th><th>I played</th><th class="num">Games</th><th>My score</th></tr></thead>
            <tbody>
              @for (o of s.openings; track (o.eco ?? '') + o.ownerColour) {
                <tr tabindex="0" data-testid="stats-opening" title="Show these Games" (click)="openOpening(o)" (keydown.enter)="openOpening(o)">
                  <td class="mono">{{ o.eco ?? '–' }}</td>
                  <td>{{ o.name ?? 'No moves' }}</td>
                  <td><span class="colour-dot" [class.black]="o.ownerColour === 'black'"></span>{{ o.ownerColour === 'white' ? 'White' : 'Black' }}</td>
                  <td class="num">{{ o.score.games }}</td>
                  <td><div class="score-cell"><app-score-bar [score]="o.score" /><span class="score mono">{{ o.score.percent }}%</span></div></td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="hint">No Games match these filters.</td></tr>
              }
            </tbody>
          </table>
        </section>
      } @else if (!error()) {
        <p class="empty">Loading…</p>
      }
    </div>

    <!-- The Games of one opening and colour, newest first; clicking one opens it. -->
    <dialog #openingDialog class="opening-dialog" aria-labelledby="opening-dialog-title" (close)="opening.set(null)"
            (click)="$event.target === openingDialog && openingDialog.close()">
      @if (opening(); as o) {
        <header class="card-head">
          <h2 id="opening-dialog-title">
            @if (o.eco) { <span class="mono">{{ o.eco }}</span> } {{ o.name ?? 'No moves' }}
          </h2>
          <span class="hint">as {{ o.ownerColour === 'white' ? 'White' : 'Black' }} · {{ o.games.length }} {{ o.games.length === 1 ? 'Game' : 'Games' }}</span>
          <span class="spacer"></span>
          <button type="button" class="icon-button" (click)="openingDialog.close()" title="Close (Esc)" aria-label="Close"><app-icon name="close" /></button>
        </header>
        <div class="opening-dialog-body">
          <table class="game-table" data-testid="opening-games">
            <thead><tr><th>Date</th><th>Opponent</th><th class="num">Elo</th><th>Result</th><th>Event</th></tr></thead>
            <tbody>
              @for (g of o.games; track g.id) {
                <tr tabindex="0" data-testid="opening-game" (click)="openGame(g.id)" (keydown.enter)="openGame(g.id)">
                  <td class="mono">{{ dateLabel(g.date) }}</td>
                  <td>@if (g.opponentTitle) { <span class="player-title" data-testid="player-title">{{ g.opponentTitle }}</span> }{{ g.opponent.name }}</td>
                  <td class="num mono">{{ opponentElo(g) ?? '' }}</td>
                  <td><span class="mono">{{ resultLabel(g.result) }}</span> <span class="hint">{{ outcomeText(g) }}</span></td>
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
      <button type="button" class="highlight-game" [attr.data-testid]="testid" (click)="openGame(g.id)" title="Open the Game">
        @if (g.opponentTitle) { <span class="player-title">{{ g.opponentTitle }}</span> }
        <span class="highlight-name">{{ g.opponent.name }}</span>
        @if (!hideElo && opponentElo(g); as elo) { <span class="mono highlight-elo">{{ elo }}</span> }
        @if (g.date) { <span class="hint mono">{{ dateLabel(g.date) }}</span> }
      </button>
    </ng-template>

    <ng-template #streak let-s let-testid="testid">
      @if (s) {
        <strong class="highlight-figure mono" [attr.data-testid]="testid">{{ s.games }}</strong>
        <span>{{ s.games === 1 ? 'Game' : 'Games' }}</span>
        <span class="hint mono">{{ streakDates(s) }}</span>
      } @else { <span class="hint">None yet.</span> }
    </ng-template>
  `,
})
export class OwnerStatisticsPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly stats = signal<OwnerStatistics | null>(null);
  protected readonly error = signal('');
  private readonly params = signal<Record<string, string>>({});
  protected readonly filtered = computed(() => FILTERS.some((k) => this.params()[k]));
  protected readonly rating = computed(() => ratingPoints(this.stats()?.ratingHistory));

  constructor() {
    this.route.queryParamMap
      .pipe(
        map((q) => Object.fromEntries(FILTERS.map((k) => [k, q.get(k) ?? '']).filter(([, v]) => v !== ''))),
        switchMap((params) => {
          this.params.set(params);
          return this.api.ownerStatistics(params).pipe(
            map((stats) => ({ stats, error: '' })),
            catchError((e) => of({ stats: null, error: problemMessage(e) })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ stats, error }) => {
        this.stats.set(stats);
        this.error.set(error);
      });
  }

  protected value(key: (typeof FILTERS)[number]): string {
    return this.params()[key] ?? '';
  }

  protected setFilter(key: (typeof FILTERS)[number], value: string) {
    this.router.navigate([], { queryParams: { [key]: value.trim() || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected clear() {
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  protected readonly dateLabel = dateLabel;
  protected readonly phaseNames: Record<PhaseFigures['phase'], string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' };

  /** Mistakes and blunders per 100 of the Owner's moves in a phase, the fair way to compare phases of different length. */
  protected errorRate(p: PhaseFigures): string {
    return p.moves ? ((100 * (p.mistakes + p.blunders)) / p.moves).toFixed(1) : '–';
  }

  /**
   * The phase with the lowest Accuracy, once there are enough moves to say (20 in each compared phase);
   * null while there are not.
   */
  protected readonly worstPhase = computed(() => {
    const phases = (this.stats()?.phases ?? []).filter((p) => p.moves >= 20 && p.accuracy !== null);
    if (phases.length < 2) return null;
    return phases.reduce((worst, p) => (p.accuracy! < worst.accuracy! ? p : worst)).phase;
  });
  protected readonly dateFromLabel = dateFromLabel;
  protected readonly resultLabel = resultLabel;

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
    return outcome === 'draw' ? 'drawn' : (outcome ?? '');
  }

  /** The Opponent's Elo in a Game, from the Owner's colour. */
  protected opponentElo(g: GameSummary): number | null {
    return g.ownerColour === 'white' ? g.blackElo : g.whiteElo;
  }

  protected streakDates(s: Streak): string {
    return s.from === s.to ? dateLabel(s.from) : `${dateLabel(s.from)} – ${dateLabel(s.to)}`;
  }

  protected openGame(id: number) {
    this.router.navigate(['/games', id]);
  }
}
