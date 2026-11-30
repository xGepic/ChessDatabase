import { Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Chess, validateFen } from 'chess.js';
import { AnalysisLine, Api, BoardMove, MoveNode, MoveTreeView, PositionGame, problemMessage } from '../api/api';
import { INITIAL_FEN, openGameAt } from '../shared/chess';
import { Board } from '../review/board';
import { Scoresheet } from '../review/scoresheet';
import { MaterialBalance } from '../review/material-balance';
import { TreeAction, TreeSession } from '../review/tree-session';
import { EnginePanel } from '../engine/engine-panel';
import { EngineSession } from '../engine/engine-session';
import { EvalBar } from '../engine/eval-bar';
import { EngineGame, PlayControls } from '../engine/engine-game';
import { nextPly, numberedLine } from '../engine/scores';
import { Icon } from '../shared/icon';
import { OpeningTreePanel } from './opening-tree';
import { TablebasePanel } from './tablebase-panel';
import { PositionEditor } from './position-editor';
import { EMPTY_TREE, allLines, localPort } from './local-tree';

/** What the Analysis Board keeps between visits (in the browser's local storage). */
interface SavedBoard {
  startFen: string;
  tree: MoveTreeView;
  currentId: number | null;
  flipped: boolean;
}

/** Why the board can't start from a position, or null when it can (the backend checks again before the Engine sees it). */
function positionProblem(fen: string): string | null {
  const check = validateFen(fen);
  if (!check.ok) return check.error ?? 'That is not a position.';
  try {
    new Chess(fen);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'That is not a position.';
  }
}

const STORAGE_KEY = 'chess-database.analysis-board';

function loadSaved(): SavedBoard | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as SavedBoard | null;
    return saved && typeof saved.startFen === 'string' && Array.isArray(saved.tree?.nodes) ? saved : null;
  } catch {
    return null;
  }
}

/**
 * The Analysis Board: a board with no Game behind it, for a position from a book, a club evening
 * or a puzzle. Its moves (with Variations) live in the browser, kept until the board is cleared,
 * with the Engine, Opening Tree, Tablebase and "Play from here" as in a Game. From the starting
 * position the moves can become a Game or go into the Repertoire.
 */
@Component({
  selector: 'app-analysis-board',
  imports: [Board, Scoresheet, MaterialBalance, EnginePanel, EvalBar, PlayControls, OpeningTreePanel, TablebasePanel, PositionEditor, Icon, RouterLink],
  providers: [EngineSession],
  templateUrl: './analysis-board.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class AnalysisBoard {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly engine = inject(EngineSession);

  /** Query parameter: start a new board from this position (Position Search's "Analyse on the board"). */
  readonly fen = input<string | undefined>();

  private readonly board = viewChild(Board);
  private readonly setupDialog = viewChild<ElementRef<HTMLDialogElement>>('setupDialog');

  /** The position before the first move. */
  protected readonly startFen = signal(INITIAL_FEN);
  protected readonly fromStart = computed(() => this.startFen() === INITIAL_FEN);
  protected readonly session = new TreeSession<MoveTreeView>({ rejectedMove: () => this.board()?.reset() });
  protected readonly tree = computed(() => this.session.tree() ?? EMPTY_TREE);
  protected readonly flipped = signal(false);
  protected readonly orientation = computed<'white' | 'black'>(() => (this.flipped() ? 'black' : 'white'));
  protected readonly current = this.session.current;
  protected readonly explore = this.session.explore;
  protected readonly boardFen = this.session.fen;
  protected readonly lastMove = this.session.lastMove;
  protected readonly exploreLine = computed(() => numberedLine(nextPly(this.session.treeFen()), this.explore().map((s) => s.san)));
  protected readonly message = signal('');
  protected readonly copied = signal(false);

  /** The running Engine's best line, for the bar and the arrow. */
  protected readonly barEvaluation = computed(() => (this.engine.on() ? (this.engine.update()?.lines?.[0] ?? null) : null));
  protected readonly engineArrow = computed(() => (this.engine.on() ? (this.engine.update()?.lines?.[0]?.uci?.[0] ?? null) : null));

  /** A game against the Engine from the board position; its moves are explored until added. */
  protected readonly play = new EngineGame(this.api, this.session, () => this.startFen(), () => {
    if (this.engine.on()) this.engine.stop();
  });

  constructor() {
    const saved = loadSaved();
    if (saved) {
      this.flipped.set(saved.flipped);
      this.show(saved.startFen, saved.tree, saved.currentId);
    } else this.show(INITIAL_FEN, EMPTY_TREE, null);

    // A position sent here (from Position Search) starts a new board; the address is cleaned up so a reload keeps the moves since.
    effect(() => {
      const fen = this.fen();
      if (!fen) return;
      untracked(() => {
        const problem = positionProblem(fen);
        if (problem) this.message.set(`That position can't be set up: ${problem}`);
        else this.show(fen, EMPTY_TREE, null);
        this.router.navigate([], { queryParams: {}, replaceUrl: true });
      });
    });

    // Everything on the board is kept, so leaving the tab (or the app) and coming back finds it again.
    effect(() => {
      const board: SavedBoard = { startFen: this.startFen(), tree: this.tree(), currentId: this.session.currentId(), flipped: this.flipped() };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
      } catch {
        // storage full or blocked: the board still works, it just isn't kept
      }
    });

    // The Engine follows the board (briefly debounced for held keys).
    let followTimer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const moves = this.session.path();
      const fen = this.startFen();
      if (!this.engine.on()) return;
      clearTimeout(followTimer);
      followTimer = setTimeout(() => this.engine.analyse(moves, fen === INITIAL_FEN ? null : fen), 80);
    });

    // A note about the position goes when the board shows another.
    effect(() => {
      this.session.path();
      untracked(() => {
        this.message.set('');
        this.copied.set(false);
      });
    });
  }

  /** Shows a tree from a start position, with the board on one of its moves. */
  private show(startFen: string, tree: MoveTreeView, currentId: number | null) {
    this.play.stop();
    this.startFen.set(startFen);
    this.session.load(tree, localPort(() => this.tree(), () => this.startFen()), 'start', startFen);
    if (currentId !== null && tree.nodes.some((n) => n.id === currentId)) this.session.goTo(currentId);
  }

  // ---------------------------------------------------------------- board

  protected onKey(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable], dialog')) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    let handled: boolean;
    if (event.key === 'f' || event.key === 'F') {
      this.flipped.update((f) => !f);
      handled = true;
    } else if (event.key === 'e' || event.key === 'E') {
      this.toggleEngine();
      handled = true;
    } else handled = this.play.playing() ? this.play.handleKey(event.key) : this.session.handleKey(event.key);
    if (handled) event.preventDefault();
  }

  protected onBoardMove(uci: string) {
    if (!this.play.playing()) this.session.playMove(uci);
    else if (!this.play.boardMove(uci)) this.board()?.reset();
  }

  protected goTo(id: number | null) {
    this.play.stop();
    this.session.goTo(id);
  }

  protected forward() {
    this.play.stop();
    this.session.forward();
  }

  protected toEnd() {
    this.play.stop();
    this.session.toEnd();
  }

  protected onTreeAction({ action, node }: { action: TreeAction; node: MoveNode }) {
    this.session.treeAction(action, node);
  }

  /** A move from the Opening Tree or the Tablebase goes onto the board like a move played there. */
  protected onPanelMove(move: BoardMove) {
    if (this.play.playing()) return;
    this.session.playLine([move.uci]);
  }

  /** An Engine line clicked: added at the board position (a Variation if a move is there already). */
  protected onPlayLine(line: AnalysisLine) {
    this.session.playLine(line.uci);
  }

  protected onOpenAtPosition(entry: PositionGame) {
    openGameAt(this.router, entry.game.id, entry.ply);
  }

  /** The moves of a game against the Engine join the board's moves. */
  protected addExploration() {
    this.play.stop();
    this.session.addExploration();
  }

  protected dropExploration() {
    this.play.stop();
    this.session.stopExploring();
  }

  protected toggleEngine() {
    if (this.play.playing()) return;
    if (this.engine.on()) this.engine.stop();
    else this.engine.start(this.session.path(), this.fromStart() ? null : this.startFen());
  }

  protected openPlaySetup() {
    this.play.openSetup(new Chess(this.boardFen()).turn() === 'w' ? 'white' : 'black');
  }

  protected readonly gameOver = computed(() => this.play.gameOverOnBoard());

  // ---------------------------------------------------------------- setting up

  /** The position the set-up dialog opens with: the board's. */
  protected readonly setupStart = signal(INITIAL_FEN);
  /** The position in the set-up dialog as it is being edited. */
  protected readonly setupFen = signal(INITIAL_FEN);
  protected readonly setupError = signal('');

  protected openSetup() {
    this.setupStart.set(this.boardFen());
    this.setupFen.set(this.boardFen());
    this.setupError.set('');
    this.setupDialog()?.nativeElement.showModal();
  }

  /** A FEN typed or pasted into the dialog goes onto its board when it is one. */
  protected onFenTyped(value: string) {
    const fen = value.trim();
    this.setupError.set('');
    if (!fen) return;
    const check = validateFen(fen);
    if (check.ok) this.setupStart.set(fen);
    else this.setupError.set(`Not a FEN: ${check.error}`);
  }

  /** Starts the board afresh from the set-up position. */
  protected useSetup() {
    const fen = this.setupFen();
    const problem = positionProblem(fen);
    if (problem) {
      this.setupError.set(problem);
      return;
    }
    this.show(fen, EMPTY_TREE, null);
    this.setupDialog()?.nativeElement.close();
  }

  /** Clears the board back to the starting position. */
  protected newBoard() {
    if (this.engine.on()) this.engine.stop();
    this.show(INITIAL_FEN, EMPTY_TREE, null);
  }

  protected async copyFen() {
    try {
      await navigator.clipboard.writeText(this.boardFen());
      this.copied.set(true);
    } catch {
      this.message.set('The FEN could not be copied.');
    }
  }

  // ---------------------------------------------------------------- keeping the moves

  /** The colour at the bottom of the board, whose Repertoire the moves go into. */
  protected readonly repertoireSide = computed(() => this.orientation());

  protected addToRepertoire() {
    const moves = this.session.path();
    const side = this.repertoireSide();
    if (!this.fromStart() || !moves.length) return;
    this.api.addRepertoireLine(side, null, moves).subscribe({
      next: () => this.message.set(`Added to your ${side === 'white' ? 'White' : 'Black'} Repertoire.`),
      error: (e) => this.message.set(problemMessage(e)),
    });
  }

  /** New Game, with the board's moves (Variations included) to add once it is created. */
  protected saveAsGame() {
    if (!this.fromStart() || !this.tree().nodes.length) return;
    this.router.navigate(['/games/new'], { state: { lines: allLines(this.tree()) } });
  }
}
