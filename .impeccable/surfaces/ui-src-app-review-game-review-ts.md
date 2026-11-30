---
version: 1
slug: "ui-src-app-review-game-review-ts"
primary_target: "ui/src/app/review/game-review.ts"
related_targets: ["ui/src/styles.css","ui/src/app/app.html"]
---

# Surface: Game review screen (and the app shell it sets)

Scope: the screen for reviewing one Game: board, scoresheet with Variations and Annotations, Interactive Analysis, and the Engine Assessment from Game Analysis. It sets the world for the app shell and every other screen (Games, Players and Dossier, My statistics, Position Search, Repertoire, Training, Import, Settings), which inherit it. Mode: Operate.

Audience and job: the Owner, at home at a large monitor in a dim room, usually in the evening after a game, using all screens about equally. They step through the Game, read the engine's lines, look at the classifications, and add their own comments.

Constraints: the board is the largest element on the review screen. Dark. It must not feel like ChessBase's grey toolbar clutter. 2026-11-27 redesign: the Owner dropped the walnut-and-cream "Tournament Hall" world (look, layouts and polish all unsatisfying); the earlier woody-palette pin no longer binds.

## Direction contract

Refresh 2026-11-30 (Owner: "a little more modern"; keep the look, but it felt too flat and boxy, too dark and brown, plain type, old controls). Refinement of Analysis Room, not a new world.

THESIS: The club's analysis room, refitted: the same demonstration board and cream-on-brown talk-through, now on lifted panels with modern controls. It refuses both the grey analysis-site panels and ChessBase's toolbar clutter, and now also the flat, ruled spreadsheet look.

OWN-WORLD: Palette pinned: brown #3B2A20, cream #EFE6D8, dark green #173B2C. Neutrals mixed from brown and cream: ground #2a231e, panels #3a3029 lifted with a 1px cream-alpha edge and a soft two-layer shadow, sunken wells #302823, raised #4e4238; rules cream at 8%. Radii 12 panels, 8 controls, 6 small, pills 999. Manrope (self-hosted, variable) for every word and number with tabular figures; Cascadia Mono only for PGN, FEN and paths. Top bar 60px, translucent with blur; brand mark; sections as one pill rail, the current one filled cream with brown ink. Green #173b2c fills the current move, chosen segments and titles; primary buttons #1f4d3a. Engine mint #8cc7a8, marks ramp unchanged.

STORY: The Owner opens a Game, sees the position, players and result at a glance, steps through with the keys or the scoresheet, reads the engine and the Game Analysis card, writes a comment.

FIRST VIEWPORT: Shell bar with brand mark and pill rail. Three columns: the board in its lifted panel at full height with the evaluation bar, material strip and one-row tool bar beneath (icons only when the column is narrow); the scoresheet panel headed by both players; the engine, tablebase and tabbed Game Analysis panels on the right.

FORM: Analysis Room (unchanged world). seed: none (pinned) "Modernise the current look" (Owner's answer, 2026-11-30).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Open decisions

- Piece set: chessground's default cburnett or a flatter set that suits the demo-board world; decide at build time.
- Whether the green board risks reading as chess.com; check against the built screen.
