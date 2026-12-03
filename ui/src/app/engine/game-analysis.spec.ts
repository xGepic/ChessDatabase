import { signal } from '@angular/core';
import { AssessedMove, EngineAssessment, Game, OwnerColour } from '../api/api';
import { GameAnalysis, GameAnalysisPort } from './game-analysis';

function move(ply: number, nodeId: number | null, classification: AssessedMove['classification'] = null): AssessedMove {
  return { ply, nodeId, san: `m${ply}`, classification, loss: 0, accuracy: 100, bestSan: null, bestLineSan: [], bestLineUci: [], explanation: null };
}

/** 1.e4 (node 11) e5 (12) 2.Qh5? (13, a mistake by White) Nc6?? (14, a blunder by Black) 3.Qxf7 (changed since: no node). */
function assessment(): EngineAssessment {
  return {
    gameId: 1, engineName: 'Stockfish', threads: 1, hashMb: 16, secondsPerMove: 1, analysedAt: '2026-12-01', stale: true,
    whiteAccuracy: 80, blackAccuracy: 40, gameRating: null,
    positions: [0, 1, 2, 3, 4, 5].map((ply) => ({ ply, whitePercent: 50 + ply, cp: ply, mate: null })),
    moves: [move(1, 11), move(2, 12), move(3, 13, 'mistake'), move(4, 14, 'blunder'), move(5, null, 'inaccuracy')],
    rules: { inaccuracyFrom: 5, mistakeFrom: 10, blunderFrom: 15, gameRatingMinSides: 20 },
  };
}

function setUp(ownerColour: OwnerColour = 'white') {
  const game = signal<{ id: number; ownerColour: OwnerColour } | null>({ id: 1, ownerColour });
  const copied: number[] = [];
  const answers = { assessment: assessment() as EngineAssessment | null };
  const port: GameAnalysisPort = {
    getAssessment: () => ({
      subscribe: (o) => (answers.assessment ? o.next(answers.assessment) : o.error({ status: 404 } as never)),
    }),
    analyseGame: () => ({ subscribe: () => undefined }),
    copyAssessedMove: (_, ply) => ({
      subscribe: (o) => {
        copied.push(ply);
        o.next({ copied: 1, game: { id: 1 } as Game });
      },
    }),
  };
  const analysis = new GameAnalysis(port, game, { queued: () => undefined });
  analysis.load(1);
  return { analysis, game, copied, answers };
}

describe('Game Analysis', () => {
  it("marks only the Owner's own moves until switched to the Opponent's", () => {
    const { analysis } = setUp('white');
    expect([...analysis.marks().entries()]).toEqual([[13, 'mistake']]);
    expect(analysis.counts()).toEqual({ mine: 2, opponent: 1 });

    analysis.side.set('opponent');
    expect([...analysis.marks().entries()]).toEqual([[14, 'blunder']]);
    expect(analysis.classified().map((m) => m.ply)).toEqual([4]);
  });

  it('narrows the list, the marks and the counts to one kind of move', () => {
    const { analysis } = setUp('white');
    expect(analysis.kindCounts()).toEqual({ all: 2, great: 0, inaccuracy: 1, mistake: 1, blunder: 0 });

    analysis.kind.set('inaccuracy');
    expect(analysis.classified().map((m) => m.ply)).toEqual([5]);
    expect(analysis.marks().size).toBe(0); // move 5 is no longer in the Game
    expect(analysis.shownMoves().filter((m) => m.classification).map((m) => m.ply)).toEqual([5]);
    expect(analysis.counts()).toEqual({ mine: 1, opponent: 0 });

    analysis.kind.set('blunder');
    expect(analysis.classified()).toEqual([]);
    expect(analysis.counts()).toEqual({ mine: 0, opponent: 1 });

    analysis.side.set('opponent');
    expect([...analysis.marks().entries()]).toEqual([[14, 'blunder']]);
    expect(analysis.kindCounts()).toEqual({ all: 1, great: 0, inaccuracy: 0, mistake: 0, blunder: 1 });
  });

  it('lists a move the Game no longer has but does not mark it', () => {
    const { analysis } = setUp('white');
    expect(analysis.classified().map((m) => m.ply)).toEqual([3, 5]);
    expect(analysis.marks().size).toBe(1);
  });

  it('maps between moves of the Game and analysed plies', () => {
    const { analysis } = setUp();
    expect(analysis.plyOf(null)).toBe(0);
    expect(analysis.plyOf(13)).toBe(3);
    expect(analysis.plyOf(99)).toBeNull();
    expect(analysis.nodeAt(0)).toBeNull();
    expect(analysis.nodeAt(2)).toBe(12);
    expect(analysis.nodeAt(5)).toBeUndefined();
  });

  it('gives the stored evaluation after a move, none off the analysed main line', () => {
    const { analysis } = setUp();
    expect(analysis.evaluationAfter(null)?.ply).toBe(0);
    expect(analysis.evaluationAfter(14)?.whitePercent).toBe(54);
    expect(analysis.evaluationAfter(99)).toBeNull();
  });

  it('copies a move through its port, and says so', () => {
    const { analysis, copied } = setUp();
    analysis.copy(3);
    expect(copied).toEqual([3]);
    expect(analysis.copyMessage()).toBe('Copied into the Game.');
  });

  it("ignores an answer for a Game that is no longer on screen", () => {
    const { analysis, game } = setUp();
    game.set({ id: 2, ownerColour: 'white' });
    analysis.assessment.set(null);
    analysis.load(1);
    expect(analysis.assessment()).toBeNull();
  });

  it('reloads after the queue finished this Game, or shows why it failed', () => {
    const { analysis, answers } = setUp();
    answers.assessment = null;
    analysis.finished({ gameId: 1, error: null } as never);
    expect(analysis.assessment()).toBeNull();
    analysis.finished({ gameId: 1, error: 'The Engine stopped answering.' } as never);
    expect(analysis.error()).toBe('The Engine stopped answering.');
  });
});
