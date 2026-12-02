import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { AnalysisUpdate, MoveTreeView } from '../api/api';
import { INITIAL_FEN } from '../shared/chess';
import { EMPTY_TREE, addLine, localPort } from '../research/local-tree';
import { BoardEngine, BoardWorkspace, ENGINE_FOLLOW_MS } from './board-workspace';

/** Records what the board asks of the Engine. */
class FakeEngine implements BoardEngine {
  readonly on = signal(false);
  readonly update = signal<AnalysisUpdate | null>(null);
  readonly calls: string[] = [];
  async analyse(moves: string[], fen: string | null = null) {
    this.calls.push(`analyse ${moves.join(' ')}${fen ? ` from ${fen}` : ''}`);
  }
  async start(moves: string[], fen: string | null = null) {
    this.on.set(true);
    this.calls.push(`start ${moves.join(' ')}${fen ? ` from ${fen}` : ''}`);
  }
  async stop() {
    this.on.set(false);
    this.calls.push('stop');
  }
}

/** The Engine's replies in a game against it, answered when the test says so. */
class FakeOpponent {
  readonly replies = new Subject<{ uci: string; san: string }>();
  engineMove() {
    return this.replies.asObservable();
  }
}

/** A board on 1.e4 e5 2.Nf3 (kept in the browser, as on the Analysis Board). */
function setUp(startFen = INITIAL_FEN, moves = ['e2e4', 'e7e5', 'g1f3']) {
  const engine = new FakeEngine();
  const opponent = new FakeOpponent();
  let rejected = 0;
  const board = TestBed.runInInjectionContext(() => new BoardWorkspace<MoveTreeView>(opponent, engine, () => rejected++));
  const tree = () => board.session.tree() ?? EMPTY_TREE;
  const start = moves.length ? addLine(EMPTY_TREE, startFen, null, moves).tree : EMPTY_TREE;
  board.load(start, localPort(tree, () => board.startFen()), 'end', startFen);
  return { board, engine, opponent, rejected: () => rejected };
}

/** Starts a game against the Engine with the side to move, so it is the Owner's turn. */
function startPlaying(board: BoardWorkspace<MoveTreeView>) {
  board.openPlaySetup();
  board.play.start();
  expect(board.play.playing()).not.toBeNull();
}

describe('the board', () => {
  afterEach(() => vi.useRealTimers());

  it('ends a game against the Engine when it goes anywhere', () => {
    const goes: ((b: BoardWorkspace<MoveTreeView>) => void)[] = [
      (b) => b.goTo(null),
      (b) => b.forward(),
      (b) => b.toEnd(),
      (b) => b.stopExploring(),
      (b) => b.addExploration(),
    ];
    for (const go of goes) {
      const { board } = setUp();
      startPlaying(board);
      go(board);
      expect(board.play.playing()).toBeNull();
    }
  });

  it('switches the Engine off when a game against it starts, and will not switch it on during one', () => {
    const { board, engine } = setUp();
    board.toggleEngine();
    expect(engine.on()).toBe(true);
    startPlaying(board);
    expect(engine.on()).toBe(false);
    board.toggleEngine();
    expect(engine.on()).toBe(false);
  });

  it('moves the Engine with the board once it rests there', () => {
    vi.useFakeTimers();
    const { board, engine } = setUp();
    board.toggleEngine();
    board.goTo(null);
    TestBed.tick();
    board.toEnd();
    TestBed.tick();
    vi.advanceTimersByTime(ENGINE_FOLLOW_MS);
    expect(engine.calls).toEqual(['start e2e4 e7e5 g1f3', 'analyse e2e4 e7e5 g1f3']);
  });

  it('gives the Engine a set-up position with its moves', () => {
    vi.useFakeTimers();
    const fen = '4k3/8/4K3/8/8/8/8/R7 w - - 0 1';
    const { board, engine } = setUp(fen, ['a1a7']);
    board.toggleEngine();
    board.goTo(null);
    TestBed.tick();
    vi.advanceTimersByTime(ENGINE_FOLLOW_MS);
    expect(engine.calls).toEqual([`start a1a7 from ${fen}`, `analyse  from ${fen}`]);
  });

  it('flips with F, switches the Engine with E, and moves with the arrow keys', () => {
    const { board, engine } = setUp();
    expect(board.handleKey('f')).toBe(true);
    expect(board.flipped()).toBe(true);
    expect(board.handleKey('E')).toBe(true);
    expect(engine.on()).toBe(true);
    board.handleKey('ArrowLeft');
    expect(board.current()?.san).toBe('e5');
    expect(board.handleKey('x')).toBe(false);
  });

  it('while playing, ← takes back the last moves instead of leaving the game', () => {
    const { board, opponent } = setUp();
    startPlaying(board); // Black to move after 2.Nf3: the Owner plays Black
    board.boardMove('b8c6');
    opponent.replies.next({ uci: 'f1b5', san: 'Bb5' });
    expect(board.explore().map((s) => s.san)).toEqual(['Nc6', 'Bb5']);

    expect(board.handleKey('ArrowLeft')).toBe(true);
    expect(board.explore()).toEqual([]);
    expect(board.play.playing()).not.toBeNull();
    expect(board.handleKey('Home')).toBe(true); // swallowed: it would leave the game
    expect(board.current()?.san).toBe('Nf3');
  });

  it('puts the board back after a move out of turn in a game against the Engine', () => {
    const { board, rejected } = setUp();
    startPlaying(board);
    board.boardMove('b8c6'); // the Engine is to move now and has not answered
    board.boardMove('g8f6');
    expect(rejected()).toBe(1);
  });

  it('ignores moves from the Opening Tree and Engine lines during a game against the Engine', () => {
    const { board } = setUp();
    startPlaying(board);
    board.treeMove({ uci: 'b8c6', san: 'Nc6', fen: 'x' });
    board.playLine(['b8c6']);
    expect(board.explore()).toEqual([]);
    expect(board.tree()?.nodes.length).toBe(3);
  });
});
