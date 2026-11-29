import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { ANALYSIS_SECONDS, AnalysisQueue, Api, Classification, EngineAssessment, MistakeSide, OwnerColour, isGoodMove, playedBy } from '../api/api';
import { EvalGraph } from './eval-graph';
import { numberedLine } from './scores';

/**
 * The Engine Assessment of the Game (ADR 0003: separate from the Owner's Annotations): Accuracy,
 * the evaluation graph and the classified moves with the Engine's move. Starts Game Analysis and
 * shows its progress.
 */
@Component({
  selector: 'app-assessment-card',
  imports: [EvalGraph, DatePipe, DecimalPipe],
  template: `
    <section class="card assessment-card" aria-label="Game Analysis" data-testid="assessment-card">
      <header class="card-head"><h2>Game Analysis</h2></header>

      @if (running(); as r) {
        <div class="analysis-progress" data-testid="analysis-progress">
          <span>Analysing… {{ r.done }} of {{ r.total || '?' }} positions</span>
          <progress [value]="r.done" [max]="r.total || 1"></progress>
        </div>
      } @else if (waiting()) {
        <p class="assessment-note" data-testid="analysis-waiting">Waiting in the analysis queue.</p>
      }
      @if (error()) { <p class="assessment-note error" role="alert" data-testid="analysis-error">{{ error() }}</p> }

      @if (assessment(); as a) {
        <table class="game-summary" data-testid="game-summary">
          <thead>
            <tr>
              <th scope="col"><span class="visually-hidden">Players</span></th>
              <th scope="col" class="summary-player" [class.owner]="ownerColour() === 'white'" data-testid="summary-white">
                <span class="colour-dot"></span><span class="summary-name">{{ whiteName() }}</span></th>
              <th scope="col"><span class="visually-hidden">Symbol</span></th>
              <th scope="col" class="summary-player" [class.owner]="ownerColour() === 'black'" data-testid="summary-black">
                <span class="colour-dot black"></span><span class="summary-name">{{ blackName() }}</span></th>
            </tr>
          </thead>
          <tbody>
            <tr class="summary-accuracy" data-testid="accuracy">
              <th scope="row">Accuracy</th>
              <td><strong class="accuracy-box white" data-testid="accuracy-white">{{ a.whiteAccuracy === null ? '–' : (a.whiteAccuracy | number: '1.1-1') }}<small>{{ a.whiteAccuracy === null ? '' : '%' }}</small></strong></td>
              <td></td>
              <td><strong class="accuracy-box black" data-testid="accuracy-black">{{ a.blackAccuracy === null ? '–' : (a.blackAccuracy | number: '1.1-1') }}<small>{{ a.blackAccuracy === null ? '' : '%' }}</small></strong></td>
            </tr>
            @for (row of summary(); track row.kind; let first = $first) {
              <tr class="summary-row" [class.first]="first" [attr.data-mark]="row.kind" [attr.data-testid]="'summary-' + row.kind">
                <th scope="row">{{ row.label }}</th>
                <td class="mono summary-count" [class.zero]="!row.white" data-testid="count-white">{{ row.white }}</td>
                <td><span class="summary-badge" [attr.data-mark]="row.kind" aria-hidden="true">{{ row.symbol }}</span></td>
                <td class="mono summary-count" [class.zero]="!row.black" data-testid="count-black">{{ row.black }}</td>
              </tr>
            }
          </tbody>
        </table>
        <app-eval-graph [positions]="a.positions" [moves]="shownMoves()" [currentPly]="currentPly()" (select)="goToPly.emit($event)" />

        <div class="segmented mistake-side" role="radiogroup" aria-label="Whose moves">
          <button type="button" role="radio" data-testid="side-mine" [attr.aria-checked]="side() === 'mine'" [class.on]="side() === 'mine'"
                  (click)="sideChange.emit('mine')">My moves ({{ counts().mine }})</button>
          <button type="button" role="radio" data-testid="side-opponent" [attr.aria-checked]="side() === 'opponent'" [class.on]="side() === 'opponent'"
                  (click)="sideChange.emit('opponent')">Opponent's moves ({{ counts().opponent }})</button>
        </div>

        @if (classified().length) {
          <ul class="classified" data-testid="classified-moves">
            @for (m of classified(); track m.ply) {
              <li class="classified-row">
                <button type="button" class="classified-move" [class.current]="m.nodeId !== null && m.nodeId === currentId()"
                        [attr.data-mark]="m.classification" data-testid="classified-move" [disabled]="m.nodeId === null"
                        (click)="goToPly.emit(m.ply)">
                  <span class="mark-dot"></span>
                  <span class="mono">{{ numberedLine(m.ply, [m.san]) }}</span>
                  <span class="classified-kind">{{ kindLabel(m.classification!) }}</span>
                  @if (m.bestSan && !isGoodMove(m.classification)) { <span class="classified-best">best <span class="mono" data-testid="best-move">{{ numberedLine(m.ply, [m.bestSan]) }}</span></span> }
                </button>
                <button type="button" class="copy-move" data-testid="copy-move" [disabled]="m.nodeId === null"
                        [attr.aria-label]="'Copy ' + numberedLine(m.ply, [m.san]) + ' into the Game'"
                        [title]="isGoodMove(m.classification) ? 'Copy into the Game: the symbol' : 'Copy into the Game: the symbol and the Engine line as a Variation'"
                        (click)="copy.emit(m.ply)">Copy</button>
              </li>
            }
          </ul>
        } @else {
          <p class="assessment-note" data-testid="no-classified">{{ side() === 'mine' ? 'You made' : 'Your Opponent made' }} no inaccuracies, mistakes or blunders.</p>
        }
        @if (selected(); as m) {
          @if (!isGoodMove(m.classification)) {
          <div class="best-line" data-testid="best-line">
            <p>Instead of <span class="mono">{{ numberedLine(m.ply, [m.san]) }}</span>, the Engine plays <span class="mono">{{ numberedLine(m.ply, m.bestLineSan) }}</span></p>
          </div>
          }
        }
        @if (copyMessage()) {
          <p class="assessment-note" role="status" data-testid="copy-status">{{ copyMessage() }}</p>
        }
        @if (a.stale) {
          <p class="assessment-note warn" data-testid="assessment-stale">The moves have changed since this analysis. Analyse again to bring it up to date.</p>
        }
        <p class="assessment-meta" data-testid="assessment-meta">
          {{ a.engineName }} · {{ a.secondsPerMove }} s per position · {{ a.threads }} {{ a.threads === 1 ? 'thread' : 'threads' }} · {{ a.hashMb }} MB hash ·
          {{ a.analysedAt | date: 'mediumDate' }}
        </p>
      } @else if (!running() && !waiting()) {
        <p class="assessment-note">The Engine goes through every move of the main line and marks inaccuracies, mistakes and blunders,
          and great and brilliant moves.
          Your own Annotations stay untouched.</p>
      }

      @if (!running() && !waiting()) {
        <form class="analysis-start" (submit)="$event.preventDefault(); start(secondsInput.value)">
          <label for="analysis-seconds">Time per position</label>
          <input #secondsInput id="analysis-seconds" class="elo" type="number" [min]="seconds.min" [max]="seconds.max" step="0.1"
                 [value]="defaultSeconds()" /> s
          <button type="submit" class="primary" data-testid="analyse-game">{{ assessment() ? 'Analyse again' : 'Analyse Game' }}</button>
        </form>
      }
    </section>
  `,
})
export class AssessmentCard {
  private readonly api = inject(Api);

  readonly gameId = input.required<number>();
  readonly assessment = input<EngineAssessment | null>(null);
  readonly queue = input.required<AnalysisQueue>();
  readonly error = input('');
  readonly ownerColour = input<OwnerColour>('white');
  readonly whiteName = input('White');
  readonly blackName = input('Black');
  /** The move on the board. */
  readonly currentId = input<number | null>(null);
  readonly analyse = output<number | undefined>();
  readonly goToPly = output<number>();
  /** Copy one classified move (by ply) into the Game. */
  readonly copy = output<number>();
  /** The outcome of the last copy. */
  readonly copyMessage = input('');
  /** Whose classified moves are listed and marked. */
  readonly side = input<MistakeSide>('mine');
  readonly sideChange = output<MistakeSide>();

  protected readonly defaultSeconds = signal(2);
  protected readonly seconds = ANALYSIS_SECONDS;
  protected readonly numberedLine = numberedLine;
  protected readonly isGoodMove = isGoodMove;

  protected kindLabel(c: Classification): string {
    return c === 'great' ? 'great move' : c === 'brilliant' ? 'brilliant move' : c;
  }

  constructor() {
    // The default time is the one set for Game Analysis in Settings.
    this.api.getEngine().subscribe((engine) => this.defaultSeconds.set(engine.analysisSecondsPerMove));
  }

  protected readonly running = computed(() => {
    const r = this.queue().running;
    return r && r.gameId === this.gameId() ? r : null;
  });
  protected readonly waiting = computed(() => this.queue().queued.includes(this.gameId()));
  /** Every move, with the Classification kept only for the side shown (the graph marks those). */
  protected readonly shownMoves = computed(() =>
    (this.assessment()?.moves ?? []).map((m) =>
      m.classification && !playedBy(m.ply, this.side(), this.ownerColour()) ? { ...m, classification: null } : m,
    ),
  );
  protected readonly classified = computed(() => this.shownMoves().filter((m) => m.classification));
  protected readonly counts = computed(() => {
    const moves = (this.assessment()?.moves ?? []).filter((m) => m.classification);
    return {
      mine: moves.filter((m) => playedBy(m.ply, 'mine', this.ownerColour())).length,
      opponent: moves.filter((m) => playedBy(m.ply, 'opponent', this.ownerColour())).length,
    };
  });
  /**
   * The Game at a glance, for both sides at once (the switch doesn't apply): how many moves of each
   * kind. "Best" is the Engine's own move, when it wasn't great or brilliant.
   */
  protected readonly summary = computed(() => {
    const moves = this.assessment()?.moves ?? [];
    const kinds: { kind: Classification | 'best'; label: string; symbol: string }[] = [
      { kind: 'brilliant', label: 'Brilliant', symbol: '!!' },
      { kind: 'great', label: 'Great', symbol: '!' },
      { kind: 'best', label: 'Best', symbol: '★' },
      { kind: 'inaccuracy', label: 'Inaccuracy', symbol: '?!' },
      { kind: 'mistake', label: 'Mistake', symbol: '?' },
      { kind: 'blunder', label: 'Blunder', symbol: '??' },
    ];
    const kindOf = (m: (typeof moves)[number]) =>
      m.classification ?? (m.bestSan !== null && m.bestSan === m.san ? 'best' : null);
    return kinds.map((k) => ({
      ...k,
      white: moves.filter((m) => m.ply % 2 === 1 && kindOf(m) === k.kind).length,
      black: moves.filter((m) => m.ply % 2 === 0 && kindOf(m) === k.kind).length,
    }));
  });

  protected readonly currentPly = computed(() => {
    const id = this.currentId();
    if (id === null) return 0;
    return this.assessment()?.moves.find((m) => m.nodeId === id)?.ply ?? null;
  });
  /** The classified move on the board, if any. */
  protected readonly selected = computed(() => {
    const id = this.currentId();
    return this.classified().find((m) => m.nodeId !== null && m.nodeId === id) ?? null;
  });

  protected start(seconds: string) {
    const value = Number(seconds);
    this.analyse.emit(value > 0 ? value : undefined);
  }
}
