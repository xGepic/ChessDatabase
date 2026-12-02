import { Component, input } from '@angular/core';
import { OwnerColour } from '../api/api';

/** The small title badge (GM, IM, …) shown left of a player's name; nothing when untitled. */
@Component({
  selector: 'app-player-title',
  // display: contents, so the badge itself is the flex or table item where it is placed
  host: { style: 'display: contents' },
  template: `@if (title()) { <span class="player-title" data-testid="player-title">{{ title() }}</span> }`,
})
export class PlayerTitle {
  readonly title = input<string | null | undefined>(null);
}

/** The Opponent's title for the side that had <paramref>colour</paramref> in a Game: null on the Owner's side. */
export function titleOn(game: { ownerColour: OwnerColour; opponentTitle?: string | null }, colour: OwnerColour): string | null {
  return game.ownerColour !== colour ? (game.opponentTitle ?? null) : null;
}
