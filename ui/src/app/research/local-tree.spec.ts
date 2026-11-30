import { MoveTreeView } from '../api/api';
import { INITIAL_FEN } from '../shared/chess';
import { EMPTY_TREE, addLine, allLines, deleteFrom, deleteVariation, promote } from './local-tree';

const sans = (tree: MoveTreeView, ids: number[]) => ids.map((id) => tree.nodes.find((n) => n.id === id)!.san);

/** 1.e4 e5 2.Nf3, with 1...c5 as a Variation to 1...e5. */
function sample(): MoveTreeView {
  let { tree } = addLine(EMPTY_TREE, INITIAL_FEN, null, ['e2e4', 'e7e5', 'g1f3']);
  tree = addLine(tree, INITIAL_FEN, null, ['e2e4', 'c7c5']).tree;
  return tree;
}

describe('the Analysis Board move tree', () => {
  it('adds moves with SAN, position and ply, following moves it already has', () => {
    const tree = sample();
    expect(tree.nodes.length).toBe(4);
    const e4 = tree.nodes.find((n) => n.san === 'e4')!;
    expect(sans(tree, e4.children)).toEqual(['e5', 'c5']);
    expect(tree.nodes.find((n) => n.san === 'Nf3')!.ply).toBe(3);
  });

  it('numbers moves from a set-up position by its FEN', () => {
    const fen = '4k3/8/4K3/8/8/8/8/R7 b - - 0 40';
    const { tree, nodeId } = addLine(EMPTY_TREE, fen, null, ['e8f8', 'a1a8']);
    const last = tree.nodes.find((n) => n.id === nodeId)!;
    expect([last.san, last.ply]).toEqual(['Ra8+', 81]);
  });

  it('refuses an illegal move', () => {
    expect(() => addLine(EMPTY_TREE, INITIAL_FEN, null, ['e2e5'])).toThrow();
  });

  it('promotes a Variation to the main line', () => {
    const tree = sample();
    const c5 = tree.nodes.find((n) => n.san === 'c5')!;
    const promoted = promote(tree, c5.id);
    const e4 = promoted.nodes.find((n) => n.san === 'e4')!;
    expect(sans(promoted, e4.children)).toEqual(['c5', 'e5']);
  });

  it('deletes a Variation, but nothing on the main line', () => {
    const tree = sample();
    const c5 = tree.nodes.find((n) => n.san === 'c5')!;
    const nf3 = tree.nodes.find((n) => n.san === 'Nf3')!;
    expect(deleteVariation(tree, c5.id).nodes.map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(deleteVariation(tree, nf3.id)).toBe(tree);
  });

  it('deletes from a move on, letting the next Variation become the main continuation', () => {
    const tree = sample();
    const e5 = tree.nodes.find((n) => n.san === 'e5')!;
    const left = deleteFrom(tree, e5.id);
    expect(left.nodes.map((n) => n.san)).toEqual(['e4', 'c5']);
    expect(sans(left, left.nodes.find((n) => n.san === 'e4')!.children)).toEqual(['c5']);
  });

  it('lists every line from the start, the main line first', () => {
    expect(allLines(sample())).toEqual([['e2e4', 'e7e5', 'g1f3'], ['e2e4', 'c7c5']]);
  });
});
