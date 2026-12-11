import { HttpErrorResponse } from '@angular/common/http';
import { computed, signal } from '@angular/core';
import { AnalysisFinished, AnalysisQueue, AssessedMove, AssessedPosition, Classification, EngineAssessment, Game, OwnerColour, problemMessage } from '../api/api';
import { t } from '../shared/i18n';

/** Whose inaccuracies, mistakes and blunders are listed and marked: the Owner's own, or the Opponent's. */
export type MistakeSide = 'mine' | 'opponent';

/** Which kind of classified move is listed and marked: all of them, or only one kind. */
export type KindFilter = Classification | 'all';

/** Whether the move at this ply (1 = White's first move) was played by the given side. */
export function playedBy(ply: number, side: MistakeSide, ownerColour: OwnerColour): boolean {
  const white = ply % 2 === 1;
  return (white === (ownerColour === 'white')) === (side === 'mine');
}

/** A great move: the Engine has nothing better to show. */
export function isGoodMove(c: Classification | null | undefined): boolean {
  return c === 'great';
}

/** What Game Analysis needs from the backend (the Api, or a fake in tests). */
export interface GameAnalysisPort {
  getAssessment(gameId: number): { subscribe(o: { next: (a: EngineAssessment) => void; error: (e: HttpErrorResponse) => void }): unknown };
  analyseGame(gameId: number, secondsPerMove?: number): { subscribe(o: { next: (s: AnalysisQueue) => void; error: (e: unknown) => void }): unknown };
  /** Copies a move into the Game; whoever answers also shows the changed Game. */
  copyAssessedMove(gameId: number, ply: number): { subscribe(o: { next: (r: { copied: number; game: Game }) => void; error: (e: unknown) => void }): unknown };
}

export interface GameAnalysisHooks {
  /** A queue status to show, as the backend answered when an analysis was asked for. */
  queued(status: AnalysisQueue): void;
}

/**
 * Game Analysis of the Game on screen (ADR 0003: kept apart from the Owner's Annotations): its
 * Engine Assessment, starting an analysis, Copy, and whose moves are marked. Everything the Game
 * view and the Assessment card show about it is read from here, matched to the Game's moves by
 * node id; moves after a change to the main line have no node and are not marked.
 */
export class GameAnalysis {
  readonly assessment = signal<EngineAssessment | null>(null);
  readonly error = signal('');
  readonly copyMessage = signal('');
  /** Whose classified moves are listed and marked: the Owner's own unless switched. */
  readonly side = signal<MistakeSide>('mine');
  /** Which kind of classified move is listed and marked: every kind unless narrowed. */
  readonly kind = signal<KindFilter>('all');

  constructor(
    private readonly port: GameAnalysisPort,
    /** The Game on screen: its id and the Owner's colour in it. */
    private readonly game: () => { id: number; ownerColour: OwnerColour } | null,
    private readonly hooks: GameAnalysisHooks,
  ) {}

  /** The Game on screen, or null while none is loaded. */
  readonly gameId = computed(() => this.game()?.id ?? null);
  /** The Owner's colour in the Game. */
  readonly ownerColour = computed(() => this.game()?.ownerColour ?? 'white');

  /** Every analysed move, with the Classification kept only for the side and kind shown. */
  readonly shownMoves = computed<AssessedMove[]>(() =>
    (this.assessment()?.moves ?? []).map((m) => (m.classification && !this.isShown(m, this.side(), this.kind()) ? { ...m, classification: null } : m)),
  );
  /** The classified moves of the side and kind shown. */
  readonly classified = computed(() => this.shownMoves().filter((m) => m.classification));
  /** How many classified moves each side has, of the kind shown, for the side switch. */
  readonly counts = computed(() => ({
    mine: this.countOf('mine', this.kind()),
    opponent: this.countOf('opponent', this.kind()),
  }));
  /** How many classified moves of each kind the side shown has, for the kind switch. */
  readonly kindCounts = computed<Record<KindFilter, number>>(() => {
    const side = this.side();
    return {
      all: this.countOf(side, 'all'),
      great: this.countOf(side, 'great'),
      inaccuracy: this.countOf(side, 'inaccuracy'),
      mistake: this.countOf(side, 'mistake'),
      blunder: this.countOf(side, 'blunder'),
    };
  });
  /** Move Classifications by node id, for the scoresheet and the board: only those of the side shown. */
  readonly marks = computed(
    () => new Map(this.classified().filter((m) => m.nodeId !== null).map((m) => [m.nodeId!, m.classification as Classification])),
  );

  private isShown(m: AssessedMove, side: MistakeSide, kind: KindFilter): boolean {
    return playedBy(m.ply, side, this.ownerColour()) && (kind === 'all' || m.classification === kind);
  }

  private countOf(side: MistakeSide, kind: KindFilter): number {
    return (this.assessment()?.moves ?? []).filter((m) => m.classification && this.isShown(m, side, kind)).length;
  }

  /** The ply of a move of the Game (0 for the starting position), or null when it is not on the analysed main line. */
  plyOf(nodeId: number | null): number | null {
    if (nodeId === null) return 0;
    return this.assessment()?.moves.find((m) => m.nodeId === nodeId)?.ply ?? null;
  }

  /** The move of the Game at an analysed ply: null for the start, undefined when the Game no longer has it. */
  nodeAt(ply: number): number | null | undefined {
    if (ply === 0) return null;
    return this.assessment()?.moves[ply - 1]?.nodeId ?? undefined;
  }

  /** The stored evaluation of the position after a move of the Game, or null off the analysed main line. */
  evaluationAfter(nodeId: number | null): AssessedPosition | null {
    const ply = this.plyOf(nodeId);
    return ply === null ? null : (this.assessment()?.positions[ply] ?? null);
  }

  /** Loads the Game's Engine Assessment (none: null). */
  load(gameId: number) {
    this.port.getAssessment(gameId).subscribe({
      next: (a) => {
        if (this.game()?.id === gameId) this.assessment.set(a);
      },
      error: (e) => {
        if (e.status === 404 && this.game()?.id === gameId) this.assessment.set(null);
      },
    });
  }

  /** The analysis queue finished a Game: this one's assessment is reloaded, or its error shown. */
  finished(event: AnalysisFinished) {
    if (event.gameId !== this.game()?.id) return;
    this.error.set(event.error ?? '');
    if (!event.error) this.load(event.gameId);
  }

  /** Queues Game Analysis of the Game. */
  analyse(secondsPerMove?: number) {
    const game = this.game();
    if (!game) return;
    this.error.set('');
    this.port.analyseGame(game.id, secondsPerMove).subscribe({
      next: (status) => this.hooks.queued(status),
      error: (e) => this.error.set(problemMessage(e)),
    });
  }

  /** Copies one classified move into the Game (ADR 0003: only ever on the Owner's request). */
  copy(ply: number) {
    const game = this.game();
    if (!game) return;
    this.port.copyAssessedMove(game.id, ply).subscribe({
      next: ({ copied }) => this.copyMessage.set(t(copied ? 'Copied into the Game.' : 'Already in the Game.')),
      error: (e) => this.copyMessage.set(problemMessage(e)),
    });
  }
}
