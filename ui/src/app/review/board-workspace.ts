import { computed, effect, signal } from '@angular/core';
import { Chess } from 'chess.js';
import { Api, MoveTreeView } from '../api/api';
import { INITIAL_FEN } from '../shared/chess';
import { EngineGame } from '../engine/engine-game';
import { EngineSession } from '../engine/engine-session';
import { nextPly, numberedLine } from '../engine/scores';
import { ExploreStep, TreePort, TreeSession, TreeStart } from './tree-session';

/** The Engine as the board uses it: Interactive Analysis following the board position. */
export type BoardEngine = Pick<EngineSession, 'on' | 'update' | 'analyse' | 'start' | 'stop'>;

/** How long the board must rest on a position before the Engine is moved there (held arrow keys). */
export const ENGINE_FOLLOW_MS = 80;

/**
 * A board with a move tree under it, as the Game view and the Analysis Board both show one: the
 * tree session (which move is shown, exploring, edits), the Engine following the board, a game
 * against the Engine from the board position, flipping, and the keyboard. Its one rule across
 * those parts: going anywhere on the board ends a game against the Engine, and starting one
 * switches the Engine's analysis off, so it gives nothing away.
 *
 * Create it in an injection context (a component's field): the Engine follows the board through an effect.
 */
export class BoardWorkspace<T extends MoveTreeView> {
  readonly session: TreeSession<T>;
  readonly play: EngineGame;
  readonly flipped = signal(false);
  /** The position before the tree's first move. */
  readonly startFen = signal(INITIAL_FEN);
  readonly fromStart = computed(() => this.startFen() === INITIAL_FEN);

  constructor(
    api: Pick<Api, 'engineMove'>,
    readonly engine: BoardEngine,
    /** A move played on the board was refused: the view puts the board back. */
    private readonly rejectedMove: () => void,
  ) {
    this.session = new TreeSession<T>({ rejectedMove });
    this.play = new EngineGame(api, this.session, () => this.startFen(), () => {
      if (this.engine.on()) this.engine.stop();
    });

    // The Engine follows the board: every new position restarts the analysis (briefly debounced for held keys).
    let followTimer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const moves = this.session.path();
      const fen = this.startFen();
      if (!this.engine.on()) return;
      clearTimeout(followTimer);
      followTimer = setTimeout(() => this.engine.analyse(moves, fen === INITIAL_FEN ? null : fen), ENGINE_FOLLOW_MS);
    });
  }

  // ---------------------------------------------------------------- what the board shows

  readonly tree = computed(() => this.session.tree());
  readonly currentId = computed(() => this.session.currentId());
  readonly current = computed(() => this.session.current());
  readonly explore = computed(() => this.session.explore());
  readonly fen = computed(() => this.session.fen());
  readonly lastMove = computed(() => this.session.lastMove());
  /** The exploration as move text, e.g. "3...Bc5 4.c3". */
  readonly exploreLine = computed(() => numberedLine(nextPly(this.session.treeFen()), this.explore().map((s) => s.san)));
  /** The running Engine's best line, or null while it is off. */
  readonly engineLine = computed(() => (this.engine.on() ? (this.engine.update()?.lines?.[0] ?? null) : null));
  /** The Engine's best move, drawn on the board while it is on. */
  readonly engineArrow = computed(() => this.engineLine()?.uci?.[0] ?? null);
  /** Nothing is left to play on the board (mate, stalemate, a draw by rule). */
  readonly gameOver = computed(() => this.play.gameOverOnBoard());

  /** Shows a tree from its start position, opening it where asked; a game against the Engine ends. */
  load(tree: T | null, port: TreePort<T> | null, at: TreeStart = 'end', startFen = INITIAL_FEN) {
    this.play.stop();
    this.startFen.set(startFen);
    this.session.load(tree, port, at, startFen);
  }

  // ---------------------------------------------------------------- moving around (each ends a game against the Engine)

  goTo(id: number | null) {
    this.play.stop();
    this.session.goTo(id);
  }

  forward() {
    this.play.stop();
    this.session.forward();
  }

  toEnd() {
    this.play.stop();
    this.session.toEnd();
  }

  /** Back to the tree's position, dropping the exploration. */
  stopExploring() {
    this.play.stop();
    this.session.stopExploring();
  }

  /** Saves the exploration into the tree from where it started. */
  addExploration() {
    this.play.stop();
    this.session.addExploration();
  }

  /**
   * The keyboard: F flips, E switches the Engine, and the navigation keys move around (while
   * playing against the Engine, ← takes back instead). True when the key was handled.
   */
  handleKey(key: string): boolean {
    if (key === 'f' || key === 'F') {
      this.flipped.update((f) => !f);
      return true;
    }
    if (key === 'e' || key === 'E') {
      this.toggleEngine();
      return true;
    }
    return this.play.playing() ? this.play.handleKey(key) : this.session.handleKey(key);
  }

  // ---------------------------------------------------------------- moves

  /** A move played on the board: into the tree (or the exploration), or a move in a game against the Engine. */
  boardMove(uci: string) {
    if (!this.play.playing()) this.session.playMove(uci);
    else if (!this.play.boardMove(uci)) this.rejectedMove();
  }

  /** A move from the Opening Tree or a Tablebase list: steps into the tree if it has it here, otherwise explored. Not while playing. */
  treeMove(step: ExploreStep) {
    if (this.play.playing()) return;
    this.session.treeMove(step);
  }

  /** Adds moves (an Engine line, a clicked move) at the board position and steps into them. Not while playing. */
  playLine(moves: string[]) {
    if (this.play.playing()) return;
    this.session.playLine(moves);
  }

  // ---------------------------------------------------------------- the Engine

  /** Not while playing against the Engine: its lines would give the game away. */
  toggleEngine() {
    if (this.play.playing()) return;
    if (this.engine.on()) this.engine.stop();
    else this.engine.start(this.session.path(), this.fromStart() ? null : this.startFen());
  }

  /** Opens the form for a game against the Engine: the given side, else the side to move; the strength nearest the Elo given. */
  openPlaySetup(side?: 'white' | 'black', opponentElo?: number | null) {
    this.play.openSetup(side ?? (new Chess(this.fen()).turn() === 'w' ? 'white' : 'black'), opponentElo);
  }
}
