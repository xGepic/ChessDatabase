import { Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AnalysisLine, Api, BoardMove, Game, MoveNode, PositionGame, eloLabel, resultLabel } from '../api/api';
import { openGameAt } from '../shared/chess';
import { PlayControls } from '../engine/engine-game';
import { AnalysisQueueService } from '../engine/analysis-queue';
import { AssessmentCard } from '../engine/assessment-card';
import { GameAnalysis } from '../engine/game-analysis';
import { OpeningTreePanel } from '../research/opening-tree';
import { TablebasePanel } from '../research/tablebase-panel';
import { EnginePanel } from '../engine/engine-panel';
import { EngineSession } from '../engine/engine-session';
import { BarEvaluation, EvalBar } from '../engine/eval-bar';
import { Board, BoardBadge } from './board';
import { ExportTools } from './export-tools';
import { AnnotationCard } from './annotation-card';
import { GameDetailsCard } from './game-details';
import { Scoresheet } from './scoresheet';
import { MaterialBalance } from './material-balance';
import { Icon } from '../shared/icon';
import { TreeAction } from './tree-session';
import { GameStore } from './game-store';
import { BoardWorkspace } from './board-workspace';
import { LoadPgn } from './load-pgn';
import { dateLabel } from '../shared/dates';
import { PlayerTitle, titleOn } from '../shared/player-title';
import { TPipe, t } from '../shared/i18n';

type SideTab = 'analysis' | 'tree' | 'details';

/** The Game view: board, scoresheet and details. */
@Component({
  selector: 'app-game-review',
  imports: [TPipe, PlayerTitle, Board, Scoresheet, AnnotationCard, GameDetailsCard, EnginePanel, EvalBar, AssessmentCard, OpeningTreePanel, TablebasePanel, ExportTools, MaterialBalance, Icon, RouterLink, LoadPgn, PlayControls],
  providers: [EngineSession],
  templateUrl: './game-review.html',
  host: { '(document:keydown)': 'onKey($event)', '(document:click)': 'closeExportMenu($event)' },
})
export class GameReview {
  protected readonly titleOn = titleOn;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly engine = inject(EngineSession);
  protected readonly queue = inject(AnalysisQueueService);

  /** Route parameter. */
  readonly id = input.required<string>();
  /** Query parameter: open the Game at this main-line ply (0 = the start) instead of its end. */
  readonly ply = input<string | undefined>();

  /** The board and the Game's moves under it: the shown move, exploring, edits, the Engine and playing against it. */
  protected readonly board = new BoardWorkspace<Game>(this.api, this.engine, () => this.boardView()?.reset());
  private readonly session = this.board.session;
  /** The Game and every change to it, in order. */
  protected readonly store = new GameStore(this.api, this.session, (game, port, at) => this.board.load(game, port, at, game.startFen));
  protected readonly game = this.session.tree;
  /** The move the board shows the position after; null is the starting position. */
  protected readonly currentId = this.board.currentId;
  protected readonly error = this.session.error;
  /** The tools beside the scoresheet, one at a time. */
  protected readonly sideTabs: { id: SideTab; label: string }[] = [
    { id: 'analysis', label: t('Game Analysis') },
    { id: 'tree', label: t('Opening Tree') },
    { id: 'details', label: t('Details') },
  ];
  protected readonly sideTab = signal<SideTab>('analysis');
  protected readonly eloLabel = eloLabel;
  protected readonly resultLabel = resultLabel;

  private readonly boardView = viewChild(Board);
  private readonly exportMenu = viewChild<ElementRef<HTMLDetailsElement>>('exportMenu');

  /** The Export menu closes on a click outside it, and on Escape. */
  protected closeExportMenu(event: Event) {
    const menu = this.exportMenu()?.nativeElement;
    if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
  }

  /** Game Analysis of this Game: its Engine Assessment, Copy, and whose moves are marked. */
  protected readonly analysis = new GameAnalysis(
    {
      getAssessment: (id) => this.api.getAssessment(id),
      analyseGame: (id, seconds) => this.api.analyseGame(id, seconds),
      copyAssessedMove: (id, ply) => this.store.copyAssessedMove(id, ply),
    },
    () => this.game(),
    { queued: (status) => this.queue.set(status) },
  );
  /** Move Classifications by move, for the scoresheet: only those of the side shown. */
  protected readonly marks = this.analysis.marks;

  /** The Classification of the move on the board, shown on its square (not while exploring). */
  protected readonly badge = computed<BoardBadge | null>(() => {
    const id = this.currentId();
    const last = this.lastMove();
    if (id === null || !last || this.explore().length) return null;
    const mark = this.marks().get(id);
    return mark ? { square: last.slice(2, 4), mark } : null;
  });

  protected readonly current = this.board.current;
  /** Event and Round as far as known, each kept whole; the date has a line of its own under them. */
  protected readonly eventLine = computed(() => {
    const g = this.game();
    const parts = g ? [g.event?.name, g.round ? `Round ${g.round}` : null].filter((x): x is string => !!x) : [];
    return parts.length ? parts : null;
  });
  protected readonly dateText = computed(() => dateLabel(this.game()?.date) || null);
  /** Moves shown on from the Game's position without saving them (Opening Tree, board). */
  protected readonly explore = this.board.explore;
  /** The position on the board: the Game's, or the end of the exploration. */
  protected readonly fen = this.board.fen;
  protected readonly lastMove = this.board.lastMove;
  /** The Owner's colour at the bottom, unless flipped. */
  protected readonly orientation = computed<'white' | 'black'>(() => {
    const owner = this.game()?.ownerColour ?? 'white';
    return this.board.flipped() ? (owner === 'white' ? 'black' : 'white') : owner;
  });

  /**
   * What the evaluation bar shows: the running Engine's best line, or with the Engine off, Game Analysis's
   * stored evaluation of the main-line position on the board (none off the analysed main line).
   */
  protected readonly barEvaluation = computed<BarEvaluation | null>(() => {
    if (this.engine.on()) return this.board.engineLine();
    return this.explore().length ? null : this.analysis.evaluationAfter(this.currentId());
  });

  constructor() {
    this.queue.watch();
    this.queue.finished.pipe(takeUntilDestroyed()).subscribe((event) => this.analysis.finished(event));

    effect(() => {
      const id = Number(this.id());
      this.ply(); // opening the same Game at another position reloads it there
      this.api.getGame(id).subscribe({
        next: (game) => {
          this.store.load(game, this.startAt());
          this.analysis.load(game.id);
        },
        error: () => this.router.navigate(['/games']),
      });
    });
  }

  // ---------------------------------------------------------------- Game Analysis

  /** From the evaluation graph or the list of classified moves. */
  protected onGoToPly(ply: number) {
    const nodeId = this.analysis.nodeAt(ply);
    if (nodeId !== undefined) this.board.goTo(nodeId);
  }

  // ---------------------------------------------------------------- navigation

  protected onKey(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable]')) return;
    if (event.key === 'Escape') {
      const menu = this.exportMenu()?.nativeElement;
      if (menu) menu.open = false;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    if (this.board.handleKey(event.key)) event.preventDefault();
  }

  /** Where a Game opens: the main-line move at the requested ply, otherwise the end of the main line. */
  private startAt(): number | 'end' {
    const ply = Number(this.ply());
    return this.ply() === undefined || !Number.isInteger(ply) || ply < 0 ? 'end' : ply;
  }

  /** Opens a Game from the Opening Tree at the position it shares with the board. */
  protected onOpenAtPosition(entry: PositionGame) {
    openGameAt(this.router, entry.game.id, entry.ply);
  }

  /**
   * A move clicked in the Opening Tree: if the Game has it here, step into it; otherwise show
   * it on the board without saving (exploring).
   */
  protected onTreeMove(move: BoardMove) {
    this.board.treeMove({ uci: move.uci, san: move.san, fen: move.fen });
  }

  // ---------------------------------------------------------------- playing against the Engine

  /** A game against the Engine from the board position. Its moves are explored: "Add to Game" keeps them. */
  protected readonly play = this.board.play;

  /** Opens the form: the Owner's own colour, and the strength nearest the Opponent's Elo in this Game. */
  protected openPlaySetup() {
    const game = this.game();
    if (!game) return;
    this.board.openPlaySetup(game.ownerColour, game.opponentElo);
  }

  // ---------------------------------------------------------------- editing

  /**
   * Adds the Engine line at the board position (as a Variation if a move is recorded there) and
   * steps into it. While exploring, the explored moves are added first.
   */
  protected onPlayLine(line: AnalysisLine) {
    this.board.playLine(line.uci);
  }

  protected onTreeAction({ action, node }: { action: TreeAction; node: MoveNode }) {
    this.session.treeAction(action, node);
  }

  protected onDelete() {
    const game = this.game();
    if (!game) return;
    this.api.deleteGame(game.id).subscribe(() => this.router.navigate(['/games']));
  }
}
