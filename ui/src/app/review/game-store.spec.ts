import { Observable, Subject } from 'rxjs';
import { Game, GameDetails } from '../api/api';
import { GameStore, GameWrites } from './game-store';
import { TreeSession } from './tree-session';

/** A Game with no moves; only what the store and the session read. */
function game(id: number, change: Partial<Game> = {}): Game {
  return {
    id, ownerColour: 'white', opponent: { id: 7, name: 'Huber' }, whiteElo: 1800, blackElo: 1700, result: '1-0', date: null,
    event: null, site: null, round: null, timeControl: null, notes: null, tags: [], opponentTitle: null,
    startFen: 'start', firstMoves: [], nodes: [], ...change,
  } as unknown as Game;
}

/** Every call is recorded and answered when the test says so. */
class FakeApi {
  readonly calls: { name: string; args: unknown[]; answer: Subject<unknown> }[] = [];
  private call<R>(name: string, ...args: unknown[]): Observable<R> {
    const answer = new Subject<unknown>();
    this.calls.push({ name, args, answer });
    return answer as unknown as Observable<R>;
  }
  addLine = (...a: unknown[]) => this.call<{ nodeId: number; game: Game }>('addLine', ...a);
  promote = (...a: unknown[]) => this.call<Game>('promote', ...a);
  deleteVariation = (...a: unknown[]) => this.call<Game>('deleteVariation', ...a);
  deleteFromHere = (...a: unknown[]) => this.call<Game>('deleteFromHere', ...a);
  setComment = (...a: unknown[]) => this.call<Game>('setComment', ...a);
  setNags = (...a: unknown[]) => this.call<Game>('setNags', ...a);
  updateGame = (...a: unknown[]) => this.call<Game>('updateGame', ...a);
  loadPgn = (...a: unknown[]) => this.call<Game>('loadPgn', ...a);
  copyAssessedMove = (...a: unknown[]) => this.call<{ copied: number; game: Game }>('copyAssessedMove', ...a);

  /** Answers the call at that index with a value and completes it. */
  answer(index: number, value: unknown) {
    this.calls[index].answer.next(value);
    this.calls[index].answer.complete();
  }
}

/** Lets queued changes go out (they wait on promises). */
const settle = () => new Promise((resolve) => setTimeout(resolve));

function setUp() {
  const api = new FakeApi();
  const session = new TreeSession<Game>();
  const store = new GameStore(api as unknown as GameWrites, session, (g, port, at) => session.load(g, port, at));
  store.load(game(1), 'end');
  return { api, session, store };
}

describe('the Game store', () => {
  it('sends one change at a time, each after the one before was answered', async () => {
    const { api, store } = setUp();
    store.setComment(1, 10, 'Good idea').subscribe();
    store.setNags(1, 10, [2]).subscribe();
    await settle();
    expect(api.calls.map((c) => c.name)).toEqual(['setComment']);

    api.answer(0, game(1, { notes: 'after the comment' }));
    await settle();
    expect(api.calls.map((c) => c.name)).toEqual(['setComment', 'setNags']);
  });

  it('applies answers in the order the changes were made, so a late one never brings an older Game back', async () => {
    const { api, session, store } = setUp();
    store.setComment(1, 10, 'first').subscribe();
    store.setNags(1, 10, [2]).subscribe();
    await settle();
    api.answer(0, game(1, { notes: 'v1' }));
    await settle();
    api.answer(1, game(1, { notes: 'v2' }));
    await settle();
    expect(session.tree()?.notes).toBe('v2');
  });

  it("completes a Details change from the Game as it is when it goes out, keeping an earlier change's result", async () => {
    const { api, store } = setUp();
    store.updateDetails({ notes: 'Prepared the Caro-Kann' }).subscribe();
    store.updateDetails({ whiteElo: 1850 }).subscribe();
    await settle();
    api.answer(0, game(1, { notes: 'Prepared the Caro-Kann' }));
    await settle();

    const sent = api.calls[1].args[1] as GameDetails;
    expect(sent.whiteElo).toBe(1850);
    expect(sent.notes).toBe('Prepared the Caro-Kann');
  });

  it('sends a change to the Game it was made in, but shows its answer only while that Game is on screen', async () => {
    const { api, session, store } = setUp();
    store.setComment(1, 10, 'typed before leaving').subscribe();
    store.load(game(2), 'end');
    await settle();
    expect(api.calls[0].args.slice(0, 2)).toEqual([1, 10]);

    api.answer(0, game(1, { notes: 'old Game' }));
    await settle();
    expect(session.tree()?.id).toBe(2);
  });

  it('carries on after a change fails', async () => {
    const { api, store } = setUp();
    const errors: unknown[] = [];
    store.setNags(1, 10, [2]).subscribe({ error: (e) => errors.push(e) });
    store.setComment(1, 10, 'still saved').subscribe();
    await settle();
    api.calls[0].answer.error(new Error('Not saved'));
    await settle();
    expect(errors.length).toBe(1);
    expect(api.calls.map((c) => c.name)).toEqual(['setNags', 'setComment']);
  });

  it("queues the board's move changes with the rest", async () => {
    const { api, session, store } = setUp();
    store.setComment(1, 10, 'first').subscribe();
    session.playMove('e2e4');
    await settle();
    expect(api.calls.map((c) => c.name)).toEqual(['setComment']);
    api.answer(0, game(1));
    await settle();
    expect(api.calls.map((c) => c.name)).toEqual(['setComment', 'addLine']);
  });

  it('copies through the queue and shows the changed Game', async () => {
    const { api, session, store } = setUp();
    store.copyAssessedMove(1, 3).subscribe();
    await settle();
    api.answer(0, { copied: 1, game: game(1, { notes: 'copied' }) });
    await settle();
    expect(session.tree()?.notes).toBe('copied');
  });
});
