import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type OwnerColour = 'white' | 'black';
export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export interface Player {
  id: number;
  name: string;
}

/** An Opponent as picked: an existing Player, or a new name (id null) whose Player is created with the Game. */
export interface OpponentChoice {
  id: number | null;
  name: string;
}

export interface GameSummary {
  id: number;
  date: string | null;
  ownerColour: OwnerColour;
  opponent: Player;
  white: string;
  black: string;
  whiteElo: number | null;
  blackElo: number | null;
  result: GameResult;
  event: Named | null;
  eco: string | null;
  openingName: string | null;
  /** Has an Engine Assessment. */
  analysed: boolean;
  round: string | null;
  /** The Opponent's title in this Game, e.g. "GM"; null when untitled. */
  opponentTitle: string | null;
}

/** The titles offered for an Opponent. A Game may hold another one, e.g. from an imported PGN. */
export const PLAYER_TITLES = ['CM', 'FM', 'IM', 'GM', 'AFM', 'MK'] as const;

/** An Event or a Tag. */
export interface Named {
  id: number;
  name: string;
}

export interface MoveNode {
  id: number;
  parentId: number | null;
  children: number[];
  ply: number;
  san: string;
  uci: string;
  /** Position after this move. */
  fen: string;
  commentBefore: string | null;
  commentAfter: string | null;
  nags: number[];
}

/** A move tree: a Game's moves, or a Repertoire. firstMoves are the continuations of the starting position. */
export interface MoveTreeView {
  firstMoves: number[];
  nodes: MoveNode[];
}

/** One of the Owner's Repertoires (comments are commentAfter on its nodes). */
export interface Repertoire extends MoveTreeView {
  side: OwnerColour;
}

/**
 * Where a Game left the Owner's Repertoire for the Owner's colour. "endOfRepertoire": the
 * Repertoire had no move for the position at ply; "gameEnded": still in the Repertoire at the end.
 */
export interface Deviation {
  status: 'deviation' | 'endOfRepertoire' | 'gameEnded';
  ply: number | null;
  nodeId: number | null;
  by: 'owner' | 'opponent' | null;
  san: string | null;
  /** What the Repertoire plays there, main continuation first. */
  expected: string[];
}

/** A Repertoire position to answer; the line's last move is the Opponent's. */
export interface RepertoireTrainingItem {
  itemId: number;
  side: OwnerColour;
  fen: string;
  /** The position before the Opponent's last move (null at the start), to show it being played. */
  fenBefore: string | null;
  line: { uci: string; san: string }[];
  /** Never answered before. */
  new: boolean;
}

/** Whether the answer was a Repertoire move, the Repertoire's moves there, and when the item comes back. */
export interface TrainingAnswer {
  correct: boolean;
  expected: string[];
  expectedUci: string[];
  /** The move to show: the Owner's when right, the Repertoire's main move when wrong; fenAfter is the position after it. */
  shown: string;
  fenAfter: string;
  dueAt: string;
}

/** Training items due today (until local midnight) and in all. */
export interface TrainingSummary {
  due: number;
  total: number;
}

/** A position from one of the Owner's analysed Games where the Owner made a mistake or blunder, or missed a win. */
export interface MistakeItem {
  itemId: number;
  gameId: number;
  /** The mistake's half-move; the position is the one before it. */
  ply: number;
  side: OwnerColour;
  fen: string;
  /** The Opponent's move that led here (UCI); null at the start. */
  lastMove: string | null;
  playedSan: string;
  /** For a Missed Win perhaps an inaccuracy, or nothing. */
  classification: Classification | null;
  opponent: string;
  date: string | null;
  new: boolean;
  /** The Opponent's mistake or blunder (lastMoveSan) left a win that the Owner's move gave back. */
  missedWin: boolean;
  /** The Opponent's move that led here, in SAN; null at the start. */
  lastMoveSan: string | null;
}

/** Whether the answer keeps the position, the Engine's best line, and what to show on the board. */
export interface MistakeAnswer {
  correct: boolean;
  bestLineSan: string[];
  bestLineUci: string[];
  shown: string;
  fenAfter: string;
  dueAt: string;
}

/** A Game where the Owner left their own Repertoire. */
export interface OwnerDeviation {
  game: GameSummary;
  ply: number;
  nodeId: number;
  san: string;
  expected: string[];
}

export interface Game extends GameSummary {
  site: string | null;
  round: string | null;
  timeControl: string | null;
  notes: string | null;
  tags: string[];
  startFen: string;
  firstMoves: number[];
  nodes: MoveNode[];
}

export interface GameDetails {
  ownerColour: OwnerColour;
  /** An existing Player; null to name a new one in opponentName. */
  opponentId: number | null;
  /** The Opponent by name when opponentId is null: the Player with that name, or a new one created with the Game. */
  opponentName?: string | null;
  whiteElo: number | null;
  blackElo: number | null;
  result: GameResult;
  date: string | null;
  /** Event name; an existing Event with that name is linked. */
  event?: string | null;
  site?: string | null;
  round?: string | null;
  timeControl?: string | null;
  notes?: string | null;
  tags?: string[];
  /** The Opponent's title, e.g. "GM"; empty or null means untitled. */
  opponentTitle?: string | null;
}

export interface Settings {
  ownerName: string;
  /** Whether a Lichess API token is stored (the token itself is never sent back). */
  hasLichessToken: boolean;
}

export interface SaveSettings {
  ownerName: string;
}

export interface BackupStatus {
  folder: string;
  /** True when no folder is set and backups go to "Backups" beside the Collection. */
  isDefault: boolean;
  lastBackupAt: string | null;
}

/** Game Analysis time per position, in seconds: the backend's allowed range. */
export const ANALYSIS_SECONDS = { min: 0.1, max: 600 };

/** The Engine: Stockfish, the one engine the app runs. */
export interface Engine {
  name: string;
  /** Empty until set. */
  path: string;
  threads: number;
  hashMb: number;
  /** Lines shown in Interactive Analysis (1–3). */
  multiPv: number;
  /** Interactive Analysis search time in seconds; null means no limit. */
  interactiveSecondsLimit: number | null;
  /** Game Analysis time per position. */
  analysisSecondsPerMove: number;
  /** What the program called itself, e.g. "Stockfish 17.1". */
  reportedName: string | null;
}

/** What the Owner fills in for the Engine. */
export type EngineForm = Omit<Engine, 'name' | 'reportedName'>;

/** One Engine line. Scores are from White's side: positive favours White. */
export interface AnalysisLine {
  rank: number;
  depth: number;
  cp: number | null;
  /** Moves to mate; negative when Black mates. */
  mate: number | null;
  /** White's winning chance in percent (Lichess formula, worked out by the backend). */
  whitePercent: number;
  san: string[];
  uci: string[];
}

export interface AnalysisUpdate {
  requestId: number;
  /** Empty when the position has no legal moves. */
  lines: AnalysisLine[];
}

/** Move Classification: what a move gave away, or that it was the only good move (great). */
export type Classification = 'inaccuracy' | 'mistake' | 'blunder' | 'great';

/** A great move: nothing better to show, nothing to train. */
export function isGoodMove(c: Classification | null | undefined): boolean {
  return c === 'great';
}

/** The move symbol for a Move Classification, as Copy writes it into the Game. */
export const CLASSIFICATION_SYMBOLS: Record<Classification, string> = {
  inaccuracy: '?!', mistake: '?', blunder: '??', great: '!',
};

/** A position's evaluation from White's side. mate 0: the side to move is checkmated. */
export interface AssessedPosition {
  ply: number;
  whitePercent: number;
  cp: number | null;
  mate: number | null;
}

export interface AssessedMove {
  ply: number;
  /** The move in the Game; null if the main line has changed there since the analysis. */
  nodeId: number | null;
  san: string;
  classification: Classification | null;
  /** Winning chance given away, in points (Lichess scale). */
  loss: number;
  accuracy: number;
  /** The Engine's move in the position before, and its line. */
  bestSan: string | null;
  bestLineSan: string[];
  bestLineUci: string[];
  /** For an inaccuracy, mistake or blunder: one sentence on what went wrong, e.g. "Allows 4.Qxf7#." */
  explanation: string | null;
}

/** Game Analysis output, kept apart from the Owner's Annotations. */
/** Elo estimates for one Game's play from its Accuracy; margin is the typical error, sides what it is calibrated on. */
export interface GameRating {
  white: number | null;
  black: number | null;
  margin: number;
  sides: number;
}

export interface EngineAssessment {
  gameId: number;
  engineName: string;
  threads: number;
  hashMb: number;
  secondsPerMove: number;
  analysedAt: string;
  /** The main line changed since the analysis. */
  stale: boolean;
  whiteAccuracy: number | null;
  blackAccuracy: number | null;
  /** Each side's play as an Elo estimate, calibrated on the Collection; null until there is enough to calibrate on. */
  gameRating: GameRating | null;
  positions: AssessedPosition[];
  moves: AssessedMove[];
}

export interface AnalysisQueue {
  running: { gameId: number; done: number; total: number } | null;
  queued: number[];
  batchDone: number;
  batchTotal: number;
}

/** copied: how many moves gained a symbol or a Variation. */
export interface CopyResult {
  copied: number;
  game: Game;
}

export interface AnalysisFinished {
  gameId: number;
  error: string | null;
}

/** A move played from a position in the Owner's Games. score: the Owner's, in percent. */
export interface TreeMove {
  uci: string;
  san: string;
  /** The position after the move (worked out by the backend). */
  fen: string;
  gameCount: number;
  wins: number;
  draws: number;
  losses: number;
  score: number;
}

/** A Game whose main line reached a position: ply is when it first did (0 = the start). */
export interface PositionGame {
  game: GameSummary;
  ply: number;
  /** The number of the move played next from the position. */
  moveNumber: number;
}

export interface OpeningTree {
  /** Games that reached the position. */
  gameCount: number;
  moves: TreeMove[];
  /** The newest of those Games (at most 50). */
  games: PositionGame[];
}

/** A move to show on the board: from the Opening Tree (either source). fen is the position after it. */
export interface BoardMove {
  uci: string;
  san: string;
  fen: string;
}

/** A player of a Master Game, with the Elo Lichess has for them. */
export interface MasterPlayer {
  name: string;
  elo: number | null;
}

/** How games ended, in percent: White won, drawn, Black won. */
export interface ResultShare {
  white: number;
  draw: number;
  black: number;
}

/** A move played from the position in Master Games (Lichess masters explorer). */
export interface MastersMove extends BoardMove {
  gameCount: number;
  results: ResultShare;
  averageElo: number | null;
}

/** A top Master Game for a position. Never stored in the Collection. */
export interface MasterGameRef {
  id: string;
  white: MasterPlayer;
  black: MasterPlayer;
  year: number | null;
  result: GameResult;
}

/** The Masters source for a position; when not available, message says why. */
export interface Masters {
  available: boolean;
  message: string | null;
  gameCount: number;
  /** The most played moves (at most 12). */
  moves: MastersMove[];
  /** Master Games that went on with a move not listed. */
  otherMovesGameCount: number;
  topGames: MasterGameRef[];
}

/** A Master Game to replay read-only. ply: where the asked position occurs, if it does. */
export interface MasterGame {
  id: string;
  white: MasterPlayer;
  black: MasterPlayer;
  result: string;
  event: string | null;
  site: string | null;
  date: string | null;
  moves: { san: string; uci: string; fen: string }[];
  ply: number | null;
}

/**
 * A Tablebase verdict for one side, best first. A cursed win and a blessed loss are draws with the
 * 50-move rule; the "maybe" verdicts are wins or losses the tablebase can't time exactly.
 */
export type TablebaseVerdict = 'win' | 'cursedWin' | 'maybeWin' | 'draw' | 'unknown' | 'maybeLoss' | 'blessedLoss' | 'loss';

/** A move with its Tablebase verdict, from the side that plays it. Distances are in half-moves, positive when winning. */
export interface TablebaseMove extends BoardMove {
  category: TablebaseVerdict;
  dtz: number | null;
  dtm: number | null;
  zeroing: boolean;
}

/** The Tablebase verdict for a position (category for the side to move); applicable only with up to 7 pieces. */
export interface Tablebase {
  applicable: boolean;
  available: boolean;
  message: string | null;
  category: TablebaseVerdict | null;
  outcome: string | null;
  dtz: number | null;
  dtm: number | null;
  /** Best first. */
  moves: TablebaseMove[];
}

export interface PositionSearchResult {
  /** Games that reached the position. */
  gameCount: number;
  /** The newest of them (at most 200). */
  games: PositionGame[];
}

/** The Owner's score over some Games, from the Owner's side. percent: a draw counts half. */
export interface Score {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  percent: number;
}

export interface PlayerDetails {
  id: number;
  name: string;
  fideId: string | null;
}

/** A row of the Players list. lastDate: the newest dated Game against them. title: from the newest Game that gives one. */
export interface PlayerRow extends PlayerDetails {
  score: Score;
  lastDate: string | null;
  title: string | null;
}

/** A rating at a (possibly partial) date, from one Game. */
export interface RatingPoint {
  date: string;
  elo: number;
  gameId: number;
}

export interface OpeningScore {
  eco: string | null;
  name: string | null;
  score: Score;
}

/** A Player's Dossier. ratingHistory leaves out unrated and undated Games; games are newest first. */
export interface Dossier {
  player: PlayerDetails;
  score: Score;
  ratingHistory: RatingPoint[];
  openings: OpeningScore[];
  games: GameSummary[];
}

/** An Event (tournament, league, match) with the Owner's figures in it. Dates may be partial. */
export interface TournamentRow {
  id: number;
  name: string;
  from: string | null;
  to: string | null;
  score: Score;
  /** Over rated Opponents only. */
  averageOpponentElo: number | null;
  /** The Owner's performance rating (FIDE's method) against rated Opponents; null without any. */
  performance: number | null;
}

export interface Tournament extends TournamentRow {
  /** In round order. */
  games: GameSummary[];
}

/** The Owner's play in one phase of the analysed Games. */
export interface PhaseFigures {
  phase: 'opening' | 'middlegame' | 'endgame';
  /** The Owner's moves in that phase, book moves included. */
  moves: number;
  accuracy: number | null;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
}

export type OwnerOpeningScore = OpeningScore & { ownerColour: OwnerColour; games: GameSummary[] };

/** The Owner's statistics over the Games the filters keep. */
export interface OwnerStatistics {
  score: Score;
  white: Score;
  black: Score;
  /** By ECO and colour, most played first, each with its Games, newest first. */
  openings: OwnerOpeningScore[];
  /** The Owner's own Elo per Game; unrated and undated Games left out. */
  ratingHistory: RatingPoint[];
  /** Over rated Opponents only; null when there are none. */
  averageOpponentElo: number | null;
  ratedOpponentGames: number;
  highlights: Highlights;
  /** Opening, middlegame and endgame over the analysed Games. */
  phases: PhaseFigures[];
  analysedGames: number;
}

/** Games in a row, oldest to newest; from and to are the first and last Game's dates. */
export interface Streak {
  games: number;
  from: string;
  to: string;
}

/**
 * The Owner's standout Games and runs; each null when no Game qualifies. Elo ones only count
 * Games where the Opponent's Elo is recorded.
 */
export interface Highlights {
  /** The highest-rated Opponent beaten. */
  bestWin: GameSummary | null;
  /** The highest-rated Opponent held to a draw. */
  bestDraw: GameSummary | null;
  /** The lowest-rated Opponent lost to. */
  worstLoss: GameSummary | null;
  /** The win with the largest Elo gap in the Opponent's favour. */
  biggestUpset: { game: GameSummary; eloGap: number } | null;
  bestAccuracy: { game: GameSummary; accuracy: number } | null;
  longestWinningStreak: Streak | null;
  longestUnbeatenStreak: Streak | null;
}

/** Whose classified moves Game Analysis shows: the Owner's or the Opponent's. */
export type MistakeSide = 'mine' | 'opponent';

/** Whether the move at this ply (1 = White's first move) was played by the given side. */
export function playedBy(ply: number, side: MistakeSide, ownerColour: OwnerColour): boolean {
  const white = ply % 2 === 1;
  return (white === (ownerColour === 'white')) === (side === 'mine');
}

/** A result as the Owner sees it. Stored Games keep the board result (1-0, 0-1, ½-½). */
export type Outcome = 'won' | 'lost' | 'draw';

export const OUTCOMES: { value: Outcome; label: string }[] = [
  { value: 'won', label: 'I won' },
  { value: 'lost', label: 'I lost' },
  { value: 'draw', label: 'Remis' },
];

export function resultFor(outcome: Outcome, ownerColour: OwnerColour): GameResult {
  if (outcome === 'draw') return '1/2-1/2';
  return (outcome === 'won') === (ownerColour === 'white') ? '1-0' : '0-1';
}

export function outcomeOf(result: GameResult | null, ownerColour: OwnerColour | null): Outcome | null {
  if (!result || !ownerColour) return null;
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (ownerColour === 'white') ? 'won' : 'lost';
}

export function resultLabel(result: GameResult): string {
  return result === '1/2-1/2' ? '½-½' : result;
}

export function eloLabel(elo: number | null): string {
  return elo ? String(elo) : 'unrated';
}

/** The first validation message of a ProblemDetails response, or a generic one. */
export function problemMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const errors = error.error?.errors as Record<string, string[]> | undefined;
    const first = errors && Object.values(errors)[0]?.[0];
    if (first) return first;
    if (error.status === 0) return 'The app backend is not reachable.';
  }
  return 'Something went wrong.';
}

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  // Games
  /** The game list; filters and sort as query parameters (see GameListQuery in the backend). */
  listGames(filters: Record<string, string> = {}): Observable<GameSummary[]> {
    return this.http.get<GameSummary[]>('/api/games', { params: filters });
  }
  getGame(id: number): Observable<Game> {
    return this.http.get<Game>(`/api/games/${id}`);
  }
  createGame(details: GameDetails): Observable<Game> {
    return this.http.post<Game>('/api/games', details);
  }
  updateGame(id: number, details: GameDetails): Observable<Game> {
    return this.http.put<Game>(`/api/games/${id}`, details);
  }
  deleteGame(id: number): Observable<void> {
    return this.http.delete<void>(`/api/games/${id}`);
  }

  // Move tree
  /** Plays several moves from a node; a move already recorded there is followed, not doubled. */
  /** The Engine's move after these moves (UCI, from the start or from `fen`), at an Elo (null: full strength). */
  engineMove(moves: string[], elo: number | null, fen: string | null = null): Observable<{ uci: string; san: string }> {
    return this.http.post<{ uci: string; san: string }>('/api/engine/move', { moves, elo, fen });
  }
  addLine(gameId: number, parentId: number | null, moves: string[]): Observable<{ nodeId: number; game: Game }> {
    return this.http.post<{ nodeId: number; game: Game }>(`/api/games/${gameId}/moves/line`, { parentId, moves });
  }
  /** Gives a Game without moves the moves, Variations and Annotations of one Game's PGN. */
  loadPgn(gameId: number, pgn: string): Observable<Game> {
    return this.http.post<Game>(`/api/games/${gameId}/moves/pgn`, { pgn });
  }
  promote(gameId: number, nodeId: number): Observable<Game> {
    return this.http.post<Game>(`/api/games/${gameId}/moves/${nodeId}/promote`, null);
  }
  deleteVariation(gameId: number, nodeId: number): Observable<Game> {
    return this.http.delete<Game>(`/api/games/${gameId}/moves/${nodeId}/variation`);
  }
  deleteFromHere(gameId: number, nodeId: number): Observable<Game> {
    return this.http.delete<Game>(`/api/games/${gameId}/moves/${nodeId}`);
  }
  setComment(gameId: number, nodeId: number, text: string): Observable<Game> {
    return this.http.put<Game>(`/api/games/${gameId}/moves/${nodeId}/comment`, { text });
  }
  setNags(gameId: number, nodeId: number, nags: number[]): Observable<Game> {
    return this.http.put<Game>(`/api/games/${gameId}/moves/${nodeId}/nags`, { nags });
  }

  // Autocomplete
  searchEvents(search: string): Observable<Named[]> {
    return this.http.get<Named[]>('/api/events', { params: { search } });
  }
  /** Events that have Games, the most recently used first: suggestions for the Event field. */
  recentEvents(search: string): Observable<Named[]> {
    return this.http.get<Named[]>('/api/events', { params: { search, recent: true } });
  }
  /** Every tournament (Event with Games), the latest first. */
  tournaments(): Observable<TournamentRow[]> {
    return this.http.get<TournamentRow[]>('/api/tournaments');
  }
  tournament(id: number): Observable<Tournament> {
    return this.http.get<Tournament>(`/api/tournaments/${id}`);
  }
  /** Puts the Games into the Event of that name (created if new); an empty name takes them out of any Event. */
  setEvent(gameIds: number[], event: string): Observable<{ updated: number; event: Named | null }> {
    return this.http.put<{ updated: number; event: Named | null }>('/api/games/event', { gameIds, event });
  }
  searchSites(search: string): Observable<string[]> {
    return this.http.get<string[]>('/api/sites', { params: { search } });
  }
  searchTags(search: string): Observable<Named[]> {
    return this.http.get<Named[]>('/api/tags', { params: { search } });
  }

  // Players
  searchPlayers(search: string): Observable<Player[]> {
    return this.http.get<Player[]>('/api/players', { params: { search } });
  }
  /** Every Player (matching the search) with the Owner's score against them. */
  playerOverview(search = ''): Observable<PlayerRow[]> {
    return this.http.get<PlayerRow[]>('/api/players/overview', { params: { search } });
  }
  /** filters: from, to (partial dates), as in the game list. */
  ownerStatistics(filters: Record<string, string>): Observable<OwnerStatistics> {
    return this.http.get<OwnerStatistics>('/api/statistics/owner', { params: filters });
  }
  dossier(playerId: number): Observable<Dossier> {
    return this.http.get<Dossier>(`/api/players/${playerId}/dossier`);
  }
  updatePlayer(playerId: number, details: { name: string; fideId: string }): Observable<Player> {
    return this.http.put<Player>(`/api/players/${playerId}`, details);
  }

  // Research
  openingTree(fen: string): Observable<OpeningTree> {
    return this.http.get<OpeningTree>('/api/research/tree', { params: { fen } });
  }
  /** Games whose main line reached the position. */
  searchPosition(fen: string): Observable<PositionSearchResult> {
    return this.http.get<PositionSearchResult>('/api/research/search', { params: { fen } });
  }

  /** The Masters source (Lichess) for a position. Unavailability comes back as data, not an error. */
  masters(fen: string): Observable<Masters> {
    return this.http.get<Masters>('/api/research/masters', { params: { fen } });
  }
  /** The Tablebase verdict for a position (Lichess). Unavailability comes back as data, not an error. */
  tablebase(fen: string): Observable<Tablebase> {
    return this.http.get<Tablebase>('/api/research/tablebase', { params: { fen } });
  }
  /** A Master Game from Lichess; with a FEN, ply says where that position occurs in it. */
  masterGame(id: string, fen?: string): Observable<MasterGame> {
    return this.http.get<MasterGame>(`/api/research/masters/games/${encodeURIComponent(id)}`, { params: fen ? { fen } : {} });
  }

  // Repertoire
  deviation(gameId: number): Observable<Deviation> {
    return this.http.get<Deviation>(`/api/games/${gameId}/deviation`);
  }
  /** The Owner's own Deviations; the filters are the game list's. */
  ownerDeviations(filters: Record<string, string>): Observable<OwnerDeviation[]> {
    return this.http.get<OwnerDeviation[]>('/api/repertoire/deviations', { params: filters });
  }
  // Mistake Training
  mistakeTrainingSummary(): Observable<TrainingSummary> {
    return this.http.get<TrainingSummary>('/api/training/mistakes');
  }
  nextMistake(): Observable<MistakeItem | null> {
    return this.http.get<MistakeItem | null>('/api/training/mistakes/next');
  }
  /** Moves other than the best one are judged by the Engine, which takes a moment. */
  answerMistake(itemId: number, move: string): Observable<MistakeAnswer> {
    return this.http.post<MistakeAnswer>(`/api/training/mistakes/${itemId}/answer`, { move });
  }

  // Repertoire Training
  /** Items due today and in all; keeps the items in step with the Repertoire. */
  repertoireTrainingSummary(): Observable<TrainingSummary> {
    return this.http.get<TrainingSummary>('/api/training/repertoire');
  }
  /** The item due first, or null when nothing is due today. */
  nextRepertoireItem(): Observable<RepertoireTrainingItem | null> {
    return this.http.get<RepertoireTrainingItem | null>('/api/training/repertoire/next');
  }
  answerRepertoireItem(itemId: number, move: string): Observable<TrainingAnswer> {
    return this.http.post<TrainingAnswer>(`/api/training/repertoire/${itemId}/answer`, { move });
  }

  repertoire(side: OwnerColour): Observable<Repertoire> {
    return this.http.get<Repertoire>(`/api/repertoire/${side}`);
  }
  /** Plays the moves (UCI) from a node (null: the start); moves already there are followed, so lines merge. */
  addRepertoireLine(side: OwnerColour, parentId: number | null, moves: string[]): Observable<{ nodeId: number; repertoire: Repertoire }> {
    return this.http.post<{ nodeId: number; repertoire: Repertoire }>(`/api/repertoire/${side}/lines`, { parentId, moves });
  }
  deleteRepertoireFrom(side: OwnerColour, nodeId: number): Observable<Repertoire> {
    return this.http.delete<Repertoire>(`/api/repertoire/${side}/nodes/${nodeId}`);
  }
  deleteRepertoireVariation(side: OwnerColour, nodeId: number): Observable<Repertoire> {
    return this.http.delete<Repertoire>(`/api/repertoire/${side}/nodes/${nodeId}/variation`);
  }
  promoteRepertoire(side: OwnerColour, nodeId: number): Observable<Repertoire> {
    return this.http.post<Repertoire>(`/api/repertoire/${side}/nodes/${nodeId}/promote`, null);
  }
  setRepertoireComment(side: OwnerColour, nodeId: number, text: string): Observable<Repertoire> {
    return this.http.put<Repertoire>(`/api/repertoire/${side}/nodes/${nodeId}/comment`, { text });
  }

  // Settings
  getSettings(): Observable<Settings> {
    return this.http.get<Settings>('/api/settings');
  }
  saveSettings(settings: SaveSettings): Observable<Settings> {
    return this.http.put<Settings>('/api/settings', settings);
  }
  /** Stores the Lichess token (encrypted, outside the Collection); an empty one removes it. */
  saveLichessToken(token: string): Observable<{ hasLichessToken: boolean }> {
    return this.http.put<{ hasLichessToken: boolean }>('/api/settings/lichess-token', { token });
  }

  // Engines
  getEngine(): Observable<Engine> {
    return this.http.get<Engine>('/api/engine');
  }
  /** Queues Game Analysis of one Game; secondsPerMove overrides the time per position from Settings. */
  analyseGame(gameId: number, secondsPerMove?: number): Observable<AnalysisQueue> {
    return this.http.post<AnalysisQueue>(`/api/games/${gameId}/analysis`, { secondsPerMove: secondsPerMove ?? null });
  }
  queueAnalysis(gameIds: number[], secondsPerMove?: number): Observable<AnalysisQueue> {
    return this.http.post<AnalysisQueue>('/api/analysis/queue', { gameIds, secondsPerMove: secondsPerMove ?? null });
  }
  analysisQueue(): Observable<AnalysisQueue> {
    return this.http.get<AnalysisQueue>('/api/analysis/queue');
  }
  cancelAnalysis(): Observable<AnalysisQueue> {
    return this.http.delete<AnalysisQueue>('/api/analysis/queue');
  }
  /** Copies a classified move into the Game: its symbol (unless one is set) and the Engine line as a Variation. */
  copyAssessedMove(gameId: number, ply: number): Observable<CopyResult> {
    return this.http.post<CopyResult>(`/api/games/${gameId}/assessment/moves/${ply}/copy`, null);
  }
  /** 404 when the Game has no Engine Assessment. */
  getAssessment(gameId: number): Observable<EngineAssessment> {
    return this.http.get<EngineAssessment>(`/api/games/${gameId}/assessment`);
  }
  /** Saving a path starts the program once to check it is a UCI engine. */
  saveEngine(engine: EngineForm): Observable<Engine> {
    return this.http.put<Engine>('/api/engine', engine);
  }
  /**
   * Opens the Windows "Open" dialog on this PC (the backend shows it, as a browser can't say where a
   * file is) and answers with the chosen program's path; null when cancelled.
   */
  browseProgram(currentPath: string): Observable<{ path: string | null }> {
    return this.http.post<{ path: string | null }>('/api/engine/browse', { currentPath });
  }

  // Backups
  backupStatus(): Observable<BackupStatus> {
    return this.http.get<BackupStatus>('/api/backups');
  }
  /** An empty folder means the default. */
  setBackupFolder(folder: string): Observable<BackupStatus> {
    return this.http.put<BackupStatus>('/api/backups/folder', { folder });
  }
  backUpNow(): Observable<BackupStatus> {
    return this.http.post<BackupStatus>('/api/backups', null);
  }
}
