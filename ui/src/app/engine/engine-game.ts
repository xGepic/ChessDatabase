import { Component, computed, input, signal } from '@angular/core';
import { Chess } from 'chess.js';
import { Api, MoveTreeView, problemMessage } from '../api/api';
import { INITIAL_FEN } from '../shared/chess';
import { TreeSession } from '../review/tree-session';
import { TPipe, t } from '../shared/i18n';

/** A game against the Engine being played on the board. */
interface EnginePlay {
  side: 'white' | 'black';
  /** Stockfish's strength; null is full strength. */
  elo: number | null;
}

/** The strengths offered (Stockfish's UCI_Elo starts at 1320); null is full strength. */
export const STRENGTHS: (number | null)[] = [1400, 1600, 1800, 2000, 2200, 2500, null];

/**
 * Playing the board position out against Stockfish (the Game view, the Analysis Board). The moves
 * are explored on the view's {@link TreeSession}: nothing is saved unless the Owner adds them.
 */
export class EngineGame {
  readonly strengths = STRENGTHS;
  /** The form for a game against the Engine is open. */
  readonly setupOpen = signal(false);
  readonly side = signal<'white' | 'black'>('white');
  readonly elo = signal<number | null>(1800);
  /** The game being played, if any. */
  readonly playing = signal<EnginePlay | null>(null);
  readonly thinking = signal(false);
  readonly error = signal('');

  /**
   * @param startFen the position before the tree's first move
   * @param beforeStart e.g. switching the Engine's analysis off, so it gives nothing away
   */
  constructor(
    private readonly api: Pick<Api, 'engineMove'>,
    private readonly session: TreeSession<MoveTreeView>,
    private readonly startFen: () => string,
    private readonly beforeStart: () => void = () => {},
  ) {}

  /** The board position as chess.js sees it, with the moves that led to it (for repetitions). */
  private readonly boardGame = computed(() => {
    const chess = new Chess(this.startFen());
    for (const uci of this.session.path()) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return chess;
  });

  /** Nothing is left to play on the board (mate, stalemate, a draw by rule). */
  readonly gameOverOnBoard = computed(() => this.boardGame().isGameOver());

  /** How the game ended, or null while it goes on (or none is played). */
  readonly over = computed<string | null>(() => {
    const play = this.playing();
    if (!play) return null;
    const chess = this.boardGame();
    if (chess.isCheckmate()) return t(chess.turn() === play.side[0] ? 'Checkmate: Stockfish wins.' : 'Checkmate: you win.');
    if (chess.isStalemate()) return t('Stalemate: a draw.');
    if (chess.isInsufficientMaterial()) return t('A draw: neither side can mate.');
    if (chess.isThreefoldRepetition()) return t('A draw by threefold repetition.');
    if (chess.isDrawByFiftyMoves()) return t('A draw by the fifty-move rule.');
    return null;
  });

  private readonly yourTurn = computed(() => {
    const play = this.playing();
    return !!play && this.boardGame().turn() === play.side[0];
  });

  readonly status = computed(() => {
    const play = this.playing();
    if (!play) return '';
    const opponent = play.elo ? `Stockfish (${play.elo})` : t('Stockfish (full strength)');
    const over = this.over();
    if (over) return over;
    if (this.thinking()) return t('{0} is thinking…', opponent);
    if (this.yourTurn()) return t(play.side === 'white' ? 'Your move with White, against {0}.' : 'Your move with Black, against {0}.', opponent);
    return t('{0} to move.', opponent);
  });

  /** Opens the form with this side, and the strength nearest the Opponent's Elo when there is one. */
  openSetup(side: 'white' | 'black', opponentElo?: number | null) {
    this.side.set(side);
    if (opponentElo) {
      const rated = STRENGTHS.filter((s): s is number => s !== null);
      this.elo.set(rated.reduce((best, s) => (Math.abs(s - opponentElo) < Math.abs(best - opponentElo) ? s : best)));
    }
    this.setupOpen.set(true);
  }

  setElo(value: string) {
    this.elo.set(value === 'full' ? null : Number(value));
  }

  /** Starts the game from the board position. */
  start() {
    this.beforeStart();
    this.setupOpen.set(false);
    this.error.set('');
    this.playing.set({ side: this.side(), elo: this.elo() });
    if (!this.yourTurn()) this.reply();
  }

  /** Ends the game; its moves stay on the board, to add or drop. */
  stop() {
    this.playing.set(null);
    this.thinking.set(false);
    this.error.set('');
  }

  /** Asks the Engine for its move; an answer for a position the board has left is dropped. */
  reply() {
    const play = this.playing();
    if (!play || this.over() || this.yourTurn()) return;
    const moves = this.session.path();
    const fen = this.startFen();
    this.thinking.set(true);
    this.error.set('');
    this.api.engineMove(moves, play.elo, fen === INITIAL_FEN ? null : fen).subscribe({
      next: ({ uci }) => {
        if (this.playing() !== play || this.session.path().join(' ') !== moves.join(' ')) return;
        this.thinking.set(false);
        this.session.exploreMove(uci);
      },
      error: (e) => {
        if (this.playing() !== play) return;
        this.thinking.set(false);
        this.error.set(problemMessage(e));
      },
    });
  }

  /** Takes back to the Owner's previous turn: their last move and the Engine's reply to it. */
  takeBack() {
    if (!this.playing() || this.thinking() || !this.session.explore().length) return;
    this.error.set('');
    this.session.takeBack(this.yourTurn() ? 2 : 1);
  }

  /** A move played on the board during a game: false (and the board put back) when it isn't the Owner's turn. */
  boardMove(uci: string): boolean {
    if (!this.yourTurn() || this.thinking() || this.over()) return false;
    if (this.session.exploreMove(uci)) this.reply();
    return true;
  }

  /** While playing, ← takes back; the other navigation keys would leave the game, so they do nothing. True when the key was one of them. */
  handleKey(key: string): boolean {
    if (key === 'ArrowLeft') this.takeBack();
    return ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key);
  }
}

/** The form to start a game against the Engine, and the bar shown while one is played. */
@Component({
  selector: 'app-play-controls',
  imports: [TPipe],
  template: `
    @let g = game();
    @if (g.setupOpen()) {
      <form class="play-bar" data-testid="play-setup" [attr.aria-label]="'Play against Stockfish' | t" (submit)="$event.preventDefault(); g.start()">
        <span class="play-title">{{ 'Play on against Stockfish' | t }}</span>
        <label>{{ 'You play' | t }}
          <select data-testid="play-side" (change)="g.side.set($any($event.target).value)">
            <option value="white" [selected]="g.side() === 'white'">{{ 'White' | t }}</option>
            <option value="black" [selected]="g.side() === 'black'">{{ 'Black' | t }}</option>
          </select>
        </label>
        <label>{{ 'Strength' | t }}
          <select data-testid="play-strength" (change)="g.setElo($any($event.target).value)">
            @for (s of g.strengths; track s) {
              <option [value]="s ?? 'full'" [selected]="g.elo() === s">{{ s ? s + ' Elo' : ('Full strength' | t) }}</option>
            }
          </select>
        </label>
        <span class="spacer"></span>
        <button type="submit" class="primary" data-testid="play-start">{{ 'Start' | t }}</button>
        <button type="button" (click)="g.setupOpen.set(false)">{{ 'Cancel' | t }}</button>
      </form>
    }
    @if (g.playing()) {
      <div class="play-bar playing" [class.over]="!!g.over()" role="status" data-testid="play-bar">
        <span class="play-status" data-testid="play-status">{{ g.status() }}</span>
        <button type="button" data-testid="play-take-back" (click)="g.takeBack()" [disabled]="!explored() || g.thinking()"
                [title]="'Take back your last move (←)' | t">{{ 'Take back' | t }}</button>
        <button type="button" data-testid="play-stop" (click)="g.stop()">{{ (g.over() ? 'Done' : 'Stop playing') | t }}</button>
        @if (g.error(); as message) {
          <span class="board-error play-error" role="alert" data-testid="play-error">{{ message }}
            <button type="button" class="link-button" (click)="g.reply()">{{ 'Try again' | t }}</button></span>
        }
      </div>
    }
  `,
  host: { style: 'display: contents' },
})
export class PlayControls {
  readonly game = input.required<EngineGame>();
  /** Moves have been played in the game, so there is something to take back. */
  readonly explored = input(false);
}
