import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { Api, OpponentChoice, Player, problemMessage } from '../api/api';
import { sameName } from './names';
import { TPipe } from './i18n';

/**
 * Opponent autocomplete: suggests existing Players as you type and offers a new Player when the
 * name is new, so the same person is never recorded twice. A new name is only passed on (id null):
 * its Player is created when the Game is saved, so no Player is left without a Game.
 */
@Component({
  selector: 'app-player-picker',
  imports: [TPipe],
  template: `
    <div class="picker" (focusout)="onFocusOut($event)">
      <input
        [id]="inputId()"
        data-testid="opponent-input"
        autocomplete="off"
        role="combobox"
        [attr.aria-expanded]="open()"
        [value]="text()"
        (input)="onInput($any($event.target).value)"
        (focus)="open.set(true)"
        (keydown)="onKey($event)"
        [placeholder]="'Type a name' | t"
      />
      @if (open() && options().length > 0) {
        <ul class="picker-list" role="listbox">
          @for (option of options(); track option.key; let i = $index) {
            <li
              role="option"
              [class.active]="i === active()"
              [attr.aria-selected]="i === active()"
              [attr.data-testid]="option.player ? 'opponent-option' : 'opponent-create'"
              (mousedown)="$event.preventDefault(); choose(option)"
            >
              @if (option.player) {
                {{ option.player.name }}
              } @else {
                {{ 'Create new Player' | t }} <strong>{{ option.label }}</strong>
              }
            </li>
          }
        </ul>
      }
      @if (error()) {
        <p class="field-error">{{ error() }}</p>
      }
    </div>
  `,
})
export class PlayerPicker {
  private readonly api = inject(Api);

  readonly inputId = input('opponent');
  readonly player = input<OpponentChoice | null>(null);
  readonly playerChange = output<OpponentChoice>();

  protected readonly text = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  protected readonly error = signal('');
  private readonly suggestions = signal<Player[]>([]);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly options = computed(() => {
    const typed = this.text().trim();
    const list: { key: string; label: string; player: Player | null }[] = this.suggestions().map((p) => ({
      key: `p${p.id}`,
      label: p.name,
      player: p,
    }));
    const exact = this.suggestions().some((p) => sameName(p.name, typed));
    if (typed && !exact) list.push({ key: 'new', label: typed, player: null });
    return list;
  });

  constructor() {
    effect(() => this.text.set(this.player()?.name ?? ''));
  }

  protected onInput(value: string) {
    this.text.set(value);
    this.open.set(true);
    this.active.set(0);
    this.error.set('');
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      const term = value.trim();
      if (!term) return this.suggestions.set([]);
      this.api.searchPlayers(term).subscribe((players) => this.suggestions.set(players.slice(0, 8)));
    }, 150);
  }

  protected onKey(event: KeyboardEvent) {
    const count = this.options().length;
    if (event.key === 'ArrowDown' && count) {
      this.active.update((i) => (i + 1) % count);
      event.preventDefault();
    } else if (event.key === 'ArrowUp' && count) {
      this.active.update((i) => (i - 1 + count) % count);
      event.preventDefault();
    } else if (event.key === 'Enter' && this.open() && count) {
      this.choose(this.options()[this.active()]);
      event.preventDefault();
    } else if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  protected onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (!next || !(event.currentTarget as HTMLElement).contains(next)) {
      this.open.set(false);
      this.commitTyped();
    }
  }

  /**
   * Leaving the box takes the typed name, so a name that looks entered is entered: the existing
   * Player with exactly that name, otherwise a new Player.
   */
  private commitTyped() {
    const typed = this.text().trim();
    if (!typed || sameName(typed, this.player()?.name ?? '')) return;
    clearTimeout(this.searchTimer);
    this.api.searchPlayers(typed).subscribe({
      next: (players) => {
        const existing = players.find((p) => sameName(p.name, typed));
        this.choose(existing ? { label: existing.name, player: existing } : { label: typed, player: null });
      },
      error: (e) => this.error.set(problemMessage(e)),
    });
  }

  protected choose(option: { label: string; player: Player | null }) {
    this.open.set(false);
    const choice = option.player ?? { id: null, name: option.label };
    this.text.set(choice.name);
    this.playerChange.emit(choice);
  }
}
