// Chess Database website: what the page shows at each point of the scroll. The 3D scene (scene.js) asks `frame` for it once per frame.
import { FENS, PLIES, WHITE, PAWNS } from './data.js';
import { N, square, fenOf, loadPieces, drawPosition, drawGraph } from './board.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement;
const clamp = v => Math.min(1, Math.max(0, v));
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const TITLE = { de: 'Chess Database: meine Turnierpartien, von Stockfish geprüft', en: 'Chess Database: my tournament games, checked by Stockfish' };
const BLUNDER = PLIES.findIndex(p => p.mark === 'blunder') + 1;   // the ply the story turns on

// What the scroll makes of the story. `p` runs from 0 to 1 through the pinned scene.
const VIEWS = ['enter', 'enter', 'analyse', 'mistake', 'openings'], AT = [.08, .4, .6, .82];
export function scenes(p) {
  const at = AT.filter(v => p >= v).length, view = VIEWS[at];
  const entered = Math.floor(clamp((p - .1) / .26) * N + 1e-9);      // the moves go onto the board one by one
  const sweep = clamp((p - .45) / .12);                               // the Engine goes through the Game from its first position
  const punish = Math.round(clamp((p - .7) / .09) * (N - BLUNDER));  // after the blunder has been looked at, the rest plays out
  const ply = at < 2 ? entered : at === 2 ? Math.round(sweep * N) : at === 3 ? BLUNDER + punish : N;
  return {
    view, step: at - 1, ply, tilt: 1 - sstep(.02, .1, p),
    listed: at < 2 ? entered : N, result: p >= .38,
    assessed: at < 2 ? 0 : at === 2 ? sweep * N : N, done: p >= .58,
    arrow: p >= .63 && p < .7,
    note: [13, 11, 9].find(n => at === 3 && BLUNDER + punish >= n) ?? BLUNDER
  };
}
// Without the 3D scene the four views stand one below the other, each in the state that tells most.
const STILL = { enter: { ply: N, listed: N, result: true, assessed: 0 }, analyse: { ply: N, assessed: N }, mistake: { ply: BLUNDER, listed: N, result: true, assessed: N, arrow: true }, openings: { ply: N, assessed: N }, end: { ply: N, assessed: N } };

/** What lies on the board beside the pieces: the last move's squares, the blunder's square, the mark at the move's corner, the better move's arrow. */
export function marksOf({ ply, assessed, arrow }) {
  if (!ply) return {};
  const { uci, mark, best } = PLIES[ply - 1], to = square(uci.slice(2)), shown = mark && assessed >= ply;
  return { last: [square(uci), to], bad: shown && mark === 'blunder' ? to : undefined, badges: shown ? [[to, mark]] : [], arrow: arrow ? [square(best), square(best.slice(2))] : undefined };
}

const pin = $('[data-pin]'), stage = $('.stage'), fileLine = $('[data-file]'), steps = $('[data-steps]');
const views = $$('[data-view]'), graph = $('[data-graph]').getContext('2d');
let keys = {}, sp;
const once = (key, value, fn) => { if (keys[key] !== value) { keys[key] = value; fn(); } };   // touches the page only when something changed

// One view's parts, set from a state: the move lists, the marks counted so far, the Engine's bar.
function show(view, s) {
  for (const b of $$('[data-moves] b', view)) {
    const ply = +b.dataset.ply, mark = PLIES[ply - 1]?.mark;
    b.classList.toggle('in', ply <= s.listed || (ply > N && !!s.result));
    b.classList.toggle('cur', ply === s.ply && s.listed > 0);
    if (mark) b.classList.toggle(mark, s.assessed >= ply);
  }
  for (const el of $$('[data-count]', view)) {
    const [mark, side] = el.dataset.count.split(' ');
    el.textContent = PLIES.filter((p, i) => p.mark === mark && (i % 2 ? 'b' : 'w') === side && s.assessed >= i + 1).length;
  }
  const bar = $('[data-bar]', view);
  bar.classList.toggle('off', s.assessed < s.ply || !s.assessed);
  bar.style.setProperty('--w', WHITE[s.ply] + '%');
}

// How far the story is scrolled through: the stage stays put while the scene passes behind it.
function progress() {
  const r = pin.getBoundingClientRect(), s = stage.getBoundingClientRect();
  return clamp((s.top - r.top) / (r.height - s.height || 1));
}

// The line under the board: where the story is, in the page's language.
function line(s) {
  const de = html.lang === 'de', num = v => v.toFixed(1).replace('.', de ? ',' : '.'), pawns = v => (v > 0 ? '+' : '') + num(v);
  const label = ply => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}${PLIES[ply - 1].san}`;
  if (s.view === 'enter') return !s.ply ? (de ? 'Ausgangsstellung, Weiß am Zug' : 'Starting position, White to move')
    : s.result ? `<b>1-0</b> · ${de ? 'Schwarz gibt nach sieben Zügen auf' : 'Black resigns after seven moves'}`
    : `<b>${label(s.ply)}</b> · ${de ? 'Zug' : 'move'} ${Math.ceil(s.ply / 2)} ${de ? 'von' : 'of'} 7`;
  if (s.view === 'analyse') return s.done ? `${de ? 'Genauigkeit' : 'Accuracy'} <b>${num(99.7)}\u00a0%</b> ${de ? 'gegen' : 'against'} <b>${num(47.5)}\u00a0%</b>`
    : `Stockfish 19 · ${de ? 'Stellung' : 'position'} ${s.ply + 1} ${de ? 'von' : 'of'} ${N + 1} · <b>${pawns(PAWNS[s.ply])}</b>`;
  if (s.view === 'mistake') return s.ply === BLUNDER ? `<b>${label(BLUNDER)}??</b> · ${de ? 'Bewertung' : 'evaluation'} ${pawns(PAWNS[BLUNDER - 1])} → <b>${pawns(PAWNS[BLUNDER])}</b>`
    : `<b>${label(s.ply)}</b> · ${de ? 'Bewertung' : 'evaluation'} <b>${pawns(PAWNS[s.ply])}</b>`;
  return `<b>B06 Modern Defense</b> · ${de ? '2 Partien mit Weiß' : '2 games as White'} · 50\u00a0%`;
}

// One frame: reads the scroll and updates the current view's lists, numbers, graph and notes.
export function frame(dt) {
  const p = progress();
  sp = sp === undefined ? p : sp + (p - sp) * (1 - Math.exp(-dt * 10));   // a wheel's steps become a glide
  const s = scenes(sp);
  once('ui', [s.view, s.step, s.ply, s.listed, s.result, Math.floor(s.assessed), s.done, s.note].join(), () => {
    for (const el of views) { el.classList.toggle('on', el.dataset.view === s.view); el.classList.toggle('done', s.done); }
    $$('li', steps).forEach((li, i) => li.classList.toggle('on', i === s.step));
    show($(`[data-view="${s.view}"]`), s);
    for (const n of $$('[data-note]')) n.classList.toggle('on', +n.dataset.note === s.note);
  });
  once('graph', Math.round(s.assessed * 16), () => drawGraph(graph, 640, 180, s.assessed));
  once('file', line(s), () => fileLine.innerHTML = keys.file);
  return s;
}

// The still pictures: each view in its telling state, its board painted flat.
function still(imgs) {
  for (const el of views) { el.classList.add('done'); show(el, { listed: 0, ...STILL[el.dataset.view] }); }
  drawGraph(graph, 640, 180, N);
  paint(imgs, STILL);
}
function paint(imgs, states) {
  for (const c of $$('canvas[data-flat]')) { const s = states[c.dataset.flat]; drawPosition(c.getContext('2d'), c.width, imgs, s.ply, marksOf(s)); }
}

function setLang(l) {
  html.lang = l;
  try { localStorage.lang = l; } catch { /* private mode: the choice lasts for this visit */ }
  for (const b of $$('.lang button')) b.setAttribute('aria-pressed', b.dataset.lang === l);
  document.title = TITLE[l];
  // each view is a picture of the app; with the 3D scene only the current one is there to be read out
  const names = { enter: ['Partie', 'Game'], analyse: ['Partieanalyse', 'Game Analysis'], mistake: ['Partieanalyse, Zug 4', 'Game Analysis, move 4'], openings: ['Meine Eröffnungen', 'My openings'] };
  for (const el of views) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', `Chess Database, ${l === 'de' ? 'Ansicht' : 'view'} „${names[el.dataset.view][l === 'de' ? 0 : 1]}“`); }
  delete keys.file;
}
addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
setLang(html.lang === 'de' ? 'de' : 'en');

// Self-check of the Game's pieces and the story's stations, local only.
if (location.hostname === 'localhost') {
  for (let ply = 0; ply <= N; ply++) console.assert(fenOf(ply) === FENS[ply], `the tracked pieces match the recorded position after ply ${ply}`);
  console.assert(scenes(0).ply === 0 && scenes(.37).ply === N && scenes(.39).result, 'the Game is entered from the first move to the result');
  console.assert(scenes(.44).ply === 0 && scenes(.59).ply === N && scenes(.59).done, 'the Engine goes through the Game from the start');
  console.assert(scenes(.65).ply === BLUNDER && scenes(.65).arrow && scenes(.8).ply === N && scenes(.8).note === 13, 'the blunder is looked at, then the rest plays out');
  console.assert(marksOf({ ply: BLUNDER, assessed: N, arrow: true }).arrow?.join() === [square('g8'), square('f6')].join(), 'the better move is drawn from g8 to f6');
}

const gl = html.classList.contains('gl');
if (gl) frame(0);
// The boards need the piece drawings and the page's font.
Promise.all([loadPieces(), ...[500, 700, 800].map(w => document.fonts.load(`${w} 16px Manrope`).catch(() => {}))]).then(([imgs]) => {
  // The 3D scene, where boot.js has chosen it; otherwise each step stands above its view, as a still picture.
  if (!gl) return still(imgs);
  paint(imgs, { ...STILL, enter: { ply: 0 } });   // until the scene draws, the board shows the starting position
  import('./scene.js').then(m => { m.start({ canvas: $('#gl'), imgs, frame, marksOf }); requestAnimationFrame(() => html.classList.add('lit')); })   // "lit": the 3D board is drawn and takes over from the flat one
    .catch(err => { html.classList.replace('gl', 'still'); still(imgs); console.warn('3D is off, the still pictures stay:', err); });   // rare: the layout changes once
});
