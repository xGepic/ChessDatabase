import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime, map, startWith, switchMap } from 'rxjs';
import { Api, GameSummary, PlayerRow, outcomeOf, resultLabel } from '../api/api';
import { dateLabel } from '../shared/dates';
import { Icon } from '../shared/icon';
import { PlayerTitle } from '../shared/player-title';
import { TPipe, t } from '../shared/i18n';

/**
 * Every Player the Owner has played, most Games first, with the Owner's score against them.
 * Clicking one lists the Games against them in a dialog. The dialog follows the URL
 * (/players?player=12), so links from elsewhere (game list, Game, tournament) open it too.
 */
@Component({
  selector: 'app-players-page',
  imports: [TPipe, PlayerTitle, RouterLink, Icon],
  template: `
    <section class="card list-card">
      <header class="card-head">
        <h1>{{ 'Players' | t }}</h1>
        @if (players(); as list) { <span class="hint" data-testid="player-count">{{ '{0} shown' | t: list.length }}</span> }
        <span class="spacer"></span>
        <input class="player-search" type="search" [placeholder]="'Search by name' | t" [attr.aria-label]="'Search Players' | t" data-testid="player-search"
               (input)="search.next($any($event.target).value)" />
      </header>
      @if (players(); as list) {
        @if (list.length === 0) {
          <p class="empty">{{ 'No Players found.' | t }}</p>
        } @else {
          <table class="game-table">
            <thead><tr><th>{{ 'Name' | t }}</th><th class="num">{{ 'Games' | t }}</th><th class="num">{{ 'My score' | t }}</th><th>{{ 'Last Game' | t }}</th></tr></thead>
            <tbody>
              @for (p of list; track p.id) {
                <tr tabindex="0" data-testid="player-row" (click)="open(p.id)" (keydown.enter)="open(p.id)">
                  <td><app-player-title [title]="p.title" /><a routerLink="/players" [queryParams]="{ player: p.id }" [replaceUrl]="true" (click)="$event.stopPropagation()">{{ p.name }}</a></td>
                  <td class="num">{{ p.score.games }}</td>
                  <td class="num mono">{{ p.score.games ? p.score.percent + '%' : '' }}</td>
                  <td class="mono">{{ dateLabel(p.lastDate) }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      } @else {
        <p class="empty">{{ 'Loading…' | t }}</p>
      }
    </section>

    <!-- The Games against one Player, newest first; clicking one opens it. -->
    <dialog #playerDialog class="opening-dialog" aria-labelledby="player-dialog-title" data-testid="player-dialog"
            (close)="closed()" (click)="$event.target === playerDialog && playerDialog.close()">
      @if (shown(); as s) {
        <header class="card-head">
          <h2 id="player-dialog-title" data-testid="player-dialog-name"><app-player-title [title]="s.title" />{{ s.name }}</h2>
          <span class="hint">{{ s.games.length }} {{ (s.games.length === 1 ? 'Game' : 'Games') | t }} · {{ wonDrawnLost(s.games) }}</span>
          <span class="spacer"></span>
          <button type="button" class="icon-button" (click)="playerDialog.close()" [title]="'Close (Esc)' | t" [attr.aria-label]="'Close' | t"><app-icon name="close" /></button>
        </header>
        <div class="opening-dialog-body">
          <table class="game-table">
            <thead><tr><th>{{ 'Date' | t }}</th><th>{{ 'I played' | t }}</th><th class="num">{{ 'Elo' | t }}</th><th>{{ 'Result' | t }}</th><th>{{ 'Event' | t }}</th><th>ECO</th></tr></thead>
            <tbody>
              @for (g of s.games; track g.id) {
                <tr tabindex="0" data-testid="player-game" (click)="openGame(g.id)" (keydown.enter)="openGame(g.id)">
                  <td class="mono">{{ dateLabel(g.date) }}</td>
                  <td><span class="colour-dot" [class.black]="g.ownerColour === 'black'"></span>{{ (g.ownerColour === 'white' ? 'White' : 'Black') | t }}</td>
                  <td class="num mono">{{ g.opponentElo ?? '' }}</td>
                  <td><span class="mono">{{ resultLabel(g.result) }}</span>{{ ' ' }}<span class="hint">{{ outcomeText(g) }}</span></td>
                  <td>{{ g.event?.name ?? '' }}</td>
                  <td class="mono" [title]="g.openingName ?? ''">{{ g.eco ?? '' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </dialog>
  `,
})
export class PlayersPage {
  protected readonly dateLabel = dateLabel;
  protected readonly resultLabel = resultLabel;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly search = new Subject<string>();
  protected readonly players = signal<PlayerRow[] | null>(null);

  /** The Player whose Games the dialog lists, from the URL. */
  private readonly playerId = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((q) => (q.get('player') ? Number(q.get('player')) : null))),
    { initialValue: null },
  );
  /** What the dialog shows: the Player (from their newest Game) and the Games against them, newest first. */
  protected readonly shown = signal<{ id: number; name: string; title: string | null; games: GameSummary[] } | null>(null);
  private readonly playerDialog = viewChild.required<ElementRef<HTMLDialogElement>>('playerDialog');

  constructor() {
    this.search
      .pipe(debounceTime(150), startWith(''), switchMap((term) => this.api.playerOverview(term)), takeUntilDestroyed())
      .subscribe((list) => this.players.set(list));

    effect(() => {
      const id = this.playerId();
      const dialog = this.playerDialog().nativeElement;
      if (id === null) {
        if (dialog.open) dialog.close();
        return;
      }
      this.api.listGames({ opponentId: String(id) }).subscribe((games) => {
        if (this.playerId() !== id) return;
        const newest = games[0];
        if (!newest) {
          this.closed(); // no Games: no such Player (any more)
          return;
        }
        this.shown.set({ id, name: newest.opponent.name, title: games.find((g) => g.opponentTitle)?.opponentTitle ?? null, games });
        if (!dialog.open) dialog.showModal();
      });
    });
  }

  protected open(playerId: number) {
    // Within the page, opening and closing the dialog leaves no steps in the browser history.
    this.router.navigate(['/players'], { queryParams: { player: playerId }, replaceUrl: true });
  }

  /** The dialog was closed (Esc, the button or a click outside): the URL drops the Player. */
  protected closed() {
    if (this.playerId() !== null) this.router.navigate(['/players'], { replaceUrl: true });
  }

  /** "3 won · 1 drawn · 0 lost", from the Owner's side. */
  protected wonDrawnLost(games: GameSummary[]): string {
    const count = (o: string) => games.filter((g) => outcomeOf(g.result, g.ownerColour) === o).length;
    return t('{0} won · {1} drawn · {2} lost', count('won'), count('draw'), count('lost'));
  }

  /** "won", "drawn" or "lost", from the Owner's side. */
  protected outcomeText(g: GameSummary): string {
    const outcome = outcomeOf(g.result, g.ownerColour);
    return outcome ? t(outcome === 'draw' ? 'drawn' : outcome) : '';
  }

  protected openGame(id: number) {
    this.router.navigate(['/games', id]);
  }
}
