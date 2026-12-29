// Chess Database website: the 3D scene. One wooden demonstration board with its 32 flat pieces stands in the slot the page
// gives it; the pieces slide to where the story's ply puts them. 1 world unit = 1 CSS px at z = 0. Nothing is lit: the shadows are drawn.
import * as THREE from './vendor/three.module.min.js';
import { TRACK, PIECES, canvas as make, drawBoard, drawUnder, drawOver } from './board.js';

const FOV = 30, S = 1024, FLY = .9;   // the board's texture size, and the seconds of its flight to the closing section
const $ = s => document.querySelector(s);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const at = sq => [(sq % 8 + .5) / 8 - .5, ((sq >> 3) + .5) / 8 - .5];   // a square's centre on a board one unit wide

export function start({ canvas, imgs, frame, marksOf }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, 50, 20000);
  const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
  // Drawn in a fixed order instead of by depth: slab, board, tints, shadows, pieces, marks.
  const mat = o => new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, ...o });
  const plane = (size, o, order, z = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat(o)); m.renderOrder = order; m.position.z = z; return m; };

  // two drawn shadows: a round one under each piece, a square one under the board
  const [sc, sx] = make(128, 128), g = sx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(12,7,4,.75)'); g.addColorStop(1, 'rgba(12,7,4,0)'); sx.fillStyle = g; sx.fillRect(0, 0, 128, 128);
  const shadowTex = tex(sc);
  const [gc, gx] = make(256, 256);
  gx.shadowColor = 'rgba(8,4,2,.9)'; gx.shadowBlur = 26; gx.fillStyle = 'rgba(8,4,2,.9)'; gx.fillRect(48, 48, 160, 160);

  const board = new THREE.Group();
  const ground = plane(1.6, { map: tex(gc) }, 0, -.1);   // the board fills 160 of its 256 pixels
  const wood = [0x5b3a27, 0x5b3a27, 0x6a4530, 0x3d2619, 0x4a2f20, 0x4a2f20].map(color => new THREE.MeshBasicMaterial({ color, depthTest: false }));   // the slab's sides: the top one catches the light, the bottom one lies in shade
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.03, 1.03, .05), wood); slab.position.z = -.026; slab.renderOrder = 1;
  const [bc, bx] = make(S, S); drawBoard(bx, S);
  const [uc, ux] = make(S, S), [oc, ox] = make(S, S);
  const under = plane(1, { map: tex(uc) }, 3, .001), over = plane(1, { map: tex(oc) }, 8, .02);
  board.add(ground, slab, plane(1, { map: tex(bc) }, 2), under, over);
  scene.add(board);

  const faces = {};
  for (const ch of new Set(PIECES)) { const [c, x] = make(256, 256); x.drawImage(imgs[ch], 0, 0, 256, 256); faces[ch] = tex(c); }
  const pieces = PIECES.map(ch => {
    const shadow = plane(1 / 8, { map: shadowTex }, 4, .002), mesh = plane(1 / 8, { map: faces[ch] }, 5);
    board.add(shadow, mesh);
    return { mesh, shadow, a: 1 };
  });

  let W = 1, H = 1;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.position.z = H / 2 / Math.tan(FOV * Math.PI / 360); cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // A slot's centre and width in world units.
  const box = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 - W / 2, y: H / 2 - (r.top + r.height / 2), w: r.width, top: r.top, bottom: r.bottom }; };
  const slots = Object.fromEntries([...document.querySelectorAll('[data-view]')].map(v => [v.dataset.view, v.querySelector('[data-board]')])), endEl = $('[data-end]');

  let last = performance.now(), cleared = false, key = '', from, time = 1, cur, lean = 1, marks = '';
  renderer.setAnimationLoop(now => {
    const dt = Math.min(Math.max(now - last, 0) / 1000, .1); last = now;   // the first frame's time can lie before the start
    const s = frame(dt), here = box(slots[s.view]), end = box(endEl);
    // The board leaves for the closing section just before its place there comes into view.
    const toEnd = end.top < H * .9, to = toEnd ? end : here;
    if (!toEnd && here.bottom < -H * .3) { if (!cleared) { renderer.clear(); cleared = true; } return; }   // between the story and the closing section nothing is on screen
    cleared = false;

    // It stays in its slot as the page moves, and flies when its slot changes.
    if (key !== (toEnd ? 'end' : 'stage')) { key = toEnd ? 'end' : 'stage'; if (cur) { from = cur; time = 0; } }
    time = Math.min(1, time + dt / FLY);
    const e = sstep(0, 1, time);
    cur = e < 1 ? { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), w: lerp(from.w, to.w, e) } : { x: to.x, y: to.y, w: to.w };
    lean += ((toEnd ? .75 : s.tilt) - lean) * (1 - Math.exp(-dt * 6));   // how far the board leans back: a board on a table at first, upright for the analysis
    board.position.set(cur.x, cur.y + Math.sin(e * Math.PI) * 60, 0); board.scale.setScalar(cur.w);
    board.rotation.set(-(.14 + .5 * lean), .16 * lean, .07 * lean);
    ground.position.set(.015 * lean, -.02 - .06 * lean, -.1); ground.material.opacity = .35 + .4 * lean;

    const m = marksOf(s), mk = JSON.stringify(m);
    if (mk !== marks) { marks = mk; drawUnder(ux, S, m); drawOver(ox, S, m); under.material.map.needsUpdate = over.material.map.needsUpdate = true; }

    const k = 1 - Math.exp(-dt * 11);
    pieces.forEach((it, i) => {
      const sq = TRACK[s.ply][i];
      if (sq >= 0) { const [tx, ty] = at(sq); if (it.x === undefined) { it.x = tx; it.y = ty; } it.tx = tx; it.ty = ty; }
      it.x += (it.tx - it.x) * k; it.y += (it.ty - it.y) * k;
      it.a += ((sq >= 0 ? 1 : 0) - it.a) * (1 - Math.exp(-dt * 9));   // a taken piece fades where it stood
      const lift = Math.min(.07, Math.hypot(it.tx - it.x, it.ty - it.y) * .5);   // a moving piece is off the board until it arrives
      it.mesh.visible = it.shadow.visible = it.a > .01;
      it.mesh.position.set(it.x, it.y, .008 + lift); it.mesh.scale.setScalar(1 + lift * 2.2); it.mesh.material.opacity = it.a;
      it.mesh.renderOrder = lift > .002 ? 7 : 5;
      it.shadow.position.set(it.x + .006 + lift * .25, it.y - .012 - lift * .6, .002); it.shadow.scale.setScalar(.95 + lift * 3); it.shadow.material.opacity = it.a * (.5 - lift * 3);
    });
    renderer.render(scene, cam);
  });
}
