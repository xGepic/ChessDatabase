import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { Api, BoardMove, Game, MasterGameRef, Masters, OpeningTree, PositionGame, problemMessage, resultLabel } from '../api/api';
import { dateLabel } from '../shared/dates';
import { PlayerTitle, titleOn } from '../shared/player-title';
import { TPipe, language, t } from '../shared/i18n';

/**
 * The Opening Tree for the board position, from the Owner's Games: every move played from here
 * (main lines only), how often and how the Owner scored, and the Games that reached the position.
 */
@Component({
  selector: 'app-opening-tree',
  imports: [TPipe, PlayerTitle],
  template: `
    <section class="card tree-card" [attr.aria-label]="'Opening Tree' | t" data-testid="opening-tree">
      <header class="card-head">
        <h2>{{ 'Opening Tree' | t }}</h2>
        <div class="segmented tree-sources" role="tablist" [attr.aria-label]="'Source' | t">
          <button type="button" role="tab" data-testid="tree-source-mine" [attr.aria-selected]="source() === 'mine'"
                  [class.on]="source() === 'mine'" (click)="source.set('mine')">{{ 'My Games' | t }}</button>
          <button type="button" role="tab" data-testid="tree-source-masters" [attr.aria-selected]="source() === 'masters'"
                  [class.on]="source() === 'masters'" (click)="source.set('masters')">{{ 'Masters' | t }}</button>
        </div>
        <span class="spacer"></span>
        @if (source() === 'mine') {
          @if (tree(); as t) { <span class="hint" data-testid="tree-count">{{ t.gameCount }} {{ (t.gameCount === 1 ? 'Game' : 'Games') | t }}</span> }
        } @else if (masters()?.available) {
          <span class="hint" data-testid="masters-count">{{ masters()!.gameCount.toLocaleString(language) }} {{ 'Master Games' | t }}</span>
        }
      </header>
      @if (source() === 'masters') {
        @if (masters(); as m) {
          @if (!m.available) {
            <p class="assessment-note" role="status" data-testid="masters-unavailable">{{ m.message }}</p>
          } @else if (m.moves.length === 0) {
            <p class="assessment-note">{{ 'No Master Game reached this position.' | t }}</p>
          } @else {
            <table class="tree-table">
              <thead><tr><th>{{ 'Move' | t }}</th><th class="num">{{ 'Games' | t }}</th><th>{{ 'White · draw · Black' | t }}</th></tr></thead>
              <tbody>
                @for (mv of m.moves; track mv.uci) {
                  <tr>
                    <td><button type="button" class="tree-move mono" data-testid="masters-move" (click)="play.emit(mv)"
                                [title]="mv.averageElo ? ('Show {0} (average Elo {1})' | t: mv.san : mv.averageElo) : ('Show {0}' | t: mv.san)">{{ mv.san }}</button></td>
                    <td class="num" data-testid="masters-games">{{ mv.gameCount.toLocaleString(language) }}</td>
                    <td>
                      <div class="score-cell">
                        <div class="score-bar result-bar" [title]="'{0}% White, {1}% draws, {2}% Black' | t: mv.results.white : mv.results.draw : mv.results.black">
                          <span class="white-won" [style.flex-grow]="mv.results.white"></span>
                          <span class="drawn" [style.flex-grow]="mv.results.draw"></span>
                          <span class="black-won" [style.flex-grow]="mv.results.black"></span>
                        </div>
                        <span class="score mono" data-testid="masters-percent">{{ round(mv.results.white) }} · {{ round(mv.results.draw) }} · {{ round(mv.results.black) }}</span>
                      </div>
                    </td>
                  </tr>
                }
                @if (m.otherMovesGameCount > 0) {
                  <tr class="other-moves"><td class="hint">{{ 'Others' | t }}</td><td class="num hint">{{ m.otherMovesGameCount.toLocaleString(language) }}</td><td></td></tr>
                }
              </tbody>
            </table>
          }
          @if (m.available && m.topGames.length) {
            <h3 class="tree-subhead">{{ 'Top Master Games' | t }}</h3>
            <ul class="position-games">
              @for (g of m.topGames; track g.id) {
                <li>
                  <button type="button" class="position-game master-game" data-testid="master-game" (click)="openMaster(g)"
                          [title]="'Replay this Master Game (it is not added to your Collection)' | t">
                    <span class="mono">{{ g.year ?? '' }}</span>
                    <span>{{ g.white.name }} <span class="hint">{{ g.white.elo ?? '' }}</span> – {{ g.black.name }} <span class="hint">{{ g.black.elo ?? '' }}</span></span>
                    <span class="mono">{{ resultLabel(g.result) }}</span>
                  </button>
                </li>
              }
            </ul>
          }
        } @else {
          <p class="assessment-note">{{ 'Asking Lichess…' | t }}</p>
        }
      } @else if (error()) {
        <p class="assessment-note error" role="alert">{{ error() }}</p>
      } @else if (tree(); as t) {
        @if (t.moves.length) {
          <table class="tree-table">
            <thead><tr><th>{{ 'Move' | t }}</th><th class="num">{{ 'Games' | t }}</th><th>{{ 'My score' | t }}</th></tr></thead>
            <tbody>
              @for (m of t.moves; track m.uci) {
                <tr>
                  <td><button type="button" class="tree-move mono" data-testid="tree-move" (click)="play.emit(m)"
                              [title]="'Play {0}' | t: m.san">{{ m.san }}</button></td>
                  <td class="num" data-testid="tree-games">{{ m.gameCount }}</td>
                  <td>
                    <div class="score-cell">
                    <div class="score-bar" [title]="'{0} won, {1} drawn, {2} lost' | t: m.wins : m.draws : m.losses">
                      <span class="won" [style.flex-grow]="m.wins"></span>
                      <span class="drawn" [style.flex-grow]="m.draws"></span>
                      <span class="lost" [style.flex-grow]="m.losses"></span>
                    </div>
                    <span class="score mono" data-testid="tree-score">{{ m.score }}%</span>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        } @else if (t.gameCount) {
          <p class="assessment-note">{{ 'No Game went on from here.' | t }}</p>
        } @else {
          <p class="assessment-note">{{ 'None of your Games reached this position.' | t }}</p>
        }

        @if (t.games.length) {
          <h3 class="tree-subhead">{{ 'Games with this position' | t }}</h3>
          <ul class="position-games">
            @for (p of shownGames(); track p.game.id) {
              <li>
                <button type="button" class="position-game" data-testid="tree-game" (click)="openGame.emit(p)"
                        [class.current]="p.game.id === game()?.id">
                  <span class="mono">{{ dateLabel(p.game.date) }}</span>
                  <span><app-player-title [title]="titleOn(p.game, 'white')" />{{ p.game.white }} – <app-player-title [title]="titleOn(p.game, 'black')" />{{ p.game.black }}</span>
                  <span class="mono">{{ resultLabel(p.game.result) }}</span>
                  <span class="hint">{{ 'move {0}' | t: p.moveNumber }}</span>
                </button>
              </li>
            }
          </ul>
          @if (t.games.length > shownGames().length) {
            <button type="button" class="link-button tree-more" (click)="showAll.set(true)">{{ 'Show {0}' | t: t.games.length }}</button>
          } @else if (t.gameCount > t.games.length) {
            <p class="hint tree-more">{{ 'The newest {0} of {1}. Position Search lists more.' | t: t.games.length : t.gameCount }}</p>
          }
        }
      } @else {
        <p class="assessment-note">{{ 'Loading…' | t }}</p>
      }
    </section>
  `,
})
export class OpeningTreePanel {
  protected readonly titleOn = titleOn;
  protected readonly language = language;
  protected readonly dateLabel = dateLabel;
  private readonly api = inject(Api);

  /** The position on the board. */
  readonly fen = input.required<string>();
  /** The open Game, if any; a change to it (a move added, a line promoted) reloads the tree. */
  readonly game = input<Game | null>(null);
  /** A move from the tree (either source): the Game view steps into it, or shows it without saving. */
  readonly play = output<BoardMove>();
  readonly openGame = output<PositionGame>();

  private readonly router = inject(Router);

  /** Which statistics are shown: the Owner's Games or Master Games (Lichess). */
  protected readonly source = signal<'mine' | 'masters'>('mine');
  protected readonly tree = signal<OpeningTree | null>(null);
  protected readonly masters = signal<Masters | null>(null);
  protected readonly error = signal('');
  protected readonly showAll = signal(false);
  protected readonly resultLabel = resultLabel;
  protected readonly round = Math.round;
  protected readonly shownGames = computed(() => {
    const list = this.tree()?.games ?? [];
    return this.showAll() ? list : list.slice(0, 8);
  });

  /** Positions to load. Only the latest one's answer is shown, so a slow earlier answer never wins. */
  private readonly requests = new Subject<string>();

  constructor() {
    this.requests
      .pipe(
        debounceTime(120), // holding an arrow key doesn't ask for every position on the way
        switchMap((fen) =>
          this.api.openingTree(fen).pipe(
            map((tree) => ({ tree, error: '' })),
            catchError((e) => of({ tree: null, error: problemMessage(e) })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ tree, error }) => {
        this.tree.set(tree);
        this.error.set(error);
        this.showAll.set(false);
      });
    // Masters are asked for only while their tab is open; the backend keeps answers for the session.
    this.mastersRequests
      .pipe(
        debounceTime(250),
        // null: the tab was left, so a request still waiting for its debounce is dropped.
        switchMap((fen) => (fen === null ? EMPTY : this.api.masters(fen).pipe(catchError((e) => of(unavailable(problemMessage(e))))))),
        takeUntilDestroyed(),
      )
      .subscribe((masters) => this.masters.set(masters));

    effect(() => {
      this.game(); // a changed Game (a move added, a line promoted) reloads the tree too
      this.requests.next(this.fen());
    });
    effect(() => {
      if (this.source() !== 'masters') {
        this.mastersRequests.next(null);
        return;
      }
      this.masters.set(null);
      this.mastersRequests.next(this.fen());
    });
  }

  private readonly mastersRequests = new Subject<string | null>();

  /** Replays a Master Game read-only, at the board's position. */
  protected openMaster(game: MasterGameRef) {
    this.router.navigate(['/masters', game.id], { queryParams: { fen: this.fen() } });
  }
}

function unavailable(message: string): Masters {
  return { available: false, message: t('Masters unavailable: {0}', message), gameCount: 0, moves: [], otherMovesGameCount: 0, topGames: [] };
}
