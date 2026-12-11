import { Observable, of, throwError } from 'rxjs';
import { Chess } from 'chess.js';
import { MoveNode, MoveTreeView } from '../api/api';
import { nextPly } from '../engine/scores';
import { TreePort } from '../review/tree-session';
import { t } from '../shared/i18n';

/** A move tree with no moves. */
export const EMPTY_TREE: MoveTreeView = { firstMoves: [], nodes: [] };

/**
 * Plays moves (UCI) from a move of the tree (null: the start) and answers with a new tree and the
 * line's last move. A move the tree already has there is followed; the first new one starts a
 * Variation after the moves already there, as in a Game. Throws when a move is not legal.
 */
export function addLine(tree: MoveTreeView, startFen: string, parentId: number | null, moves: string[]): { nodeId: number | null; tree: MoveTreeView } {
  const nodes = new Map(tree.nodes.map((n) => [n.id, { ...n, children: [...n.children] }]));
  const firstMoves = [...tree.firstMoves];
  let nextId = Math.max(0, ...tree.nodes.map((n) => n.id)) + 1;
  let at = parentId;
  for (const uci of moves) {
    const parent = at === null ? null : nodes.get(at)!;
    const siblings = parent ? parent.children : firstMoves;
    const known = siblings.find((id) => nodes.get(id)!.uci === uci);
    if (known !== undefined) {
      at = known;
      continue;
    }
    const before = parent?.fen ?? startFen;
    const chess = new Chess(before);
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); // throws when illegal
    const node: MoveNode = {
      id: nextId++, parentId: at, children: [], ply: parent ? parent.ply + 1 : nextPly(before),
      san: move.san, uci: move.lan, fen: chess.fen(), commentBefore: null, commentAfter: null, nags: [],
    };
    nodes.set(node.id, node);
    siblings.push(node.id);
    at = node.id;
  }
  return { nodeId: at, tree: { firstMoves, nodes: [...nodes.values()] } };
}

/** The first move of the Variation a move is in; null on the main line. */
function variationStart(tree: MoveTreeView, byId: Map<number, MoveNode>, id: number): number | null {
  for (let current: number | null = id; current !== null; current = byId.get(current)!.parentId) {
    const parentId: number | null = byId.get(current)!.parentId;
    const siblings: number[] = parentId === null ? tree.firstMoves : byId.get(parentId)!.children;
    if (siblings[0] !== current) return current;
  }
  return null;
}

/** Makes the move's line the main line: it and each move before it become the first continuation. */
export function promote(tree: MoveTreeView, nodeId: number): MoveTreeView {
  const byId = new Map(tree.nodes.map((n) => [n.id, { ...n, children: [...n.children] }]));
  let firstMoves = [...tree.firstMoves];
  for (let current: number | null = nodeId; current !== null; current = byId.get(current)?.parentId ?? null) {
    const parent = byId.get(current)?.parentId;
    const reorder = (ids: number[]) => [current!, ...ids.filter((id) => id !== current)];
    if (parent === null || parent === undefined) firstMoves = reorder(firstMoves);
    else byId.get(parent)!.children = reorder(byId.get(parent)!.children);
  }
  return { firstMoves, nodes: [...byId.values()] };
}

/** Deletes the move and everything after it; the next Variation there (if any) becomes the main continuation. */
export function deleteFrom(tree: MoveTreeView, nodeId: number): MoveTreeView {
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  const gone = new Set<number>();
  const collect = (id: number) => {
    gone.add(id);
    byId.get(id)?.children.forEach(collect);
  };
  collect(nodeId);
  return {
    firstMoves: tree.firstMoves.filter((id) => !gone.has(id)),
    nodes: tree.nodes.filter((n) => !gone.has(n.id)).map((n) => ({ ...n, children: n.children.filter((id) => !gone.has(id)) })),
  };
}

/** Deletes the whole Variation the move is in, from its first move; nothing on the main line. */
export function deleteVariation(tree: MoveTreeView, nodeId: number): MoveTreeView {
  const start = variationStart(tree, new Map(tree.nodes.map((n) => [n.id, n])), nodeId);
  return start === null ? tree : deleteFrom(tree, start);
}

/** Every line from the start to a last move, the main line first (as a Game would be written). */
export function allLines(tree: MoveTreeView): string[][] {
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  const lines: string[][] = [];
  const walk = (ids: number[], path: string[]) => {
    for (const id of ids) {
      const node = byId.get(id)!;
      const line = [...path, node.uci];
      if (node.children.length) walk(node.children, line);
      else lines.push(line);
    }
  };
  walk(tree.firstMoves, []);
  return lines;
}

/** A {@link TreePort} that changes a tree kept in the browser instead of on the server. */
export function localPort(tree: () => MoveTreeView, startFen: () => string): TreePort<MoveTreeView> {
  const attempt = <R>(change: () => R): Observable<R> => {
    try {
      return of(change());
    } catch {
      return throwError(() => new Error(t('That move is not legal here.')));
    }
  };
  return {
    addLine: (parentId, moves) => attempt(() => addLine(tree(), startFen(), parentId, moves) as { nodeId: number; tree: MoveTreeView }),
    promote: (nodeId) => attempt(() => promote(tree(), nodeId)),
    deleteVariation: (nodeId) => attempt(() => deleteVariation(tree(), nodeId)),
    deleteFrom: (nodeId) => attempt(() => deleteFrom(tree(), nodeId)),
  };
}
