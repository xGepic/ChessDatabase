// Chess Database website: the Game's pieces from ply to ply, and the drawings of board, marks and graph.
// The same drawings serve the still pictures and, as textures, the 3D board (scene.js).
import { FENS, PLIES, WHITE } from './data.js';

export const N = PLIES.length;
/** "e4" as 0…63, a1 first. */
export const square = s => s.charCodeAt(0) - 97 + (s.charCodeAt(1) - 49) * 8;
const parse = fen => {
  const out = [];
  fen.split('/').forEach((row, r) => { let f = 0; for (const ch of row) { if (ch >= '1' && ch <= '8') f += +ch; else out.push([ch, (7 - r) * 8 + f++]); } });
  return out;
};
/** The 32 pieces by their letter (upper case is White), in the order of the start position. */
export const PIECES = parse(FENS[0]).map(p => p[0]);
/** TRACK[ply][piece]: the square the piece stands on after that ply, or -1 once it is taken. */
// shortcut: no en passant and no promotion, this Game has neither; site.js checks every position against its FEN, so a Game that needs them fails there
export const TRACK = (() => {
  let cur = parse(FENS[0]).map(p => p[1]);
  const all = [cur];
  for (const { uci } of PLIES) {
    const from = square(uci), to = square(uci.slice(2)), king = /k/i.test(PIECES[cur.indexOf(from)]) && Math.abs(to - from) === 2;
    cur = cur.map(s => s === to ? -1 : s === from ? to : s);
    if (king) cur[cur.indexOf(to > from ? from + 3 : from - 4)] = to > from ? from + 1 : from - 1;   // castling: the rook jumps over the king
    all.push(cur);
  }
  return all;
})();
/** A tracked position written like a FEN's first field, to compare with the recorded one. */
export const fenOf = ply => {
  const at = new Map(TRACK[ply].map((s, i) => [s, PIECES[i]]));
  return [7, 6, 5, 4, 3, 2, 1, 0].map(r => { let row = '', gap = 0; for (let f = 0; f < 8; f++) { const p = at.get(r * 8 + f); if (p) { row += (gap || '') + p; gap = 0; } else gap++; } return row + (gap || ''); }).join('/');
};

const LIGHT = '#e8cfa4', DARK = '#8e5d3d';
export const MARK = { great: ['#8fc29a', '!'], blunder: ['#e85a3f', '??'] };
const xy = (sq, S) => [(sq % 8) * S / 8, (7 - (sq >> 3)) * S / 8];
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

/** The twelve piece drawings (pieces/, the app's Maestro set), keyed by the piece's letter. */
export const loadPieces = () => Promise.all([...'PNBRQKpnbrqk'].map(async ch => {
  const img = new Image(); img.src = new URL(`pieces/${ch < 'a' ? 'w' : 'b'}${ch.toUpperCase()}.svg`, import.meta.url);
  await img.decode();
  return [ch, img];
})).then(Object.fromEntries);

/** The empty board: wood in two tones with a faint grain, the coordinates in the edge squares. */
export function drawBoard(x, S) {
  const q = S / 8;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let sq = 0; sq < 64; sq++) {
    const [px, py] = xy(sq, S), dark = (sq + (sq >> 3)) % 2 === 0;
    x.fillStyle = dark ? DARK : LIGHT; x.fillRect(px, py, q, q);
    x.save(); x.beginPath(); x.rect(px, py, q, q); x.clip();
    x.strokeStyle = dark ? 'rgba(40,20,8,.16)' : 'rgba(120,80,40,.13)'; x.lineWidth = S / 700;
    for (let i = 0; i < 7; i++) {   // the grain runs along the files
      const gx = px + rnd() * q, bend = (rnd() - .5) * q * .12;
      x.beginPath(); x.moveTo(gx, py); x.quadraticCurveTo(gx + bend, py + q / 2, gx - bend * .5, py + q); x.stroke();
    }
    x.restore();
  }
  x.font = `700 ${q * .17}px Manrope, sans-serif`; x.textBaseline = 'alphabetic';
  for (let i = 0; i < 8; i++) {
    x.fillStyle = i % 2 ? DARK : LIGHT; x.textAlign = 'left'; x.fillText(8 - i, q * .06, i * q + q * .2);
    x.fillStyle = i % 2 ? LIGHT : DARK; x.textAlign = 'right'; x.fillText('abcdefgh'[i], (i + 1) * q - q * .06, S - q * .07);
  }
}

/** Under the pieces: the squares of the last move, and a blundered move's square in red. */
export function drawUnder(x, S, { last, bad }) {
  const q = S / 8;
  x.clearRect(0, 0, S, S);
  for (const sq of last || []) { const [px, py] = xy(sq, S); x.fillStyle = 'rgba(236,198,90,.42)'; x.fillRect(px, py, q, q); }
  if (bad !== undefined) { const [px, py] = xy(bad, S); x.fillStyle = 'rgba(232,90,63,.6)'; x.fillRect(px, py, q, q); }
}

/** Over the pieces: the Engine's arrow for the better move, and the marks at the corner of a move's square. */
export function drawOver(x, S, { arrow, badges }) {
  const q = S / 8;
  x.clearRect(0, 0, S, S);
  if (arrow) {
    const [ax, ay] = xy(arrow[0], S).map(v => v + q / 2), [bx, by] = xy(arrow[1], S).map(v => v + q / 2);
    const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, head = q * .42, w = q * .17;
    x.globalAlpha = .9; x.fillStyle = x.strokeStyle = '#2f9a6c'; x.lineWidth = w; x.lineCap = 'round';
    x.beginPath(); x.moveTo(ax + ux * q * .3, ay + uy * q * .3); x.lineTo(bx - ux * head, by - uy * head); x.stroke();
    x.beginPath(); x.moveTo(bx + ux * q * .08, by + uy * q * .08);
    x.lineTo(bx - ux * head - uy * head * .55, by - uy * head + ux * head * .55); x.lineTo(bx - ux * head + uy * head * .55, by - uy * head - ux * head * .55); x.fill();
    x.globalAlpha = 1;
  }
  for (const [sq, kind] of badges || []) {
    const [px, py] = xy(sq, S), r = q * .2, cx = px + q - r * .55, cy = py + r * .55;
    x.fillStyle = 'rgba(20,12,8,.35)'; x.beginPath(); x.arc(cx, cy + r * .12, r * 1.06, 0, 7); x.fill();
    x.fillStyle = MARK[kind][0]; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    x.fillStyle = '#1d1815'; x.font = `800 ${r * 1.15}px Manrope, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(MARK[kind][1], cx, cy + r * .06);
  }
}

/** A whole position as a flat picture: board, tints, pieces with a short shadow, marks. */
export function drawPosition(x, S, imgs, ply, marks = {}) {
  const q = S / 8, [layer, lx] = canvas(S, S);
  drawBoard(x, S);
  drawUnder(lx, S, marks); x.drawImage(layer, 0, 0);
  TRACK[ply].forEach((sq, i) => {
    if (sq < 0) return;
    const [px, py] = xy(sq, S);
    x.fillStyle = 'rgba(30,16,8,.22)'; x.beginPath(); x.ellipse(px + q / 2, py + q * .9, q * .3, q * .07, 0, 0, 7); x.fill();
    x.drawImage(imgs[PIECES[i]], px, py, q, q);
  });
  drawOver(lx, S, marks); x.drawImage(layer, 0, 0);
}

/** The app's graph: White's winning chances over the Game as a cream area, drawn up to `upTo` plies, with a dot on each marked move. */
export function drawGraph(x, w, h, upTo) {
  x.clearRect(0, 0, w, h);
  const px = i => i / N * w, py = v => h - v / 100 * h;
  x.strokeStyle = 'rgba(239,230,216,.16)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
  if (upTo <= 0) return;
  const last = Math.min(N, Math.floor(upTo)), part = Math.min(N, upTo) - last;
  const at = t => { const i = Math.min(N, Math.floor(t)), f = t - i; return WHITE[i] + ((WHITE[Math.min(N, i + 1)] ?? WHITE[i]) - WHITE[i]) * f; };
  x.beginPath(); x.moveTo(0, h); x.lineTo(0, py(WHITE[0]));
  for (let i = 1; i <= last; i++) x.lineTo(px(i), py(WHITE[i]));
  if (part > 0) x.lineTo(px(last + part), py(at(last + part)));
  x.lineTo(px(last + part), h); x.closePath();
  x.fillStyle = '#d9cdb9'; x.fill();
  PLIES.forEach((p, i) => {
    if (!p.mark || i + 1 > upTo) return;
    x.fillStyle = MARK[p.mark][0]; x.strokeStyle = '#302823'; x.lineWidth = 2;
    x.beginPath(); x.arc(px(i + 1), py(WHITE[i + 1]), 5, 0, 7); x.fill(); x.stroke();
  });
}
