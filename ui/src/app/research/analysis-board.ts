import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Chess, validateFen } from 'chess.js';
import { AnalysisLine, Api, BoardMove, MoveNode, MoveTreeView, PositionGame } from '../api/api';
import { INITIAL_FEN, openGameAt } from '../shared/chess';
import { Board } from '../review/board';
import { Scoresheet } from '../review/scoresheet';
import { MaterialBalance } from '../review/material-balance';
import { TreeAction } from '../review/tree-session';
import { BoardWorkspace } from '../review/board-workspace';
import { EnginePanel } from '../engine/engine-panel';
import { EngineSession } from '../engine/engine-session';
import { EvalBar } from '../engine/eval-bar';
import { PlayControls } from '../engine/engine-game';
import { Icon } from '../shared/icon';
import { OpeningTreePanel } from './opening-tree';
import { TablebasePanel } from './tablebase-panel';
import { PositionEditor } from './position-editor';
import { EMPTY_TREE, allLines, localPort } from './local-tree';
import { TPipe, t } from '../shared/i18n';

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
  if (!check.ok) return check.error ?? t('That is not a position.');
  try {
    new Chess(fen);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : t('That is not a position.');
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
 * position the moves can become a Game.
 */
@Component({
  selector: 'app-analysis-board',
  imports: [TPipe, Board, Scoresheet, MaterialBalance, EnginePanel, EvalBar, PlayControls, OpeningTreePanel, TablebasePanel, PositionEditor, Icon],
  providers: [EngineSession],
  templateUrl: './analysis-board.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class AnalysisBoard {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly engine = inject(EngineSession);

  private readonly boardView = viewChild(Board);
  private readonly setupDialog = viewChild<ElementRef<HTMLDialogElement>>('setupDialog');

  /** The board and its moves: exploring, Variations, the Engine and playing against it. */
  protected readonly board = new BoardWorkspace<MoveTreeView>(this.api, this.engine, () => this.boardView()?.reset());
  protected readonly session = this.board.session;
  protected readonly fromStart = this.board.fromStart;
  protected readonly tree = computed(() => this.session.tree() ?? EMPTY_TREE);
  protected readonly orientation = computed<'white' | 'black'>(() => (this.board.flipped() ? 'black' : 'white'));
  protected readonly current = this.board.current;
  protected readonly explore = this.board.explore;
  protected readonly boardFen = this.board.fen;
  protected readonly lastMove = this.board.lastMove;
  protected readonly message = signal('');
  protected readonly copied = signal(false);

  constructor() {
    const saved = loadSaved();
    if (saved) {
      this.board.flipped.set(saved.flipped);
      this.show(saved.startFen, saved.tree, saved.currentId);
    } else this.show(INITIAL_FEN, EMPTY_TREE, null);

    // Everything on the board is kept, so leaving the tab (or the app) and coming back finds it again.
    effect(() => {
      const board: SavedBoard = { startFen: this.board.startFen(), tree: this.tree(), currentId: this.session.currentId(), flipped: this.board.flipped() };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
      } catch {
        // storage full or blocked: the board still works, it just isn't kept
      }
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
    this.board.load(tree, localPort(() => this.tree(), () => this.board.startFen()), 'start', startFen);
    if (currentId !== null && tree.nodes.some((n) => n.id === currentId)) this.session.goTo(currentId);
  }

  // ---------------------------------------------------------------- board

  protected onKey(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable], dialog')) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (this.board.handleKey(event.key)) event.preventDefault();
  }

  protected onTreeAction({ action, node }: { action: TreeAction; node: MoveNode }) {
    this.session.treeAction(action, node);
  }

  /** A move from the Opening Tree or the Tablebase goes onto the board like a move played there. */
  protected onPanelMove(move: BoardMove) {
    this.board.playLine([move.uci]);
  }

  /** An Engine line clicked: added at the board position (a Variation if a move is there already). */
  protected onPlayLine(line: AnalysisLine) {
    this.board.playLine(line.uci);
  }

  protected onOpenAtPosition(entry: PositionGame) {
    openGameAt(this.router, entry.game.id, entry.ply);
  }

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
    else this.setupError.set(t('Not a FEN: {0}', check.error ?? ''));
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
      this.message.set(t('The FEN could not be copied.'));
    }
  }

  // ---------------------------------------------------------------- keeping the moves

  /** New Game, with the board's moves (Variations included) to add once it is created. */
  protected saveAsGame() {
    if (!this.fromStart() || !this.tree().nodes.length) return;
    this.router.navigate(['/games/new'], { state: { lines: allLines(this.tree()) } });
  }
}
