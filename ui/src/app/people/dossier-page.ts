import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { Api, Dossier, GameSummary, problemMessage, resultLabel } from '../api/api';
import { TimeChart, ratingPoints } from '../shared/time-chart';
import { ScoreBar } from './score-bar';
import { dateLabel } from '../shared/dates';

/**
 * A Player's Dossier: the Owner's head-to-head score, the Player's rating history (from the
 * Elo recorded in the Owner's Games), the openings they met the Owner with, and every Game.
 */
@Component({
  selector: 'app-dossier-page',
  imports: [RouterLink, TimeChart, ScoreBar],
  template: `
    @if (dossier(); as d) {
      <div class="dossier">
        <section class="card dossier-head">
          <header class="card-head">
            <h1 data-testid="dossier-name">@if (titleOf(d.games); as title) { <span class="player-title" data-testid="player-title">{{ title }}</span> }{{ d.player.name }}</h1>
            <span class="spacer"></span>
            <a routerLink="/players">All Players</a>
          </header>
          <div class="form-grid compact">
            <label for="player-fide">FIDE ID</label>
            <input id="player-fide" class="elo" data-testid="player-fide" inputmode="numeric" [value]="d.player.fideId ?? ''"
                   (change)="saveDetails(fide.value)" #fide />
            <span></span>
            <p class="hint">@if (status()) { <span class="status" data-testid="player-status">{{ status() }}</span> }
              @if (d.player.fideId) { <a [href]="'https://ratings.fide.com/profile/' + d.player.fideId" target="_blank" rel="noopener">FIDE profile</a> }</p>
          </div>
          <div class="head-to-head" data-testid="head-to-head">
            <span class="big-score mono" data-testid="dossier-score">{{ d.score.percent }}%</span>
            <app-score-bar [score]="d.score" />
            <span class="hint">{{ d.score.wins }} won · {{ d.score.draws }} drawn · {{ d.score.losses }} lost, from your side</span>
          </div>
        </section>

        <section class="card">
          <header class="card-head"><h2>Rating history</h2></header>
          <div class="card-body">
            <app-time-chart [points]="rating()" label="Rating history" valueName="Elo"
                            emptyText="No rated Games with a date against this Player." (open)="openGame($event)" />
          </div>
        </section>

        <section class="card">
          <header class="card-head"><h2>Openings</h2></header>
          <table class="game-table" data-testid="dossier-openings">
            <thead><tr><th>ECO</th><th>Opening</th><th class="num">Games</th><th>My score</th></tr></thead>
            <tbody>
              @for (o of d.openings; track o.eco) {
                <tr>
                  <td class="mono">{{ o.eco ?? '–' }}</td>
                  <td>{{ o.name ?? 'No moves' }}</td>
                  <td class="num">{{ o.score.games }}</td>
                  <td><div class="score-cell"><app-score-bar [score]="o.score" /><span class="score mono">{{ o.score.percent }}%</span></div></td>
                </tr>
              }
            </tbody>
          </table>
        </section>

        <section class="card">
          <header class="card-head"><h2>Games</h2></header>
          <table class="game-table" data-testid="dossier-games">
            <thead><tr><th>Date</th><th>White</th><th>Black</th><th>Result</th><th>Event</th><th>ECO</th></tr></thead>
            <tbody>
              @for (g of d.games; track g.id) {
                <tr tabindex="0" data-testid="dossier-game" (click)="openGame(g.id)" (keydown.enter)="openGame(g.id)">
                  <td class="mono">{{ dateLabel(g.date) }}</td>
                  <td [class.owner]="g.ownerColour === 'white'">@if (g.ownerColour === 'black' && g.opponentTitle) { <span class="player-title" data-testid="player-title">{{ g.opponentTitle }}</span> }{{ g.white }}{{ g.whiteElo ? ' (' + g.whiteElo + ')' : '' }}</td>
                  <td [class.owner]="g.ownerColour === 'black'">@if (g.ownerColour === 'white' && g.opponentTitle) { <span class="player-title" data-testid="player-title">{{ g.opponentTitle }}</span> }{{ g.black }}{{ g.blackElo ? ' (' + g.blackElo + ')' : '' }}</td>
                  <td class="mono">{{ resultLabel(g.result) }}</td>
                  <td>{{ g.event?.name ?? '' }}</td>
                  <td class="mono">{{ g.eco ?? '' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      </div>
    } @else if (error()) {
      <p class="empty" role="alert">{{ error() }}</p>
    } @else {
      <p class="empty">Loading…</p>
    }
  `,
})
export class DossierPage {
  protected readonly dateLabel = dateLabel;

  /** Titles are recorded per Game: the one from the newest Game that gives one (the Games come newest first). */
  protected titleOf(games: GameSummary[]): string | null {
    return games.find((g) => g.opponentTitle)?.opponentTitle ?? null;
  }
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  /** Route parameter: the Player's id. */
  readonly id = input.required<string>();

  protected readonly dossier = signal<Dossier | null>(null);
  protected readonly error = signal('');
  protected readonly status = signal('');
  protected readonly resultLabel = resultLabel;
  protected readonly rating = computed(() => ratingPoints(this.dossier()?.ratingHistory));

  constructor() {
    toObservable(this.id)
      .pipe(
        switchMap((id) => {
          this.dossier.set(null);
          this.status.set('');
          this.error.set('');
          return this.api.dossier(Number(id)).pipe(catchError((e) => {
            this.error.set(problemMessage(e));
            return of(null);
          }));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((d) => this.dossier.set(d));
  }

  protected saveDetails(fideId: string) {
    const d = this.dossier();
    if (!d) return;
    this.api.updatePlayer(d.player.id, { name: d.player.name, fideId }).subscribe({
      next: () => {
        this.status.set('Saved');
        this.dossier.set({ ...d, player: { ...d.player, fideId: fideId.trim() || null } });
      },
      error: (e) => this.status.set(problemMessage(e)),
    });
  }

  protected openGame(id: number) {
    this.router.navigate(['/games', id]);
  }
}
