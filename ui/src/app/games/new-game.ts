import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api, PLAYER_TITLES, OwnerColour, OpponentChoice, problemMessage } from '../api/api';
import { OUTCOMES, Outcome, resultFor } from '../shared/owner-side';
import { PlayerPicker } from '../shared/player-picker';
import { dateFromLabel, dateLabel } from '../shared/dates';
import { SuggestInput } from '../shared/suggest-input';
import { concatMap, from, last, map, of } from 'rxjs';
import { parseElo } from '../shared/elo';
import { TPipe, t } from '../shared/i18n';

/** Starts a Game: the Owner's colour, the Opponent and their title, both Elos, the result, and optionally the Event and Round. Moves follow on the board. */
@Component({
  selector: 'app-new-game',
  imports: [TPipe, PlayerPicker, SuggestInput],
  templateUrl: './new-game.html',
})
export class NewGame {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  protected readonly outcomes = OUTCOMES;
  protected readonly titles = PLAYER_TITLES;
  protected readonly ownerColour = signal<OwnerColour>('white');
  protected readonly opponent = signal<OpponentChoice | null>(null);
  protected readonly opponentTitle = signal('');
  protected readonly ownerElo = signal('');
  protected readonly opponentElo = signal('');
  protected readonly outcome = signal<Outcome | null>(null);
  /** As typed, day first; today to start with. */
  protected readonly date = signal(dateLabel(new Date().toISOString().slice(0, 10)));
  protected readonly event = signal('');
  protected readonly round = signal('');
  protected readonly searchEvents = (term: string) => this.api.recentEvents(term).pipe(map((l) => l.map((e) => e.name)));
  protected readonly error = signal('');
  protected readonly saving = signal(false);

  /** Moves from the Analysis Board, each a line from the start (main line first), added once the Game is created. */
  protected readonly lines: string[][] = linesFrom(this.router.getCurrentNavigation()?.extras.state);
  protected readonly moveCount = new Set(this.lines.flatMap((line) => line.map((_, i) => line.slice(0, i + 1).join(' ')))).size;

  protected readonly ready = computed(() => !!this.opponent() && !!this.outcome() && !this.saving());

  protected start() {
    const opponent = this.opponent();
    const outcome = this.outcome();
    if (!opponent || !outcome) return;
    const ownerElo = parseElo(this.ownerElo());
    const opponentElo = parseElo(this.opponentElo());
    if (ownerElo === undefined || opponentElo === undefined) {
      this.error.set(t('An Elo is a number. Leave it empty or enter 0 for unrated.'));
      return;
    }
    const white = this.ownerColour() === 'white';
    this.saving.set(true);
    this.api
      .createGame({
        ownerColour: this.ownerColour(),
        opponentId: opponent.id,
        opponentName: opponent.id === null ? opponent.name : null,
        whiteElo: white ? ownerElo : opponentElo,
        blackElo: white ? opponentElo : ownerElo,
        opponentTitle: this.opponentTitle() || null,
        result: resultFor(outcome, this.ownerColour()),
        date: dateFromLabel(this.date().trim()) || null,
        event: this.event().trim() || null,
        round: this.round().trim() || null,
      })
      .pipe(
        // The board's lines go in one after another, so the first stays the main line.
        concatMap((game) =>
          this.lines.length
            ? from(this.lines).pipe(concatMap((line) => this.api.addLine(game.id, null, line)), last(), map(() => game))
            : of(game),
        ),
      )
      .subscribe({
        next: (game) => this.router.navigate(['/games', game.id]),
        error: (e) => {
          this.saving.set(false);
          this.error.set(problemMessage(e));
        },
      });
  }
}

/** The lines handed over by the Analysis Board's "Save as Game", if any. */
function linesFrom(state: Record<string, unknown> | undefined): string[][] {
  const lines = state?.['lines'];
  return Array.isArray(lines) && lines.every((l) => Array.isArray(l) && l.every((m) => typeof m === 'string')) ? (lines as string[][]) : [];
}
