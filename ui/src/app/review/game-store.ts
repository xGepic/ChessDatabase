import { Observable, map, tap } from 'rxjs';
import { Api, Game, GameDetails } from '../api/api';
import { TreePort, TreeSession, TreeStart } from './tree-session';

/** The calls that change a Game on the server; each answers with the whole Game. */
export type GameWrites = Pick<
  Api,
  'addLine' | 'promote' | 'deleteVariation' | 'deleteFromHere' | 'setComment' | 'setNags' | 'updateGame' | 'loadPgn' | 'copyAssessedMove'
>;

/** A Game's details as the Details form sends them: everything, so the backend replaces them in one go. */
export function detailsOf(g: Game): GameDetails {
  return {
    ownerColour: g.ownerColour,
    opponentId: g.opponent.id,
    whiteElo: g.whiteElo,
    blackElo: g.blackElo,
    result: g.result,
    date: g.date,
    event: g.event?.name ?? null,
    site: g.site,
    round: g.round,
    timeControl: g.timeControl,
    notes: g.notes,
    tags: g.tags,
    opponentTitle: g.opponentTitle,
  };
}

/**
 * The Game in the Game view and every change to it: moves (through the board's tree session),
 * comments and symbols, details, PGN and Copy. Changes go to the server one at a time, each after
 * the one before has been answered, so every answer is the Game with all earlier changes in it and
 * answers are applied in the order the changes were made. Each change goes to the Game it was made
 * in; its answer is applied only while that Game is on screen. The Details form's change is
 * completed when it is sent, from the Game as it is then, so it never sends an older Game back.
 */
export class GameStore {
  /** The changes sent so far, in order: the next one waits for this. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly api: GameWrites,
    private readonly session: TreeSession<Game>,
    /** Puts a Game on the board with the port its moves change through. */
    private readonly open: (game: Game, port: TreePort<Game>, at: TreeStart) => void,
  ) {}

  readonly game = () => this.session.tree();

  /** Shows a Game, opening it where asked. */
  load(game: Game, at: TreeStart) {
    this.open(game, this.portFor(game.id), at);
  }

  /** How the tree session changes the Game's moves: through the queue, like every other change. */
  private portFor(gameId: number): TreePort<Game> {
    return {
      addLine: (parentId, moves) =>
        this.send(() => this.api.addLine(gameId, parentId, moves)).pipe(map(({ nodeId, game }) => ({ nodeId, tree: game }))),
      promote: (nodeId) => this.send(() => this.api.promote(gameId, nodeId)),
      deleteVariation: (nodeId) => this.send(() => this.api.deleteVariation(gameId, nodeId)),
      deleteFrom: (nodeId) => this.send(() => this.api.deleteFromHere(gameId, nodeId)),
    };
  }

  setComment(gameId: number, nodeId: number, text: string): Observable<Game> {
    return this.change(() => this.api.setComment(gameId, nodeId, text));
  }

  setNags(gameId: number, nodeId: number, nags: number[]): Observable<Game> {
    return this.change(() => this.api.setNags(gameId, nodeId, nags));
  }

  /** Changes some details of the Game on screen; the rest are sent as the Game has them when the change goes out. */
  updateDetails(change: Partial<GameDetails>): Observable<Game> {
    const base = this.game();
    if (!base) return new Observable<Game>((s) => s.complete());
    return this.change(() => {
      const now = this.game();
      const latest = now?.id === base.id ? now : base;
      return this.api.updateGame(base.id, { ...detailsOf(latest), ...change });
    });
  }

  /** Moves from PGN for a Game without moves; the board then shows the final position. */
  loadPgn(gameId: number, pgn: string): Observable<Game> {
    return this.change(() => this.api.loadPgn(gameId, pgn)).pipe(
      tap((game) => {
        if (this.game()?.id === game.id) this.session.toEnd();
      }),
    );
  }

  /** Copies one classified move of the Engine Assessment into the Game (ADR 0003). */
  copyAssessedMove(gameId: number, ply: number): Observable<{ copied: number; game: Game }> {
    return this.queued(() => this.api.copyAssessedMove(gameId, ply), (answer) => answer.game);
  }

  /** A change answered with the Game. */
  private change(call: () => Observable<Game>): Observable<Game> {
    return this.queued(call, (game) => game);
  }

  /** Sends a change after the earlier ones; the Game in its answer replaces the one on screen if it is the same Game. */
  private queued<R>(call: () => Observable<R>, gameOf: (answer: R) => Game): Observable<R> {
    return this.send(() =>
      call().pipe(
        tap((answer) => {
          const game = gameOf(answer);
          if (this.game()?.id === game.id) this.session.replace(game);
        }),
      ),
    );
  }

  /** Runs a request once every earlier one has been answered (or failed). Nothing is sent until subscribed. */
  private send<R>(request: () => Observable<R>): Observable<R> {
    return new Observable<R>((subscriber) => {
      const run = () =>
        new Promise<void>((done) => {
          request().subscribe({
            next: (value) => subscriber.next(value),
            error: (e) => {
              subscriber.error(e);
              done();
            },
            complete: () => {
              subscriber.complete();
              done();
            },
          });
        });
      this.queue = this.queue.then(run, run);
    });
  }
}
