# Glossary

## Games and players

**Game**
A chess game the Owner played, mostly over the board, recorded with its moves, Players, ratings and result. Games are entered by hand or imported from PGN. A Game is always complete: every move through to the result and both players' names, with each side either rated (an Elo) or unrated. Event, site, date and the other details are optional. A game the Owner only watched is not a Game.

**Collection**
The single set of all the Owner's Games. There is exactly one.

**Owner**
The single person who uses the app. The Owner is always one of the two players in every Game, so each Game has an "Owner's colour".

**Player**
A person the Owner has played against, kept as one record so that the same opponent across many Games is recognised as the same person. Basis for head-to-head history and player dossiers.

**Opponent**
The Player on the other side of the board from the Owner in a given Game.

**Event**
The tournament, league, match or occasion a Game was played in.

**Tag**
A free-form label the Owner attaches to Games for grouping, such as "club league" or "blitz".

**ECO code**
The standard classification code of an opening (A00–E99), derived from a Game's moves.

**Elo** (rating)
A Player's rating at the time a particular Game was played. It belongs to the Game, not to the Player, because ratings change over time. A side can be **unrated**: this is shown as such and left out of rating statistics such as average opponent rating. An Elo left empty or entered as 0 means unrated.

**PGN**
The standard text format for chess games. Used to bring Games in and out of the app.

## Moves and commentary

**Main line**
The moves actually played in a Game: the first continuation at every point of its moves. The ECO code, the opening name and the position index (what Position Search and the Opening Tree look up) are derived from it, and follow it whenever the moves change.

**Variation**
An alternative sequence of moves branching off the moves actually played. Variations can contain further Variations.

**Annotation**
Commentary attached to a move or position: a text comment or a symbol such as `!`, `?` or `±`.

**Diagram**
A picture of a board position. "Copy diagram" puts the board as it is turned on the clipboard; in PDF export, a move marked "diagram here" (NAG 220, so the mark travels in PGN) gets one from the Owner's side.

## Analysis

**Engine**
An external chess program that evaluates positions and suggests the best moves: Stockfish by default, or another UCI engine such as Leela Chess Zero (Lc0) added in Settings. Interactive Analysis and Game Analysis each use the Engine chosen for them.

**Interactive Analysis**
The Owner steps through a Game while the Engine continuously shows its evaluation and best lines for the current position.

**Game Analysis**
An unattended pass in which the Engine evaluates every move of a Game and flags blunders, mistakes and inaccuracies.

**Engine Assessment**
The Engine's verdict on a Game: evaluations, best moves and Move Classifications. It is kept separate from the Owner's own Annotations and becomes an Annotation only when the Owner explicitly copies it into the Game.

**Move Classification**
The label Game Analysis gives a move, based on how much winning chance it gave away: inaccuracy, mistake or blunder. The thresholds are Lichess's: 10, 20 and 30 points on its −100 to +100 winning-chance scale (5, 10 and 15 percentage points), so the labels match what Lichess shows for the same Game. A move can instead be labelled a **great move** (!): the only good move, the Engine's, where the best other move would have been a mistake. Recaptures, checkmates and forced moves are never great.

**Accuracy**
A per-player percentage summarising how closely their moves in a Game matched the Engine's choices.

**Game Rating**
An Elo estimate of how one side played in one Game ("Played like"), from its Accuracy. It is calibrated on the Collection itself (a straight line through every rated, analysed side's Accuracy and recorded Elo), shown with its typical error, and only once there are enough such sides.

**Game Phase**
Opening, middlegame or endgame, judged from what is left on the board as Lichess does (without its "mixedness" measure): the middlegame starts once at most 10 pieces other than pawns and kings remain or either back rank holds fewer than 4 of its side's pieces; the endgame once at most 6 remain. A Game never goes back to an earlier phase.

**Missed Win**
A move of the Owner's right after the Opponent's mistake or blunder that gave much of the advantage back without being a mistake itself: the Owner was at least two pawns ahead and gave back at least two pawns (scores capped at ten pawns, mate counting as ten). Measured in centipawns because winning chance hardly separates +9 from +4.

## Research

**Opening Tree**
Move statistics for the current position. Its "My games" source draws on every Game in the Collection. Its "Masters" source draws on an online database of master games.

**Master Game**
A game between strong players, shown in the Opening Tree's Masters source. Not a Game: the Owner did not play it, and it is never stored in the Collection.

**Position Search**
Finding every Game that reached a given position, regardless of the move order that led there.

**Analysis Board**
A board with no Game behind it, for analysing any position: from the starting position or one set up by hand or from a FEN. Its moves and Variations are kept in the browser, not in the Collection, until the Owner saves them as a Game or adds them to the Repertoire (both only from the starting position).

**Tablebase**
A solved database of endgames with few pieces, giving the exact result and best move. Looked up online.

**Dossier**
The summary page for a Player: head-to-head score against the Owner, rating history, the openings they played and the Games against them.
The Owner is not a Player and has no Dossier: the Owner's own figures are **My statistics**.

## Training

**Repertoire**
The opening lines the Owner intends to play, one for White and one for Black, stored as trees of moves.

**Deviation**
The move with which either side left the Owner's Repertoire for good. The check works by position, so a Game that leaves the Repertoire and later comes back into it by another move order (a transposition) is still in the Repertoire up to there. When the Repertoire simply has no move for a position the Game reached, that is the end of the Repertoire, not a Deviation.

**Repertoire Training**
Drilling Repertoire lines with spaced repetition.

**Mistake Training**
Replaying positions from the Owner's own Games where Game Analysis found a mistake or blunder, or a Missed Win, as puzzles to solve.
