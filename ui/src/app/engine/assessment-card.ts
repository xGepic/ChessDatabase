import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { ANALYSIS_SECONDS, AnalysisQueue, Api, AssessmentRules, Classification } from '../api/api';
import { GameAnalysis, KindFilter, MistakeSide, isGoodMove } from './game-analysis';
import { EvalGraph } from './eval-graph';
import { numberedLine } from './scores';
import { TPipe, t } from '../shared/i18n';

type Kind = { kind: Classification | 'best'; label: string; symbol: string; meaning: string };

/** The kinds of move the summary counts, with what each means (the thresholds come from the backend, in percentage points). */
function kindsFor(rules: AssessmentRules): Kind[] {
  return [
    { kind: 'great', label: t('Great'), symbol: '!',
      meaning: t("The only good move: the Engine's, where every other move would have been at least a mistake. Recaptures, checkmates and forced moves don't count.") },
    { kind: 'best', label: t('Best'), symbol: '★', meaning: t("The Engine's own move.") },
    { kind: 'inaccuracy', label: t('Inaccuracy'), symbol: '?!', meaning: t('Gave away {0} to {1} percentage points of winning chance.', rules.inaccuracyFrom, rules.mistakeFrom) },
    { kind: 'mistake', label: t('Mistake'), symbol: '?', meaning: t('Gave away {0} to {1} percentage points of winning chance.', rules.mistakeFrom, rules.blunderFrom) },
    { kind: 'blunder', label: t('Blunder'), symbol: '??', meaning: t('Gave away {0} percentage points of winning chance or more.', rules.blunderFrom) },
  ];
}

/**
 * The Engine Assessment of the Game (ADR 0003: separate from the Owner's Annotations): Accuracy,
 * the evaluation graph and the classified moves with the Engine's move. Starts Game Analysis and
 * shows its progress.
 */
@Component({
  selector: 'app-assessment-card',
  imports: [TPipe, EvalGraph, DatePipe, DecimalPipe],
  template: `
    <section class="card assessment-card" [attr.aria-label]="'Game Analysis' | t" data-testid="assessment-card">
      <header class="card-head"><h2>{{ 'Game Analysis' | t }}</h2></header>

      @if (running(); as r) {
        <div class="analysis-progress" data-testid="analysis-progress">
          <span>{{ 'Analysing… {0} of {1} positions' | t: r.done : (r.total || '?') }}</span>
          <progress [value]="r.done" [max]="r.total || 1"></progress>
        </div>
      } @else if (waiting()) {
        <p class="assessment-note" data-testid="analysis-waiting">{{ 'Waiting in the analysis queue.' | t }}</p>
      }
      @if (analysis().error()) { <p class="assessment-note error" role="alert" data-testid="analysis-error">{{ analysis().error() }}</p> }

      @if (analysis().assessment(); as a) {
        <table class="game-summary" data-testid="game-summary">
          <thead>
            <tr>
              <th scope="col"><span class="visually-hidden">{{ 'Players' | t }}</span></th>
              <th scope="col" class="summary-player" [class.owner]="analysis().ownerColour() === 'white'" data-testid="summary-white">
                <span class="colour-dot"></span><span class="summary-name">{{ whiteName() }}</span></th>
              <th scope="col"><span class="visually-hidden">{{ 'Symbol' | t }}</span></th>
              <th scope="col" class="summary-player" [class.owner]="analysis().ownerColour() === 'black'" data-testid="summary-black">
                <span class="colour-dot black"></span><span class="summary-name">{{ blackName() }}</span></th>
            </tr>
          </thead>
          <tbody>
            <tr class="summary-accuracy" data-testid="accuracy">
              <th scope="row">{{ 'Accuracy' | t }}</th>
              <td><strong class="accuracy-box white" data-testid="accuracy-white">{{ a.whiteAccuracy === null ? '–' : (a.whiteAccuracy | number: '1.1-1') }}<small>{{ a.whiteAccuracy === null ? '' : '%' }}</small></strong></td>
              <td></td>
              <td><strong class="accuracy-box black" data-testid="accuracy-black">{{ a.blackAccuracy === null ? '–' : (a.blackAccuracy | number: '1.1-1') }}<small>{{ a.blackAccuracy === null ? '' : '%' }}</small></strong></td>
            </tr>
            @if (a.gameRating; as r) {
              <tr class="summary-rating" data-testid="game-rating"
                  [title]="'Estimated from Accuracy, calibrated on {0} rated sides of your analysed Games; typically within ±{1}' | t: r.sides : r.margin">
                <th scope="row">{{ 'Played like' | t }}</th>
                <td class="mono" data-testid="game-rating-white">{{ r.white ?? '–' }}</td>
                <td class="summary-margin mono">±{{ r.margin }}</td>
                <td class="mono" data-testid="game-rating-black">{{ r.black ?? '–' }}</td>
              </tr>
            }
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
        <details class="marks-help" data-testid="marks-help">
          <summary>{{ 'What the marks mean' | t }}</summary>
          <dl>
            @for (k of kinds(); track k.kind) {
              <div [attr.data-mark]="k.kind">
                <dt><span class="summary-badge" [attr.data-mark]="k.kind" aria-hidden="true">{{ k.symbol }}</span>{{ k.label }}</dt>
                <dd>{{ k.meaning }}</dd>
              </div>
            }
          </dl>
          <p>{{ "Winning chance is the Engine's evaluation turned into a 0–100% chance of winning (Lichess's formula). A pawn matters less in a position that is already won or lost, so a wild move there isn't called a blunder. Book moves (known opening theory) are never marked." | t }}</p>
          <p>{{ "Accuracy is how close a player's moves stayed to the Engine's over the whole Game, 100% being only Engine moves (Lichess's method)." | t }}</p>
          <p>{{ '"Played like" turns Accuracy into an Elo. There is no reliable general formula for that, so it is calibrated on your own Collection: each analysed Game gives two points, each side\\'s Accuracy against its recorded Elo, and a straight line through them gives the estimate. ± is its typical error. It appears once {0} rated, analysed sides are there; a single Game\\'s Accuracy varies a lot, so read it as a rough guide.' | t: a.rules.gameRatingMinSides }}</p>
        </details>
        <app-eval-graph [positions]="a.positions" [moves]="analysis().shownMoves()" [currentPly]="currentPly()" (select)="goToPly.emit($event)" />

        <div class="segmented mistake-side" role="radiogroup" [attr.aria-label]="'Whose moves' | t">
          <button type="button" role="radio" data-testid="side-mine" [attr.aria-checked]="analysis().side() === 'mine'" [class.on]="analysis().side() === 'mine'"
                  (click)="analysis().side.set('mine')">{{ 'My moves ({0})' | t: analysis().counts().mine }}</button>
          <button type="button" role="radio" data-testid="side-opponent" [attr.aria-checked]="analysis().side() === 'opponent'" [class.on]="analysis().side() === 'opponent'"
                  (click)="analysis().side.set('opponent')">{{ "Opponent's moves ({0})" | t: analysis().counts().opponent }}</button>
        </div>
        <div class="segmented mistake-kind" role="radiogroup" [attr.aria-label]="'Which moves' | t">
          @for (k of kindFilters; track k.kind) {
            <button type="button" role="radio" [attr.data-testid]="'kind-' + k.kind" [attr.aria-checked]="analysis().kind() === k.kind" [class.on]="analysis().kind() === k.kind"
                    (click)="analysis().kind.set(k.kind)">{{ k.label }}<span class="segment-count">{{ analysis().kindCounts()[k.kind] }}</span></button>
          }
        </div>

        <div class="classified-area" #listArea data-testid="classified-area" [style.min-height.px]="reservedHeight()">
        @if (analysis().classified().length) {
          <ul class="classified" data-testid="classified-moves">
            @for (m of analysis().classified(); track m.ply) {
              <li class="classified-row">
                <button type="button" class="classified-move" [class.current]="m.nodeId !== null && m.nodeId === currentId()"
                        [attr.data-mark]="m.classification" data-testid="classified-move" [disabled]="m.nodeId === null"
                        (click)="goToPly.emit(m.ply)">
                  <span class="mark-dot"></span>
                  <span class="mono">{{ numberedLine(m.ply, [m.san]) }}</span>
                  <span class="classified-kind">{{ kindLabel(m.classification!) }}</span>
                  @if (m.bestSan && !isGoodMove(m.classification)) { <span class="classified-best">{{ 'best' | t }} <span class="mono" data-testid="best-move">{{ numberedLine(m.ply, [m.bestSan]) }}</span></span> }
                </button>
                <button type="button" class="copy-move" data-testid="copy-move" [disabled]="m.nodeId === null"
                        [attr.aria-label]="'Copy {0} into the Game' | t: numberedLine(m.ply, [m.san])"
                        [title]="(isGoodMove(m.classification) ? 'Copy into the Game: the symbol' : 'Copy into the Game: the symbol and the Engine line as a Variation') | t"
                        (click)="analysis().copy(m.ply)">{{ 'Copy' | t }}</button>
                @if (m.explanation) { <p class="classified-why" data-testid="move-explanation">{{ m.explanation }}</p> }
              </li>
            }
          </ul>
        } @else {
          <p class="assessment-note" data-testid="no-classified">{{ (analysis().side() === 'mine' ? 'You made {0}.' : 'Your Opponent made {0}.') | t: noneOf(analysis().kind()) }}</p>
        }
        </div>
        @if (selected(); as m) {
          @if (!isGoodMove(m.classification)) {
          <div class="best-line" data-testid="best-line">
            <p>{{ 'Instead of' | t }} <span class="mono">{{ numberedLine(m.ply, [m.san]) }}</span>{{ ', the Engine plays' | t }} <span class="mono">{{ numberedLine(m.ply, m.bestLineSan) }}</span></p>
          </div>
          }
        }
        @if (analysis().copyMessage()) {
          <p class="assessment-note" role="status" data-testid="copy-status">{{ analysis().copyMessage() }}</p>
        }
        @if (a.stale) {
          <p class="assessment-note warn" data-testid="assessment-stale">{{ 'The moves have changed since this analysis. Analyse again to bring it up to date.' | t }}</p>
        }
        <p class="assessment-meta" data-testid="assessment-meta">
          {{ a.engineName }} · {{ '{0} s per position' | t: a.secondsPerMove }} · {{ a.threads }} {{ (a.threads === 1 ? 'thread' : 'threads') | t }} · {{ a.hashMb }} MB hash ·
          {{ a.analysedAt | date: 'mediumDate' }}
        </p>
      } @else if (!running() && !waiting()) {
        <p class="assessment-note">{{ 'The Engine goes through every move of the main line and marks inaccuracies, mistakes and blunders, and great moves. Your own Annotations stay untouched.' | t }}</p>
      }

      @if (!running() && !waiting()) {
        <form class="analysis-start" (submit)="$event.preventDefault(); start(secondsInput.value)">
          <label for="analysis-seconds">{{ 'Time per position' | t }}</label>
          <input #secondsInput id="analysis-seconds" class="elo" type="number" [min]="seconds.min" [max]="seconds.max" step="0.1"
                 [value]="defaultSeconds()" /> s
          <button type="submit" class="primary" data-testid="analyse-game">{{ (analysis().assessment() ? 'Analyse again' : 'Analyse Game') | t }}</button>
        </form>
      }
    </section>
  `,
})
export class AssessmentCard {
  private readonly api = inject(Api);
  private readonly injector = inject(Injector);

  readonly analysis = input.required<GameAnalysis>();
  readonly queue = input.required<AnalysisQueue>();
  readonly whiteName = input(t('White'));
  readonly blackName = input(t('Black'));
  /** The move on the board. */
  readonly currentId = input<number | null>(null);
  readonly goToPly = output<number>();

  protected readonly defaultSeconds = signal(2);
  protected readonly seconds = ANALYSIS_SECONDS;
  protected readonly numberedLine = numberedLine;
  protected readonly isGoodMove = isGoodMove;

  protected readonly kinds = computed(() => {
    const rules = this.analysis().assessment()?.rules;
    return rules ? kindsFor(rules) : [];
  });

  /** The kind switch: every classified move, or one kind. */
  protected readonly kindFilters: { kind: KindFilter; label: string }[] = [
    { kind: 'all', label: t('All') },
    { kind: 'great', label: t('Great') },
    { kind: 'inaccuracy', label: t('Inaccuracies') },
    { kind: 'mistake', label: t('Mistakes') },
    { kind: 'blunder', label: t('Blunders') },
  ];

  /** What the side shown made none of, for the empty list. */
  protected noneOf(kind: KindFilter): string {
    return t(kind === 'all' ? 'no inaccuracies, mistakes or blunders' : kind === 'great' ? 'no great moves' : `no ${kind === 'inaccuracy' ? 'inaccuracies' : kind + 's'}`);
  }

  /**
   * The list keeps the height it has with All while one kind is shown, so switching kinds never
   * shortens the page (which would scroll it up). Measured per side, afresh for each assessment.
   */
  private readonly listArea = viewChild<ElementRef<HTMLElement>>('listArea');
  private readonly allHeights = signal<Partial<Record<MistakeSide, number>>>({});
  protected readonly reservedHeight = computed(() =>
    this.analysis().kind() === 'all' ? null : (this.allHeights()[this.analysis().side()] ?? null),
  );

  private measureAll() {
    const area = this.listArea()?.nativeElement;
    const analysis = this.analysis();
    if (!area || analysis.kind() !== 'all') return;
    const side = analysis.side();
    const height = area.offsetHeight;
    if (this.allHeights()[side] !== height) this.allHeights.update((heights) => ({ ...heights, [side]: height }));
  }

  protected kindLabel(c: Classification): string {
    return t(c === 'great' ? 'great move' : c);
  }

  constructor() {
    effect(() => {
      this.analysis().assessment();
      untracked(() => this.allHeights.set({}));
    });
    // Measured after each switch, and whenever the list changes size (an explanation wrapping anew).
    effect(() => {
      this.analysis().kind();
      this.analysis().side();
      afterNextRender(() => this.measureAll(), { injector: this.injector });
    });
    effect((onCleanup) => {
      if (!this.listArea() || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.measureAll());
      observer.observe(this.listArea()!.nativeElement);
      onCleanup(() => observer.disconnect());
    });
    // The default time is the one set for Game Analysis in Settings.
    this.api.getEngine().subscribe((engine) => this.defaultSeconds.set(engine.analysisSecondsPerMove));
  }

  protected readonly running = computed(() => {
    const r = this.queue().running;
    return r && r.gameId === this.analysis().gameId() ? r : null;
  });
  protected readonly waiting = computed(() => {
    const id = this.analysis().gameId();
    return id !== null && this.queue().queued.includes(id);
  });
  /**
   * The Game at a glance, for both sides at once (the switch doesn't apply): how many moves of each
   * kind. "Best" is the Engine's own move, when it wasn't a great one.
   */
  protected readonly summary = computed(() => {
    const moves = this.analysis().assessment()?.moves ?? [];
    const kindOf = (m: (typeof moves)[number]) =>
      m.classification ?? (m.bestSan !== null && m.bestSan === m.san ? 'best' : null);
    return this.kinds().map((k) => ({
      ...k,
      white: moves.filter((m) => m.ply % 2 === 1 && kindOf(m) === k.kind).length,
      black: moves.filter((m) => m.ply % 2 === 0 && kindOf(m) === k.kind).length,
    }));
  });

  protected readonly currentPly = computed(() => this.analysis().plyOf(this.currentId()));
  /** The classified move on the board, if any. */
  protected readonly selected = computed(() => {
    const id = this.currentId();
    return this.analysis().classified().find((m) => m.nodeId !== null && m.nodeId === id) ?? null;
  });

  protected start(seconds: string) {
    const value = Number(seconds);
    this.analysis().analyse(value > 0 ? value : undefined);
  }
}
