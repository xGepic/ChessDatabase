import { Component, OnDestroy, computed, effect, inject, input, output, signal } from '@angular/core';
import { map } from 'rxjs';
import { Api, Game, GameDetails, PLAYER_TITLES, OwnerColour, OpponentChoice, problemMessage } from '../api/api';
import { OUTCOMES, Outcome, outcomeOf, resultFor } from '../shared/owner-side';
import { PlayerPicker } from '../shared/player-picker';
import { Icon } from '../shared/icon';
import { SuggestInput } from '../shared/suggest-input';
import { parseElo } from '../shared/elo';
import { sameName } from '../shared/names';
import { dateFromLabel, dateLabel } from '../shared/dates';
import { GameStore } from './game-store';
import { TPipe, t } from '../shared/i18n';

const NOTES_DEBOUNCE_MS = 500;

/** Edits a Game's details. Every change is saved at once; there is no Save button. */
@Component({
  selector: 'app-game-details',
  imports: [TPipe, PlayerPicker, SuggestInput, Icon],
  template: `
    <section class="card side-card">
      <header class="card-head"><h2>{{ 'Game' | t }}</h2></header>
      <div class="form-grid compact">
        <span class="label">{{ 'I played' | t }}</span>
        <div class="segmented" role="radiogroup" [attr.aria-label]="'Your colour' | t">
          <button type="button" role="radio" [attr.aria-checked]="game().ownerColour === 'white'"
                  [class.on]="game().ownerColour === 'white'" (click)="setColour('white')">{{ 'White' | t }}</button>
          <button type="button" role="radio" [attr.aria-checked]="game().ownerColour === 'black'"
                  [class.on]="game().ownerColour === 'black'" (click)="setColour('black')">{{ 'Black' | t }}</button>
        </div>

        <label for="details-opponent">{{ 'Opponent' | t }}</label>
        <div class="title-and-name">
          <select class="title" data-testid="details-opponent-title" [attr.aria-label]="'Opponent\\'s title' | t"
                  (change)="save({ opponentTitle: $any($event.target).value || null })">
            <option value="" [selected]="!game().opponentTitle">–</option>
            @for (t of titles(); track t) { <option [value]="t" [selected]="game().opponentTitle === t">{{ t }}</option> }
          </select>
          <app-player-picker inputId="details-opponent" [player]="game().opponent" (playerChange)="setOpponent($event)" />
        </div>

        <label for="white-elo">{{ 'White Elo' | t }}</label>
        <input id="white-elo" class="elo" inputmode="numeric" [placeholder]="'unrated' | t" [value]="whiteElo()"
               (input)="whiteElo.set($any($event.target).value)" (change)="saveElos()" />

        <label for="black-elo">{{ 'Black Elo' | t }}</label>
        <input id="black-elo" class="elo" inputmode="numeric" [placeholder]="'unrated' | t" [value]="blackElo()"
               (input)="blackElo.set($any($event.target).value)" (change)="saveElos()" />

        <span class="label">{{ 'Result' | t }}</span>
        <div class="segmented" role="radiogroup" [attr.aria-label]="'Result' | t">
          @for (o of outcomes; track o.value) {
            <button type="button" role="radio" [attr.data-testid]="'details-result-' + o.value" [attr.aria-checked]="outcome() === o.value"
                    [class.on]="outcome() === o.value" (click)="setOutcome(o.value)">{{ o.label }}</button>
          }
        </div>

        <label for="details-event">{{ 'Event' | t }}</label>
        <app-suggest-input inputId="details-event" testId="event-input" [placeholder]="'Tournament or league' | t"
                           [value]="game().event?.name ?? null" [search]="searchEvents" [suggestOnFocus]="true" (commit)="save({ event: $event })" />

        <label for="details-date">{{ 'Date' | t }}</label>
        <input id="details-date" data-testid="date-input" [value]="dateLabel(game().date)" [placeholder]="'DD.MM.YYYY, MM.YYYY or YYYY' | t"
               (change)="save({ date: dateFromLabel($any($event.target).value.trim()) || null })" />

        <label for="details-round">{{ 'Round' | t }}</label>
        <input id="details-round" class="short" data-testid="round-input" [value]="game().round ?? ''"
               (change)="save({ round: $any($event.target).value })" />

        <label for="details-tags">{{ 'Tags' | t }}</label>
        <div class="tags">
          @for (tag of game().tags; track tag) {
            <span class="tag" data-testid="tag">{{ tag }}
              <button type="button" class="tag-remove" [attr.aria-label]="'Remove tag {0}' | t: tag" (click)="removeTag(tag)"><app-icon name="close" /></button>
            </span>
          }
          <app-suggest-input inputId="details-tags" testId="tag-input" [placeholder]="'Add a tag' | t" [clearOnCommit]="true"
                             [search]="searchTags" (commit)="addTag($event)" />
        </div>

        <label for="details-notes">{{ 'Notes' | t }}</label>
        <textarea id="details-notes" data-testid="notes-input" rows="3" [placeholder]="'Private notes on this Game' | t"
                  [value]="notes()" (input)="onNotesInput($any($event.target).value)" (blur)="flushNotes()"></textarea>
      </div>
      <footer class="card-foot">
        @if (error()) {
          <span class="field-error">{{ error() }}</span>
        } @else {
          <span class="hint">{{ 'Changes save automatically.' | t }}</span>
        }
        <span class="spacer"></span>
        @if (confirmingDelete()) {
          <span class="confirm">{{ 'Delete this Game?' | t }}</span>
          <button type="button" class="danger" data-testid="confirm-delete" (click)="deleted.emit()">{{ 'Delete' | t }}</button>
          <button type="button" (click)="confirmingDelete.set(false)">{{ 'Keep' | t }}</button>
        } @else {
          <button type="button" class="danger" data-testid="delete-game" (click)="confirmingDelete.set(true)">{{ 'Delete Game' | t }}</button>
        }
      </footer>
    </section>
  `,
})
export class GameDetailsCard implements OnDestroy {
  private readonly api = inject(Api);

  /** Where the Game's changes go; it shows the saved Game. */
  readonly store = input.required<GameStore>();
  readonly game = input.required<Game>();
  readonly deleted = output<void>();

  protected readonly outcomes = OUTCOMES;
  /** The usual titles, plus the Game's own when it is another one (e.g. WGM from an imported PGN). */
  protected readonly titles = computed<string[]>(() => {
    const own = this.game().opponentTitle;
    return own && !(PLAYER_TITLES as readonly string[]).includes(own) ? [...PLAYER_TITLES, own] : [...PLAYER_TITLES];
  });
  protected readonly outcome = computed(() => outcomeOf(this.game().result, this.game().ownerColour));
  protected readonly whiteElo = signal('');
  protected readonly blackElo = signal('');
  protected readonly notes = signal('');
  protected readonly error = signal('');
  protected readonly confirmingDelete = signal(false);

  protected readonly searchEvents = (term: string) => this.api.recentEvents(term).pipe(map((l) => l.map((e) => e.name)));
  protected readonly searchTags = (term: string) => this.api.searchTags(term).pipe(map((l) => l.map((t) => t.name)));

  protected readonly dateLabel = dateLabel;
  protected readonly dateFromLabel = dateFromLabel;

  private readonly savedWhiteElo = computed(() => this.game().whiteElo);
  private readonly savedBlackElo = computed(() => this.game().blackElo);
  private readonly savedNotes = computed(() => this.game().notes);
  private notesTimer: ReturnType<typeof setTimeout> | undefined;
  private notesPending = false;

  constructor() {
    // Only a change of the saved value resets a field, so other saves (e.g. a comment) never
    // overwrite what the Owner is typing.
    effect(() => this.whiteElo.set(this.savedWhiteElo() ? String(this.savedWhiteElo()) : ''));
    effect(() => this.blackElo.set(this.savedBlackElo() ? String(this.savedBlackElo()) : ''));
    effect(() => {
      const saved = this.savedNotes();
      if (!this.notesPending) this.notes.set(saved ?? '');
    });
  }

  ngOnDestroy() {
    this.flushNotes();
  }

  /** Switching colour keeps "I won" / "I lost", so the board result flips with it. */
  protected setColour(ownerColour: OwnerColour) {
    const outcome = this.outcome();
    if (ownerColour === this.game().ownerColour || !outcome) return;
    this.save({ ownerColour, result: resultFor(outcome, ownerColour) });
  }

  protected setOpponent(choice: OpponentChoice) {
    if (choice.id === null) this.save({ opponentId: null, opponentName: choice.name });
    else if (choice.id !== this.game().opponent.id) this.save({ opponentId: choice.id });
  }

  protected setOutcome(outcome: Outcome) {
    const result = resultFor(outcome, this.game().ownerColour);
    if (result !== this.game().result) this.save({ result });
  }

  protected saveElos() {
    const whiteElo = parseElo(this.whiteElo());
    const blackElo = parseElo(this.blackElo());
    if (whiteElo === undefined || blackElo === undefined) {
      this.error.set(t('An Elo is a number. Leave it empty or enter 0 for unrated.'));
      return;
    }
    this.save({ whiteElo, blackElo });
  }

  protected addTag(tag: string) {
    const tags = this.game().tags;
    if (!tags.some((t) => sameName(t, tag))) this.save({ tags: [...tags, tag] });
  }

  protected removeTag(tag: string) {
    this.save({ tags: this.game().tags.filter((t) => t !== tag) });
  }

  protected onNotesInput(text: string) {
    this.notes.set(text);
    this.notesPending = true;
    clearTimeout(this.notesTimer);
    this.notesTimer = setTimeout(() => this.flushNotes(), NOTES_DEBOUNCE_MS);
  }

  protected flushNotes() {
    clearTimeout(this.notesTimer);
    if (!this.notesPending) return;
    this.notesPending = false;
    this.save({ notes: this.notes() });
  }

  protected save(change: Partial<GameDetails>) {
    this.error.set('');
    this.store().updateDetails(change).subscribe({
      error: (e) => this.error.set(problemMessage(e)),
    });
  }
}
