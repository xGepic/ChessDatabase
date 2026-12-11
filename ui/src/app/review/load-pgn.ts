import { Component, input, signal } from '@angular/core';
import { problemMessage } from '../api/api';
import { GameStore } from './game-store';
import { TPipe } from '../shared/i18n';

/**
 * Loads a freshly entered Game's moves from PGN instead of playing them on the board: paste the
 * PGN or choose a .pgn file. Only the moves, Variations and Annotations are taken; the details
 * entered on New Game stay.
 */
@Component({
  selector: 'app-load-pgn',
  imports: [TPipe],
  template: `
    <div class="load-pgn" data-testid="load-pgn">
      <p class="hint">{{ 'Or load the moves from PGN:' | t }}</p>
      <textarea data-testid="load-pgn-text" rows="5" spellcheck="false" [attr.aria-label]="'PGN of this Game' | t"
                placeholder="1. e4 e5 2. Nf3 …" [value]="pgn()" (input)="pgn.set($any($event.target).value)"></textarea>
      <div class="form-actions">
        <button type="button" class="primary" data-testid="load-pgn-button" [disabled]="busy() || !pgn().trim()"
                (click)="load(pgn())">{{ 'Load moves' | t }}</button>
        <label class="button quiet" for="load-pgn-file">{{ 'Choose PGN file…' | t }}</label>
        <input id="load-pgn-file" data-testid="load-pgn-file" type="file" accept=".pgn,text/plain" class="sr-only"
               (change)="loadFile($any($event.target))" />
        @if (error()) { <span class="field-error" role="alert" data-testid="load-pgn-error">{{ error() }}</span> }
      </div>
    </div>
  `,
})
export class LoadPgn {
  /** Where the Game's changes go; it shows the Game with its new moves. */
  readonly store = input.required<GameStore>();
  readonly gameId = input.required<number>();

  protected readonly pgn = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async loadFile(fileInput: HTMLInputElement) {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    const text = decode(await file.arrayBuffer());
    this.pgn.set(text);
    this.load(text);
  }

  protected load(pgn: string) {
    this.busy.set(true);
    this.error.set('');
    this.store().loadPgn(this.gameId(), pgn).subscribe({
      next: () => this.busy.set(false),
      error: (e) => {
        this.busy.set(false);
        this.error.set(problemMessage(e));
      },
    });
  }
}

/** PGN files come as UTF-8 or, from older tools, Latin-1 (Windows-1252). */
function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
