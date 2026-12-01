/* Pixel Village Christmas 2026 - "find your name and walk around".
   Everything is drawn by code on a low-res canvas and scaled up with nearest-neighbour.
   ?demo=1 plays the 30 s promo sequence (1080x1920). ?demo=1&manual=1 waits for window.demoStep(dt). */
(() => {
'use strict';
const Q = new URLSearchParams(location.search);
const DEMO = Q.get('demo') === '1';
const MANUAL = Q.get('manual') === '1';
const LS_KEY = 'pv-xmas26-ornaments';
const DEBUG_WALK = Q.get('debug') === 'walk';

// ---------------------------------------------------------------- utils
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let rnd = mulberry32(DEMO ? 20261225 : (Date.now() & 0x7fffffff));
const srnd = mulberry32(1225); // scenery: identical for everyone
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const norm = h => h.trim().replace(/^@+/, '').toLowerCase();

// ---------------------------------------------------------------- iso world
const N = 24, TW = 8, TH = 4, ZH = 8;
const OX = N * TW + 24, OY = 96;
const WORLD_W = OX * 2, WORLD_H = OY + N * TH * 2 + 40;
function P(x, y, z = 0) { return [(x - y) * TW + OX, (x + y) * TH - z * ZH + OY]; }
function toWorld(sx, sy) { const u = (sx - OX) / TW, v = (sy - OY) / TH; return [(u + v) / 2, (v - u) / 2]; }

const C = {
  bg: '#0d1030', sky: ['#0d1030', '#141a42', '#1c2354', '#262d66'],
  snow: '#c9cef0', snow2: '#bfc4ea', snowHi: '#e4e7ff', snowSh: '#a9aedb', snowL: '#8f95c6', snowR: '#6f74a3',
  dirtL: '#4b3b55', dirtR: '#3a2d45',
  cob: '#9a9cc6', cob2: '#8c8ebb', cobHi: '#b3b5dc', cobD: '#7a7dab',
  woodT: '#a5734c', woodL: '#83532f', woodR: '#603a22', woodD: '#3d2416', plank: '#6e4428',
  roof: '#eef0ff', roof2: '#dadef8', roofR: '#bfc3e6', roofR2: '#aeb2da', eave: '#4a2a1a',
  win: '#ffcf6a', winHi: '#fff0b8', winD: '#d9963a',
  g1: '#2f8048', g2: '#246b3c', g3: '#1a5230', g4: '#123d24', gHi: '#3f9a5a',
  iron: '#2a2838', ironHi: '#434160', stone: '#8a88a8', stoneD: '#66648a',
  gold: '#ffcf4a', goldD: '#d89a2a'
};
const LIGHT_COLS = ['#ff4d5e', '#ffd34d', '#4dd6ff', '#7dff6a', '#ff8ae0', '#ffa04d'];
const ORN_COLS = [
  { name: 'Red', c: '#e8333f', d: '#9c1d27' }, { name: 'Gold', c: '#ffcc33', d: '#b8861a' },
  { name: 'Blue', c: '#3f8cff', d: '#1f4fa8' }, { name: 'Purple', c: '#b05cff', d: '#6c2fae' },
  { name: 'Silver', c: '#e6ebff', d: '#8f96be' }, { name: 'Green', c: '#3ed27a', d: '#1d7d45' }
];

// ---- crisp convex polygon fill (column scan, no anti-aliasing)
function poly(c, pts, col) {
  c.fillStyle = col;
  let minx = 1e9, maxx = -1e9;
  for (const p of pts) { if (p[0] < minx) minx = p[0]; if (p[0] > maxx) maxx = p[0]; }
  const n = pts.length;
  for (let x = Math.floor(minx); x < Math.ceil(maxx); x++) {
    const cx = x + 0.5; let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if (a[0] === b[0]) continue;
      if ((a[0] <= cx && b[0] >= cx) || (b[0] <= cx && a[0] >= cx)) {
        const y = a[1] + (cx - a[0]) / (b[0] - a[0]) * (b[1] - a[1]);
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    const a = Math.round(y0), b = Math.round(y1);
    if (b > a) c.fillRect(x, a, 1, b - a);
  }
}
function px(c, x, y, col, w = 1, h = 1) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
function box(c, x, y, z, w, d, h, top, left, right) {
  poly(c, [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], left);
  poly(c, [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], right);
  poly(c, [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], top);
}
const quadL = (c, yp, x0, x1, z0, z1, col) => poly(c, [P(x0, yp, z0), P(x1, yp, z0), P(x1, yp, z1), P(x0, yp, z1)], col);
const quadR = (c, xp, y0, y1, z0, z1, col) => poly(c, [P(xp, y0, z0), P(xp, y1, z0), P(xp, y1, z1), P(xp, y0, z1)], col);
function disc(c, cx, cy, r, col, sq = 1) { c.fillStyle = col; for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - y * y)) * sq); c.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); } }
function ellipse(c, cx, cy, rx, ry, col) { c.fillStyle = col; for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); c.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2, 1); } }
function mkCanvas(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }

// ---------------------------------------------------------------- map
const walk = []; for (let x = 0; x < N; x++) { walk.push([]); for (let y = 0; y < N; y++) walk[x].push(x >= 4 && x <= 21 && y >= 4 && y <= 21); }
const block = (x0, y0, w, d) => { for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + d; y++) if (walk[x]) walk[x][y] = false; };
const isWalk = (tx, ty) => tx >= 0 && ty >= 0 && tx < N && ty < N && walk[tx][ty];
function canStand(x, y) { const r = 0.18; return isWalk(Math.floor(x - r), Math.floor(y - r)) && isWalk(Math.floor(x + r), Math.floor(y - r)) && isWalk(Math.floor(x - r), Math.floor(y + r)) && isWalk(Math.floor(x + r), Math.floor(y + r)); }

const TREE = { x: 11, y: 11, cx: 12.5, cy: 12.5 };
block(11, 11, 3, 3);
const STALLS = [
  { id: 'cocoa', name: 'Hot Cocoa', x: 5, y: 10, flip: false, verb: 'Buy hot cocoa', item: 'cocoa', icon: '☕', awn: '#c8323c', msg: 'Mmm, hot cocoa! ☕' },
  { id: 'ginger', name: 'Gingerbread', x: 10, y: 5, flip: true, verb: 'Buy gingerbread', item: 'ginger', icon: '🍪', awn: '#2c7a46', msg: 'Crunchy gingerbread! 🍪' },
  { id: 'chest', name: 'Roasted Chestnuts', x: 16, y: 7, flip: true, verb: 'Buy chestnuts', item: 'chest', icon: '🌰', awn: '#c8323c', msg: 'Warm roasted chestnuts! 🌰' },
  { id: 'orn', name: 'Ornaments', x: 7, y: 16, flip: false, verb: 'Pick an ornament', item: null, icon: '🎄', awn: '#3a5bb8', msg: '' },
  { id: 'candy', name: 'Candy Canes', x: 17, y: 14, flip: false, verb: 'Buy a candy cane', item: 'candy', icon: '🍭', awn: '#c8323c', msg: 'Sweet candy cane! 🍭' },
];
for (const s of STALLS) {
  block(s.x, s.y, 2, 2);
  s.stand = s.flip ? [s.x + 2.55, s.y + 1.0] : [s.x + 1.0, s.y + 2.55];
  s.depth = s.x + s.y + 2;
}
const LAMPS = [[9, 9], [15, 9], [9, 15], [5, 15], [19, 11], [13, 19], [19, 18]];
for (const l of LAMPS) block(l[0], l[1], 1, 1);
const SNOWMAN = [5, 19]; block(5, 19, 1, 1);
const PHOTO = { x: 15.5, y: 15.5 };
const HANG_SPOTS = [[14.55, 11.6, 'R'], [14.55, 12.6, 'R'], [14.55, 13.5, 'R'], [11.6, 14.55, 'L'], [12.6, 14.55, 'L'], [13.5, 14.55, 'L']];

// ---- pathfinding (A* + string pulling)
function nearestWalk(tx, ty) {
  tx = clamp(tx, 0, N - 1); ty = clamp(ty, 0, N - 1);
  if (isWalk(tx, ty)) return [tx, ty];
  const seen = new Set([tx + ',' + ty]); const q = [[tx, ty]];
  while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (nx < 0 || ny < 0 || nx >= N || ny >= N || seen.has(k)) continue; if (isWalk(nx, ny)) return [nx, ny]; seen.add(k); q.push([nx, ny]); } }
  return [12, 18];
}
function astar(sx, sy, tx, ty) {
  const key = (x, y) => x * N + y; const g = new Map([[key(sx, sy), 0]]), from = new Map(); const open = [[sx, sy]]; const closed = new Set();
  const hh = (x, y) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  while (open.length) {
    let bi = 0, bf = 1e9; for (let i = 0; i < open.length; i++) { const f = g.get(key(open[i][0], open[i][1])) + hh(open[i][0], open[i][1]); if (f < bf) { bf = f; bi = i; } }
    const [x, y] = open.splice(bi, 1)[0]; const k = key(x, y);
    if (x === tx && y === ty) { const out = [[x, y]]; let c = k; while (from.has(c)) { c = from.get(c); out.unshift([Math.floor(c / N), c % N]); } return out; }
    closed.add(k);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (!isWalk(nx, ny)) continue;
      if (dx && dy && (!isWalk(x + dx, y) || !isWalk(x, y + dy))) continue;
      const nk = key(nx, ny); if (closed.has(nk)) continue; const ng = g.get(k) + (dx && dy ? 1.414 : 1);
      if (!g.has(nk) || ng < g.get(nk)) { if (!g.has(nk)) open.push([nx, ny]); g.set(nk, ng); from.set(nk, k); }
    }
  }
  return null;
}
function los(ax, ay, bx, by) { const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 0.15); for (let i = 1; i <= n; i++) { if (!canStand(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; } return true; }
function pathTo(ch, x, y) {
  let [tx, ty] = [Math.floor(x), Math.floor(y)];
  if (!isWalk(tx, ty) || !canStand(x, y)) { [tx, ty] = nearestWalk(tx, ty); x = tx + 0.5; y = ty + 0.5; }
  let [sx, sy] = [Math.floor(ch.x), Math.floor(ch.y)];
  if (!isWalk(sx, sy)) { [sx, sy] = nearestWalk(sx, sy); ch.x = sx + 0.5; ch.y = sy + 0.5; }
  const tiles = astar(sx, sy, tx, ty); if (!tiles) { ch.path = []; return false; }
  const pts = tiles.slice(1).map(t => [t[0] + 0.5, t[1] + 0.5]); if (pts.length) pts[pts.length - 1] = [x, y]; else pts.push([x, y]);
  const out = []; let cur = [ch.x, ch.y], i = 0;
  while (i < pts.length) { let j = pts.length - 1; while (j > i && !los(cur[0], cur[1], pts[j][0], pts[j][1])) j--; out.push(pts[j]); cur = pts[j]; i = j + 1; }
  ch.path = out; return true;
}

// ---------------------------------------------------------------- static scenery
const houseLights = [], treeLights = [], treeSlots = [], sprites = [];
let staticCv, frontCv, glowSprite;

function buildStatic() {
  staticCv = mkCanvas(WORLD_W, WORLD_H); const c = staticCv.getContext('2d');
  // night sky, ordered-dither bands
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < WORLD_H; y++) {
    const f = clamp(y / 150, 0, 0.999) * (C.sky.length - 1); const i = Math.floor(f), fr = f - i;
    for (let x = 0; x < WORLD_W; x++) { const th = bayer[(y & 3) * 4 + (x & 3)] / 16; c.fillStyle = C.sky[fr > th ? Math.min(i + 1, C.sky.length - 1) : i]; c.fillRect(x, y, 1, 1); }
  }
  for (let i = 0; i < 70; i++) px(c, srnd() * WORLD_W, srnd() * 110, srnd() < 0.3 ? '#fff' : '#8d93c8');
  // distant snowy hills behind the village
  for (let x = 0; x < WORLD_W; x++) { const h = 128 + Math.sin(x / 37) * 9 + Math.sin(x / 13 + 1) * 3; c.fillStyle = '#3a3f78'; c.fillRect(x, h, 1, 80); }
  for (let x = 0; x < WORLD_W; x++) { const h = 146 + Math.sin(x / 23 + 2) * 6; c.fillStyle = '#4c5290'; c.fillRect(x, h, 1, 60); }
  // ground block
  quadL(c, N, 0, N, -1.6, -0.35, C.dirtL); quadR(c, N, 0, N, -1.6, -0.35, C.dirtR);
  quadL(c, N, 0, N, -0.35, 0, C.snowL); quadR(c, N, 0, N, -0.35, 0, C.snowR);
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
    const d = Math.hypot(x + 0.5 - 12.5, y + 0.5 - 12.5);
    const road = (x >= 11 && x <= 13 && y >= 3) || (y >= 11 && y <= 13 && x >= 3);
    const plaza = x >= 4 && y >= 4 && x <= 21 && y <= 21 && (d < 8.6 || road) && srnd() > (d > 7 ? 0.45 : 0.08);
    const pts = [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)];
    if (plaza) {
      poly(c, pts, srnd() < 0.5 ? C.cob : C.cob2);
      const [cx, cy] = P(x + 0.5, y + 0.5);
      for (let k = 0; k < 4; k++) px(c, cx - 5 + srnd() * 9, cy - 2 + srnd() * 4, srnd() < 0.5 ? C.cobHi : C.cobD, 2, 1);
    } else {
      poly(c, pts, srnd() < 0.5 ? C.snow : C.snow2);
      const [cx, cy] = P(x + 0.5, y + 0.5);
      for (let k = 0; k < 3; k++) px(c, cx - 6 + srnd() * 12, cy - 2 + srnd() * 4, srnd() < 0.6 ? C.snowHi : C.snowSh);
    }
  }
  // warm pools of light under lamps (stepped, not blurred)
  for (const [lx, ly] of LAMPS) {
    const [cx, cy] = P(lx + 0.5, ly + 0.5);
    c.globalAlpha = 0.13; for (const r of [26, 18, 11]) { ellipse(c, cx, cy, r, r / 2, '#ffc861'); }
    c.globalAlpha = 1;
  }
  // houses along the back edges (drawn far-to-near)
  const houses = [];
  houses.push({ x: 0, y: 0, w: 4, d: 4, h: 2.4, axis: 'x', rh: 1.8, tint: 0 });
  for (const x of [4, 9, 14, 19]) houses.push({ x, y: 0, w: x === 19 ? 4 : 4.4, d: 3, h: 2 + (x % 3) * 0.2, axis: 'x', rh: 1.5, tint: x % 2 });
  for (const y of [4, 9, 14, 19]) houses.push({ x: 0, y, w: 3, d: y === 19 ? 4 : 4.4, h: 2 + (y % 3) * 0.2, axis: 'y', rh: 1.5, tint: (y + 1) % 2 });
  houses.sort((a, b) => (a.x + a.y) - (b.x + b.y));
  for (const hs of houses) drawHouse(c, hs);
  // front edge: snow banks, little pines, fence (drawn above characters)
  frontCv = mkCanvas(WORLD_W, WORLD_H); const f = frontCv.getContext('2d');
  const fronts = [];
  for (let i = 3; i < 23; i += 1.5) { fronts.push(['fence', 22.6, i]); fronts.push(['fence', i, 22.6]); }
  for (const [x, y] of [[23, 5], [23.1, 10], [22.9, 16.5], [23.2, 21], [5.5, 23], [10, 23.2], [16, 22.9], [21, 23.1], [23.1, 23.1]]) fronts.push(['pine', x, y]);
  fronts.sort((a, b) => (a[1] + a[2]) - (b[1] + b[2]));
  for (const [t, x, y] of fronts) { if (t === 'fence') drawFence(f, x, y); else drawPine(f, x, y, 0.8 + srnd() * 0.4); }
  // snow piles at the back edges of the plaza
  for (let i = 0; i < 26; i++) { const [cx, cy] = P(3.6 + srnd() * 0.4, 3 + srnd() * 19); ellipse(c, cx, cy, 3 + srnd() * 3, 2, C.snowHi); }
  for (let i = 0; i < 26; i++) { const [cx, cy] = P(3 + srnd() * 19, 3.6 + srnd() * 0.4); ellipse(c, cx, cy, 3 + srnd() * 3, 2, C.snowHi); }
  // glow sprite for lanterns
  glowSprite = mkCanvas(41, 41); const gctx = glowSprite.getContext('2d');
  gctx.globalAlpha = 0.16; for (const r of [20, 14, 9, 5]) disc(gctx, 20, 20, r, '#ffbf55');
}

function drawHouse(c, hs) {
  const { x, y, w, d, h, axis, rh } = hs;
  const wl = hs.tint ? '#8a5a35' : C.woodL, wr = hs.tint ? '#664026' : C.woodR;
  box(c, x, y, 0, w, d, h, C.woodT, wl, wr);
  for (let z = 0.45; z < h; z += 0.45) { quadL(c, y + d, x, x + w, z, z + 0.06, '#5f3a22'); quadR(c, x + w, y, y + d, z, z + 0.06, '#4a2c19'); }
  // windows + door on the plaza side
  const win = (face, a, b, z0, z1) => {
    if (face === 'L') { quadL(c, y + d, a - 0.08, b + 0.08, z0 - 0.1, z1 + 0.1, C.woodD); quadL(c, y + d, a, b, z0, z1, C.win); quadL(c, y + d, (a + b) / 2 - 0.04, (a + b) / 2 + 0.04, z0, z1, C.winD); quadL(c, y + d, a, a + 0.12, z1 - 0.15, z1, C.winHi); }
    else { quadR(c, x + w, a - 0.08, b + 0.08, z0 - 0.1, z1 + 0.1, C.woodD); quadR(c, x + w, a, b, z0, z1, C.win); quadR(c, x + w, (a + b) / 2 - 0.04, (a + b) / 2 + 0.04, z0, z1, C.winD); }
  };
  if (axis === 'x') { win('L', x + 0.5, x + 1.2, 0.8, 1.5); win('L', x + w - 1.2, x + w - 0.5, 0.8, 1.5); quadL(c, y + d, x + w / 2 - 0.35, x + w / 2 + 0.35, 0, 1.3, C.woodD); quadL(c, y + d, x + w / 2 - 0.27, x + w / 2 + 0.27, 0, 1.22, '#8e3a2a'); win('R', y + 0.9, y + d - 0.9, 0.8, 1.4); }
  else { win('R', y + 0.5, y + 1.2, 0.8, 1.5); win('R', y + d - 1.2, y + d - 0.5, 0.8, 1.5); quadR(c, x + w, y + d / 2 - 0.35, y + d / 2 + 0.35, 0, 1.3, C.woodD); quadR(c, x + w, y + d / 2 - 0.27, y + d / 2 + 0.27, 0, 1.22, '#2f5a8e'); win('L', x + 0.9, x + w - 0.9, 0.8, 1.4); }
  const o = 0.3, zr = h + rh, ze = h - 0.15;
  let eaveA, eaveB;
  if (axis === 'x') {
    const ym = y + d / 2;
    poly(c, [P(x - o, y - o, ze), P(x + w + o, y - o, ze), P(x + w + o, ym, zr), P(x - o, ym, zr)], C.roofR2);
    poly(c, [P(x + w, y, h), P(x + w, y + d, h), P(x + w, ym, zr - 0.2)], wr);
    const strips = 5;
    for (let i = 0; i < strips; i++) { const t0 = i / strips, t1 = (i + 1) / strips; const yy0 = lerp(y + d + o, ym, t0), yy1 = lerp(y + d + o, ym, t1), z0 = lerp(ze, zr, t0), z1 = lerp(ze, zr, t1); poly(c, [P(x - o, yy0, z0), P(x + w + o, yy0, z0), P(x + w + o, yy1, z1), P(x - o, yy1, z1)], i % 2 ? C.roof2 : C.roof); }
    poly(c, [P(x + w + o, y - o, ze), P(x + w + o, y + d + o, ze), P(x + w + o, ym, zr)], C.roofR);
    quadL(c, y + d + o, x - o, x + w + o, ze - 0.12, ze, C.eave);
    eaveA = P(x - o + 0.2, y + d + o, ze - 0.12); eaveB = P(x + w + o - 0.2, y + d + o, ze - 0.12);
    if (hs.w > 4) { box(c, x + w - 1.3, y + 0.6, zr - 0.9, 0.5, 0.5, 1.1, C.stone, C.stoneD, '#55537a'); box(c, x + w - 1.35, y + 0.55, zr + 0.2, 0.6, 0.6, 0.15, C.roof, C.roof2, C.roofR); }
  } else {
    const xm = x + w / 2;
    poly(c, [P(x - o, y - o, ze), P(x - o, y + d + o, ze), P(xm, y + d + o, zr), P(xm, y - o, zr)], C.roof2);
    poly(c, [P(x, y + d, h), P(x + w, y + d, h), P(xm, y + d, zr - 0.2)], wl);
    const strips = 5;
    for (let i = 0; i < strips; i++) { const t0 = i / strips, t1 = (i + 1) / strips; const xx0 = lerp(x + w + o, xm, t0), xx1 = lerp(x + w + o, xm, t1), z0 = lerp(ze, zr, t0), z1 = lerp(ze, zr, t1); poly(c, [P(xx0, y - o, z0), P(xx0, y + d + o, z0), P(xx1, y + d + o, z1), P(xx1, y - o, z1)], i % 2 ? C.roofR2 : C.roofR); }
    poly(c, [P(x - o, y + d + o, ze), P(x + w + o, y + d + o, ze), P(xm, y + d + o, zr)], C.roof);
    quadR(c, x + w + o, y - o, y + d + o, ze - 0.12, ze, C.eave);
    eaveA = P(x + w + o, y - o + 0.2, ze - 0.12); eaveB = P(x + w + o, y + d + o - 0.2, ze - 0.12);
  }
  garland(c, eaveA, eaveB, houseLights);
}
function garland(c, a, b, lights) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.round(len);
  for (let i = 0; i <= n; i++) {
    const t = i / n; const sag = Math.sin(t * Math.PI * Math.max(1, Math.round(len / 14))) * 1.6;
    const gx = lerp(a[0], b[0], t), gy = lerp(a[1], b[1], t) + Math.abs(sag);
    px(c, gx, gy, (i % 3) ? C.g3 : C.g2, 1, 2);
    if (i % 3 === 1) lights.push({ x: Math.round(gx), y: Math.round(gy + 2), col: LIGHT_COLS[lights.length % LIGHT_COLS.length], ph: srnd() * 6.28 });
  }
}
function drawFence(c, x, y) { box(c, x, y, 0, 0.18, 0.18, 0.9, C.woodT, C.woodL, C.woodR); box(c, x, y, 0.9, 0.18, 0.18, 0.12, C.snowHi, C.snow, C.snowSh); if (x > 22) box(c, x + 0.02, y, 0.5, 0.12, 1.5, 0.12, C.woodT, C.woodL, C.woodR); else box(c, x, y + 0.02, 0.5, 1.5, 0.12, 0.12, C.woodT, C.woodL, C.woodR); }
function drawPine(c, x, y, s) {
  const [bx, by] = P(x, y); ellipse(c, bx, by, 7 * s, 3 * s, C.snowHi);
  px(c, bx - 1, by - 4 * s, C.woodD, 3, 4 * s);
  const tiers = [[by - 3 * s, 9 * s, 9 * s], [by - 9 * s, 7 * s, 8 * s], [by - 14 * s, 5 * s, 7 * s]];
  for (const [yb, hw, hgt] of tiers) treeTier(c, bx, yb, hw, hgt, true);
}
function treeTier(c, cx, yb, hw, h, small) {
  const pts = [[cx - hw, yb - 2], [cx, yb + hw * 0.22], [cx + hw, yb - 2], [cx + hw * 0.28, yb - h], [cx - hw * 0.28, yb - h]];
  poly(c, pts, C.g1);
  poly(c, [[cx, yb + hw * 0.22], [cx + hw, yb - 2], [cx + hw * 0.28, yb - h], [cx, yb - h]], C.g2);
  poly(c, [[cx + hw * 0.62, yb + hw * 0.08], [cx + hw, yb - 2], [cx + hw * 0.28, yb - h], [cx + hw * 0.2, yb - h]], C.g3);
  if (!small) for (let i = 0; i < hw * h / 9; i++) { const xx = cx - hw * 0.8 + srnd() * hw * 1.6, yy = yb - srnd() * (h - 2); if (inPoly(pts, xx, yy)) px(c, xx, yy, srnd() < 0.55 ? C.g4 : C.gHi); }
  // snow along the lower edge
  for (let xx = Math.ceil(cx - hw); xx < cx + hw; xx++) {
    const t = xx < cx ? (xx - (cx - hw)) / hw : ((cx + hw) - xx) / hw; const ey = yb - 2 + t * (hw * 0.22 + 2);
    if (srnd() < (small ? 0.75 : 0.6)) px(c, xx, ey - 1, xx > cx + hw * 0.5 ? C.snowSh : C.snowHi, 1, srnd() < 0.3 ? 2 : 1);
  }
  return pts;
}
function inPoly(pts, x, y) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; const cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (cr !== 0) { if (s === 0) s = Math.sign(cr); else if (Math.sign(cr) !== s) return false; } } return true; }

// sprites: each drawn on a world-sized scratch canvas, optionally mirrored, then cropped
function makeSprite(draw, flip, depth, extra) {
  const a = mkCanvas(WORLD_W, WORLD_H), ac = a.getContext('2d'); draw(ac);
  let src = a;
  if (flip) { const b = mkCanvas(WORLD_W, WORLD_H), bc = b.getContext('2d'); bc.translate(WORLD_W, 0); bc.scale(-1, 1); bc.drawImage(a, 0, 0); src = b; }
  const d = src.getContext('2d').getImageData(0, 0, WORLD_W, WORLD_H).data;
  let x0 = WORLD_W, y0 = WORLD_H, x1 = 0, y1 = 0;
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) if (d[(y * WORLD_W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const cv = mkCanvas(x1 - x0 + 1, y1 - y0 + 1); cv.getContext('2d').drawImage(src, -x0, -y0);
  return Object.assign({ cv, x: x0, y: y0, w: cv.width, h: cv.height, depth }, extra || {});
}

function buildSprites() {
  // tree
  const [bx, by] = P(TREE.cx, TREE.cy);
  TREE.bx = bx; TREE.by = by;
  const tiers = [[by - 3, 27, 23], [by - 19, 23, 21], [by - 33, 19, 19], [by - 46, 15, 17], [by - 57, 11, 15], [by - 66, 7, 13]];
  const polys = [];
  sprites.push(makeSprite(c => {
    box(c, 11.15, 11.15, 0, 2.7, 2.7, 0.35, C.stone, C.stoneD, '#55537a');
    box(c, 11.3, 11.3, 0.35, 2.4, 2.4, 0.05, C.snowHi, C.snow, C.snowSh);
    // presents around the base
    box(c, 13.15, 11.4, 0.4, 0.5, 0.5, 0.45, '#ff6b78', '#d23a48', '#a82632'); quadL(c, 11.9, 13.35, 13.45, 0.4, 0.85, C.gold);
    box(c, 11.4, 13.2, 0.4, 0.55, 0.45, 0.4, '#6fb6ff', '#3a7fd6', '#2a5fa8'); quadL(c, 13.65, 11.62, 11.72, 0.4, 0.8, '#fff');
    box(c, 13.1, 13.1, 0.4, 0.45, 0.45, 0.5, '#ffe07a', '#e3b23c', '#b8861a');
    px(c, bx - 2, by - 8, C.woodD, 5, 6);
    for (const [yb, hw, h] of tiers) polys.push(treeTier(c, bx, yb, hw, h, false));
    // star
    const sy = by - 81; px(c, bx - 1, sy - 3, C.gold, 3, 7); px(c, bx - 3, sy - 1, C.gold, 7, 3); px(c, bx - 2, sy - 2, C.gold, 5, 5); px(c, bx, sy - 5, C.gold, 1, 11); px(c, bx - 5, sy, C.gold, 11, 1); px(c, bx - 1, sy - 1, '#fff6c0', 2, 2);
  }, false, TREE.cx + TREE.cy, { kind: 'tree' }));
  TREE.star = [bx, by - 81];
  // light strings: arcs parallel to each tier's lower edge
  tiers.forEach(([yb, hw, h], ti) => {
    for (const lift of [4, Math.round(h * 0.55)]) {
      const w = hw * (1 - lift / h * 0.72);
      for (let xx = -w + 2; xx <= w - 2; xx += 4) {
        const t = 1 - Math.abs(xx) / hw; const yy = yb - 2 + t * (hw * 0.22 + 2) - lift;
        treeLights.push({ x: Math.round(bx + xx), y: Math.round(yy), col: LIGHT_COLS[treeLights.length % LIGHT_COLS.length], ph: srnd() * 6.28, i: treeLights.length });
      }
    }
  });
  // ornament slots inside the silhouette, away from lights
  let tries = 0;
  while (treeSlots.length < 110 && tries < 6000) {
    tries++;
    const x = Math.round(bx - 26 + srnd() * 52), y = Math.round(by - 72 + srnd() * 70);
    if (!polys.some(p => inPoly(p, x, y) && inPoly(p, x - 1, y - 2) && inPoly(p, x + 1, y + 1))) continue;
    if (treeLights.some(l => Math.abs(l.x - x) < 2 && Math.abs(l.y - y) < 2)) continue;
    if (treeSlots.some(s => Math.abs(s.x - x) < 4 && Math.abs(s.y - y) < 4)) continue;
    treeSlots.push({ x, y, side: x < bx ? 'L' : 'R' });
  }
  // stalls
  for (const s of STALLS) {
    const lx = s.flip ? s.y : s.x, ly = s.flip ? s.x : s.y;
    const sp = makeSprite(c => drawStall(c, lx, ly, s), s.flip, s.depth, { kind: 'stall', stall: s });
    sprites.push(sp);
    const signW = P(lx + 1, ly + 0.2, 3.05); s.sign = [s.flip ? WORLD_W - signW[0] : signW[0], signW[1]];
    const cnt = P(lx + 1, ly + 1.55, 0.9); s.counter = [s.flip ? WORLD_W - cnt[0] : cnt[0], cnt[1]];
  }
  for (const [x, y] of LAMPS) sprites.push(makeSprite(c => drawLamp(c, x, y), false, x + y + 1, { kind: 'lamp', glow: P(x + 0.5, y + 0.5, 2.62) }));
  sprites.push(makeSprite(c => drawSnowman(c, SNOWMAN[0], SNOWMAN[1]), false, SNOWMAN[0] + SNOWMAN[1] + 1, { kind: 'snowman' }));
  sprites.push(makeSprite(c => {
    const [cx, cy] = P(PHOTO.x, PHOTO.y);
    poly(c, [P(PHOTO.x - 0.5, PHOTO.y - 0.5), P(PHOTO.x + 0.5, PHOTO.y - 0.5), P(PHOTO.x + 0.5, PHOTO.y + 0.5), P(PHOTO.x - 0.5, PHOTO.y + 0.5)], '#a8323c');
    poly(c, [P(PHOTO.x - 0.38, PHOTO.y - 0.38), P(PHOTO.x + 0.38, PHOTO.y - 0.38), P(PHOTO.x + 0.38, PHOTO.y + 0.38), P(PHOTO.x - 0.38, PHOTO.y + 0.38)], '#c8423c');
    px(c, cx - 1, cy - 2, C.gold, 3, 5); px(c, cx - 3, cy - 1, C.gold, 7, 3);
  }, false, -100, { kind: 'mat' }));
}

function drawStall(c, x, y, s) {
  const wd = '#7a4b2f';
  box(c, x + 0.1, y + 0.1, 0, 1.8, 0.25, 2.1, C.woodT, wd, C.woodR);
  box(c, x + 0.1, y + 0.35, 0, 0.18, 1.6, 2.1, C.woodT, wd, C.woodR);
  // vendor behind the counter
  const [vx, vy] = P(x + 1.0, y + 0.95);
  drawCharRaw(c, vx, vy, { coat: s.awn === '#2c7a46' ? '#c8323c' : '#2c7a46', hat: '#fff', skin: '#f2c9a0', scarf: '#ffcf4a', pom: true, face: 'front', flip: false, frame: 0, pose: 'idle', apron: true });
  box(c, x + 1.72, y + 0.35, 0, 0.18, 1.6, 2.1, C.woodT, wd, C.woodR);
  box(c, x + 0.1, y + 1.3, 0, 1.8, 0.55, 0.85, '#b88456', '#8f5c36', '#6a4026');
  quadL(c, y + 1.85, x + 0.1, x + 1.9, 0.3, 0.36, '#6a4026');
  // goods on the counter
  const goods = { cocoa: ['#fff', '#7a3e1e'], ginger: ['#b5652b', '#fff'], chest: ['#6b3a1e', '#e8d8b0'], orn: ['#e8333f', '#ffcc33'], candy: ['#fff', '#e8333f'] }[s.id];
  for (let i = 0; i < 5; i++) { const [gx, gy] = P(x + 0.35 + i * 0.32, y + 1.55, 0.85); px(c, gx - 1, gy - 2, goods[0], 2, 2); px(c, gx - 1, gy - 2, goods[1], 2 - (i % 2), 1); }
  // striped awning
  const zb = 2.35, zf = 1.85, yb = y + 0.05, yf = y + 2.15, n = 6;
  for (let i = 0; i < n; i++) { const xa = x - 0.1 + i * 2.2 / n, xb = x - 0.1 + (i + 1) * 2.2 / n; poly(c, [P(xa, yb, zb), P(xb, yb, zb), P(xb, yf, zf), P(xa, yf, zf)], i % 2 ? '#f4efe6' : s.awn); }
  for (let i = 0; i < n; i++) { const xa = x - 0.1 + i * 2.2 / n, xb = x - 0.1 + (i + 1) * 2.2 / n; poly(c, [P(xa, yf, zf), P(xb, yf, zf), P((xa + xb) / 2, yf, zf - 0.28)], i % 2 ? '#d8d2c8' : s.awn); }
  quadR(c, x + 2.1, yb, yf, zf, zb - 0.02, '#00000000');
  poly(c, [P(x + 2.1, yb, zb), P(x + 2.1, yf, zf), P(x + 2.1, yf, zf - 0.12), P(x + 2.1, yb, zb - 0.12)], C.woodD);
  // snow on the awning
  for (let i = 0; i < 26; i++) { const [sx, sy] = P(x + srnd() * 2.1, yb + 0.1 + srnd() * 0.5, zb - 0.05); px(c, sx, sy, C.snowHi, 2, 1); }
  // sign posts
  box(c, x + 0.25, y + 0.15, 2.1, 0.1, 0.1, 0.8, C.woodT, C.woodD, C.woodD); box(c, x + 1.65, y + 0.15, 2.1, 0.1, 0.1, 0.8, C.woodT, C.woodD, C.woodD);
}
function drawLamp(c, x, y) {
  box(c, x + 0.3, y + 0.3, 0, 0.4, 0.4, 0.2, C.ironHi, C.iron, '#1d1b2a');
  box(c, x + 0.42, y + 0.42, 0.2, 0.16, 0.16, 2.2, C.ironHi, C.iron, '#1d1b2a');
  box(c, x + 0.3, y + 0.3, 2.4, 0.4, 0.4, 0.45, '#fff0b8', '#ffd36b', '#e8a93c');
  box(c, x + 0.25, y + 0.25, 2.85, 0.5, 0.5, 0.1, C.snowHi, C.snow, C.snowSh);
  const [wx, wy] = P(x + 0.5, y + 0.58, 1.6); disc(c, wx, wy, 2, C.g2); px(c, wx - 1, wy - 1, C.g4, 3, 3); px(c, wx, wy - 1, C.g2); px(c, wx - 1, wy + 2, '#e8333f', 3, 1); px(c, wx, wy + 1, '#e8333f');
}
function drawSnowman(c, x, y) {
  const [cx, cy] = P(x + 0.5, y + 0.5);
  ellipse(c, cx, cy, 6, 3, C.snowSh); disc(c, cx, cy - 5, 5, C.snowHi); disc(c, cx + 2, cy - 4, 3, C.snow); disc(c, cx, cy - 12, 4, C.snowHi); disc(c, cx + 1, cy - 11, 2, C.snow);
  disc(c, cx, cy - 17, 3, '#fff'); px(c, cx - 1, cy - 18, '#222'); px(c, cx + 1, cy - 18, '#222'); px(c, cx, cy - 17, '#ff8a2a', 3, 1);
  px(c, cx - 3, cy - 20, '#222', 7, 1); px(c, cx - 2, cy - 24, '#222', 5, 4); px(c, cx - 2, cy - 21, '#c8323c', 5, 1);
  px(c, cx - 3, cy - 14, '#c8323c', 7, 2); px(c, cx + 2, cy - 13, '#c8323c', 2, 4);
  px(c, cx, cy - 10, '#222'); px(c, cx, cy - 7, '#222');
}

// ---------------------------------------------------------------- characters
const COATS = ['#d6404b', '#2f8a52', '#3a6fd1', '#8a4fc2', '#e08a2e', '#2aa6a0', '#c24f8f', '#5a6b8a', '#b5462a', '#3f9a5a'];
const HATS = ['#e8333f', '#ffffff', '#ffcc33', '#3f8cff', '#2c7a46', '#ff8ae0', '#7a4bd1', '#ff7a2a'];
const SKINS = ['#f6d3b3', '#e9b48c', '#c98b5e', '#8d5a3a'];
const HAIRS = ['#3a2416', '#6b3f1e', '#1c1410', '#c8902e'];
const SCARVES = ['#ffffff', '#ffcc33', '#e8333f', '#3ed27a', '#ff8ae0'];

function drawCharRaw(c, x, y, o) {
  x = Math.round(x); y = Math.round(y);
  const b = (o.pose === 'walk' && o.frame % 2) ? -1 : 0;
  const F = (dx, dy, col, w = 1, h = 1) => { c.fillStyle = col; c.fillRect(o.flip ? x - dx - w + 1 : x + dx, y + dy, w, h); };
  c.fillStyle = 'rgba(12,10,40,0.35)'; c.fillRect(x - 3, y - 1, 7, 2); c.fillRect(x - 2, y + 1, 5, 1);
  // legs
  const l1 = o.pose === 'walk' ? (o.frame % 2 ? -1 : 0) : 0, l2 = o.pose === 'walk' ? (o.frame % 2 ? 0 : -1) : 0;
  F(-2, -4 + l1, '#2a2440', 2, 4 + (l1 ? 0 : 0)); F(1, -4 + l2, '#2a2440', 2, 4);
  F(-2, -1 + l1, '#1a1428', 2, 1); F(1, -1 + l2, '#1a1428', 2, 1);
  // coat
  const dk = shade(o.coat, -0.25);
  F(-3, -10 + b, o.coat, 7, 7); F(2, -10 + b, dk, 1, 7); F(-3, -4 + b, dk, 7, 1);
  if (o.apron) F(-2, -8 + b, '#f4efe6', 5, 5);
  else if (o.face === 'front') { F(0, -8 + b, shade(o.coat, 0.25), 1, 1); F(0, -6 + b, shade(o.coat, 0.25), 1, 1); }
  F(-3, -10 + b, o.scarf, 7, 2); if (o.face === 'front') F(1, -8 + b, o.scarf, 2, 3);
  // arms
  if (o.pose === 'hang') { F(-4, -9 + b, dk, 1, 4); F(4, -16 + b, dk, 1, 6); F(4, -17 + b, o.skin, 1, 1); }
  else if (o.pose === 'wave') { F(-4, -9 + b, dk, 1, 4); F(4, -15 + b + (o.frame % 2), dk, 1, 5); F(4, -16 + b + (o.frame % 2), o.skin); }
  else { const a = o.pose === 'walk' ? (o.frame % 2 ? 1 : 0) : 0; F(-4, -9 + b + a, dk, 1, 4); F(4, -9 + b + (1 - a) * (o.pose === 'walk' ? 1 : 0), dk, 1, 4); F(4, -5 + b, o.skin); }
  // head
  F(-2, -15 + b, o.skin, 5, 5);
  if (o.face === 'front') { F(-1, -13 + b, '#1c1428'); F(1, -13 + b, '#1c1428'); F(-2, -12 + b, shade(o.skin, -0.12), 1, 1); F(2, -12 + b, '#ff9aa0'); F(-2, -11 + b, '#ff9aa0'); }
  else { F(-2, -14 + b, o.hair || '#3a2416', 5, 3); }
  // beanie
  F(-3, -16 + b, shade(o.hat, -0.18), 7, 1); F(-2, -18 + b, o.hat, 5, 2); F(-1, -19 + b, o.hat, 3, 1);
  if (o.pom) F(0, -20 + b, '#ffffff');
  // item in hand
  if (o.item) drawItem(c, o.flip ? x - 6 : x + 4, y - 9 + b - (o.sip ? 4 : 0), o.item, o.flip);
}
function drawItem(c, x, y, it, flip) {
  if (it === 'cocoa') { px(c, x, y, '#ffffff', 3, 3); px(c, x, y, '#7a3e1e', 3, 1); px(c, flip ? x - 1 : x + 3, y + 1, '#ffffff'); px(c, x + 1, y + 2, '#e8333f'); }
  else if (it === 'ginger') { px(c, x + 1, y - 1, '#b5652b'); px(c, x, y, '#b5652b', 3, 2); px(c, x, y + 2, '#b5652b'); px(c, x + 2, y + 2, '#b5652b'); px(c, x + 1, y, '#fff'); }
  else if (it === 'chest') { px(c, x, y, '#e8d8b0', 3, 1); px(c, x, y + 1, '#d9c79a', 3, 1); px(c, x + 1, y + 2, '#d9c79a'); px(c, x, y - 1, '#6b3a1e', 3, 1); }
  else if (it === 'candy') { px(c, x + 1, y - 2, '#e8333f'); px(c, x + 2, y - 2, '#fff'); px(c, x + 2, y - 1, '#e8333f'); px(c, x + 1, y - 1, '#fff'); px(c, x + 1, y, '#e8333f'); px(c, x + 1, y + 1, '#fff'); px(c, x + 1, y + 2, '#e8333f'); }
}
const shadeCache = {};
function shade(hex, f) {
  const k = hex + f; if (shadeCache[k]) return shadeCache[k];
  let r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f * 0.6; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  return shadeCache[k] = '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}

let chars = [], player = null, myHandle = null, guests = [];
function makeChar(handle, x, y, isPlayer) {
  const h = hash(handle);
  return {
    handle, x, y, path: [], speed: isPlayer ? 2.7 : 1.15 + (h >>> 3) % 5 * 0.09,
    coat: COATS[h % COATS.length], hat: HATS[(h >>> 5) % HATS.length], skin: SKINS[(h >>> 9) % SKINS.length], hair: HAIRS[(h >>> 12) % HAIRS.length], scarf: SCARVES[(h >>> 15) % SCARVES.length], pom: (h >>> 18) % 4 !== 0,
    face: 'front', flip: (h & 1) === 1, walkT: 0, moving: false, action: null, item: null, itemT: 0, emote: null, emoteT: 0,
    idleT: 0.5 + rnd() * 4, isPlayer, scripted: false, bubble: null, bubbleT: 0, onArrive: null, sparkleT: 0, tagGold: isPlayer
  };
}
function setFacing(ch, dx, dy) { const vx = dx - dy, vy = dx + dy; if (Math.abs(vx) > 0.01) ch.flip = vx < 0; if (Math.abs(vy) > 0.05) ch.face = vy < 0 ? 'back' : 'front'; }
function goTo(ch, x, y, cb) { ch.onArrive = null; if (pathTo(ch, x, y)) { ch.onArrive = cb || null; } else if (cb) cb(); }

// ---------------------------------------------------------------- ornaments
let ornaments = [];
const slotUsed = new Set();
function placeOrnament(handle, colorIdx, side, mine, pop) {
  let free = treeSlots.map((s, i) => i).filter(i => !slotUsed.has(i) && (!side || treeSlots[i].side === side));
  if (!free.length) free = treeSlots.map((s, i) => i).filter(i => !slotUsed.has(i));
  if (!free.length) free = treeSlots.map((s, i) => i);
  // prefer slots at a comfortable height near the hanger (lower half)
  free.sort((a, b) => (treeSlots[b].y + rnd() * 30) - (treeSlots[a].y + rnd() * 30));
  const si = free[0]; slotUsed.add(si);
  const o = { slot: si, color: colorIdx, handle, mine, t: time };
  ornaments.push(o);
  if (pop) { const s = treeSlots[si]; pops.push({ x: s.x, y: s.y - 4, text: '★ @' + handle + ' ★', t: 0, gold: true }); fx('sparkle', s.x, s.y); sfx('chime'); }
  return o;
}
function prehang() {
  for (const g of guests) {
    let si = hash('orn' + g.handle) % treeSlots.length; let n = 0;
    while (slotUsed.has(si) && n < treeSlots.length) { si = (si + 7) % treeSlots.length; n++; }
    slotUsed.add(si); ornaments.push({ slot: si, color: hash(g.handle) % ORN_COLS.length, handle: g.handle, mine: false, t: -99, pre: true });
  }
}
function loadMine() { try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) { return []; } }
function saveMine(list) { try { localStorage.setItem(LS_KEY, JSON.stringify(list)); } catch (e) { /* private mode: keep in memory only */ } }

// ---------------------------------------------------------------- effects, pops, sound
let effects = [], pops = [];
function fx(type, x, y, extra) { effects.push(Object.assign({ type, x, y, t: 0 }, extra || {})); }
let demoEvents = [];
let audioCtx = null, soundOn = false;
function sfx(kind) {
  if (DEMO) { demoEvents.push({ t: +time.toFixed(3), type: kind }); return; }
  if (!soundOn || !audioCtx) return;
  const t0 = audioCtx.currentTime;
  const tone = (f, at, dur, vol, type = 'sine') => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(vol, t0 + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur); o.connect(g).connect(audioCtx.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.05); };
  if (kind === 'chime') { [1318.5, 1760, 2093, 2637].forEach((f, i) => { tone(f, i * 0.07, 1.2, 0.12); tone(f * 2.01, i * 0.07, 0.5, 0.03); }); }
  else if (kind === 'coin') { tone(988, 0, 0.09, 0.08, 'square'); tone(1319, 0.08, 0.3, 0.07, 'square'); }
  else if (kind === 'bell') { tone(523, 0, 1.4, 0.12); tone(1046, 0, 0.8, 0.05); tone(784, 0.02, 1.0, 0.05); }
  else if (kind === 'pop') { tone(660, 0, 0.12, 0.08, 'triangle'); tone(990, 0.05, 0.15, 0.06, 'triangle'); }
}

// ---------------------------------------------------------------- actions
function startHang(ch, colorIdx, cb) {
  // choose the closest free spot in front of the tree
  let best = HANG_SPOTS[0], bd = 1e9;
  for (const s of HANG_SPOTS) { const d = Math.hypot(s[0] - ch.x, s[1] - ch.y) + (chars.some(o => o !== ch && Math.hypot(o.x - s[0], o.y - s[1]) < 0.5) ? 3 : 0); if (d < bd) { bd = d; best = s; } }
  ch.busy = true;
  goTo(ch, best[0], best[1], () => { ch.action = { type: 'hang', t: 0, color: colorIdx, side: best[2], cb }; });
}
function startBuy(ch, stall, cb) {
  ch.busy = true;
  goTo(ch, stall.stand[0], stall.stand[1], () => { ch.action = { type: 'buy', t: 0, stall, cb }; });
}
function runAction(ch, dt) {
  const a = ch.action; a.t += dt;
  if (a.type === 'hang') {
    setFacing(ch, TREE.cx - ch.x, TREE.cy - ch.y);
    if (!a.done && a.t > 1.1) { a.done = true; const o = placeOrnament(ch.handle, a.color, a.side, ch.isPlayer, true); a.orn = o; ch.emote = 'heart'; ch.emoteT = 0; }
    if (a.t > 1.6) { ch.action = null; ch.busy = false; if (a.cb) a.cb(a.orn); }
  } else if (a.type === 'buy') {
    const s = a.stall; setFacing(ch, s.flip ? -1 : 0, s.flip ? 0 : -1);
    if (!a.coin) { a.coin = true; fx('coin', s.counter[0], s.counter[1] - 4); sfx('coin'); }
    if (!a.got && a.t > 0.7) { a.got = true; ch.item = s.item; ch.itemT = 0; fx('pop', ...headPos(ch)); const [hx, hy] = headPos(ch); pops.push({ x: hx, y: hy - 6, text: s.icon + ' ' + s.name + '!', t: 0 }); }
    if (!a.puff && a.t > 1.5) { a.puff = true; ch.sipT = 0.6; fx('puff', headPos(ch)[0] + (ch.flip ? -3 : 3), headPos(ch)[1] + 4); }
    if (!a.happy && a.t > 2.0) { a.happy = true; ch.emote = 'heart'; ch.emoteT = 0; sfx('pop'); }
    if (a.t > 2.5) { ch.action = null; ch.busy = false; if (a.cb) a.cb(); }
  } else if (a.type === 'wait') {
    if (a.face) setFacing(ch, a.face[0] - ch.x, a.face[1] - ch.y);
    if (a.t > a.dur) { ch.action = null; ch.busy = false; if (a.cb) a.cb(); }
  }
}
function headPos(ch) { const [sx, sy] = P(ch.x, ch.y); return [sx, sy - 20]; }

function npcThink(ch) {
  const r = rnd();
  if (r < 0.22) { const s = STALLS[Math.floor(rnd() * STALLS.length)]; if (s.item && !ch.item) { startBuy(ch, s); return; } }
  if (r < 0.36) { const sp = HANG_SPOTS[Math.floor(rnd() * HANG_SPOTS.length)]; goTo(ch, sp[0] + (rnd() - 0.5) * 0.6, sp[1] + (rnd() - 0.5) * 0.6, () => { ch.action = { type: 'wait', t: 0, dur: 2 + rnd() * 2, face: [TREE.cx, TREE.cy] }; ch.busy = true; if (rnd() < 0.5) { ch.emote = 'heart'; ch.emoteT = 0; } }); return; }
  for (let k = 0; k < 20; k++) { const tx = 4 + Math.floor(rnd() * 18), ty = 4 + Math.floor(rnd() * 18); if (isWalk(tx, ty)) { goTo(ch, tx + 0.2 + rnd() * 0.6, ty + 0.2 + rnd() * 0.6); return; } }
}

function updChar(ch, dt) {
  if (ch.action) runAction(ch, dt);
  else if (ch.path.length) {
    const tg = ch.path[0]; const dx = tg[0] - ch.x, dy = tg[1] - ch.y, d = Math.hypot(dx, dy), st = ch.speed * dt;
    setFacing(ch, dx, dy); ch.moving = true;
    if (d <= st) { ch.x = tg[0]; ch.y = tg[1]; ch.path.shift(); if (!ch.path.length) { ch.moving = false; if (ch.onArrive) { const f = ch.onArrive; ch.onArrive = null; f(); } } }
    else { ch.x += dx / d * st; ch.y += dy / d * st; }
  } else ch.moving = false;
  if (ch.moving) ch.walkT += dt * ch.speed * 2.6;
  if (ch.item) { ch.itemT += dt; if (ch.itemT > 1.5 && Math.floor((ch.itemT - dt) / 2.4) !== Math.floor(ch.itemT / 2.4)) { ch.sipT = 0.6; const [hx, hy] = headPos(ch); fx(ch.item === 'cocoa' ? 'steam' : 'puff', hx + (ch.flip ? -3 : 3), hy + 5); } if (ch.itemT > 11) ch.item = null; }
  if (ch.sipT > 0) ch.sipT -= dt;
  if (ch.emote) { ch.emoteT += dt; if (ch.emoteT > 1.6) ch.emote = null; }
  if (ch.bubble) { ch.bubbleT += dt; if (ch.bubbleT > 2.8) ch.bubble = null; }
  if (ch.sparkleT > 0) ch.sparkleT -= dt;
  if (!ch.isPlayer && !ch.scripted && !ch.action && !ch.path.length) { ch.idleT -= dt; if (ch.idleT <= 0) { ch.idleT = 1.5 + rnd() * 4.5; ch.busy = false; npcThink(ch); } }
}

// ---------------------------------------------------------------- rendering
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let W = 0, H = 0, S = DEMO ? 7 : 6, DPR = 1, U = 1;
let buf = mkCanvas(10, 10), bctx = buf.getContext('2d');
let camX = 0, camY = 0, time = 0;
let snow = [];
function resize() {
  if (DEMO) { W = 1080; H = 1920; DPR = 1; S = S || 7; U = 2.7; const k = Math.min(innerWidth / W, innerHeight / H); cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px'; }
  else {
    DPR = Math.min(window.devicePixelRatio || 1, 3); W = Math.round(innerWidth * DPR); H = Math.round(innerHeight * DPR);
    const target = innerWidth > innerHeight ? Math.min(W / 430, H / 270) : Math.max(W / 170, H / 300); S = Math.max(2, Math.round(target));
    U = DPR * (innerWidth > 700 ? 1.2 : 1);
    const land = innerWidth > innerHeight;
    MS = land ? Math.max(2, Math.round(H / 300)) : Math.max(2, Math.round(W / 185));
    mapS = land ? Math.max(2, Math.round(H / 260)) : Math.max(2, Math.round(W / 190));
  }
  cv.width = W; cv.height = H;
  const vw = Math.ceil(W / S) + 2, vh = Math.ceil(H / S) + 2; if (buf.width !== vw || buf.height !== vh) { buf.width = vw; buf.height = vh; }
  const want = Math.round(vw * vh / 260); while (snow.length < want) snow.push({ x: rnd() * vw, y: rnd() * vh, s: rnd() < 0.18 ? 2 : 1, v: 7 + rnd() * 9, ph: rnd() * 6.28 }); snow.length = want;
}

function renderWorld(c, ox, oy, vw, vh, opts = {}) {
  c.setTransform(1, 0, 0, 1, -ox, -oy); c.fillStyle = C.sky[3]; c.fillRect(ox, oy, vw, vh); c.fillStyle = C.bg; c.fillRect(ox, oy, vw, -oy);
  c.drawImage(staticCv, 0, 0);
  // house garland lights
  for (const l of houseLights) { const on = Math.sin(time * 2.2 + l.ph) > -0.35; px(c, l.x, l.y, on ? l.col : '#4a3a4a'); }
  // depth-sorted sprites + characters
  const list = sprites.slice();
  for (const ch of chars) if (!opts.hide || !opts.hide.includes(ch)) list.push({ kind: 'char', ch, depth: ch.x + ch.y });
  if (opts.extraChar) list.push({ kind: 'char', ch: opts.extraChar, depth: opts.extraChar.x + opts.extraChar.y });
  list.sort((a, b) => a.depth - b.depth);
  for (const s of list) {
    if (s.kind === 'char') drawChar(c, s.ch);
    else { c.drawImage(s.cv, s.x, s.y); if (s.kind === 'tree') drawTreeDyn(c); }
  }
  c.drawImage(frontCv, 0, 0);
  // lantern glow (additive)
  c.globalCompositeOperation = 'lighter';
  for (const s of sprites) if (s.kind === 'lamp') { const fl = 0.85 + Math.sin(time * 7 + s.glow[0]) * 0.05; c.globalAlpha = fl; c.drawImage(glowSprite, Math.round(s.glow[0] - 20), Math.round(s.glow[1] - 20)); }
  c.globalAlpha = 0.5 + 0.2 * Math.sin(time * 3); c.drawImage(glowSprite, Math.round(TREE.star[0] - 20), Math.round(TREE.star[1] - 20));
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  // effects
  for (const e of effects) drawFx(c, e);
  // snow in view space
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (const f of snow) { const x = ((f.x + Math.sin(time * 0.8 + f.ph) * 3 - ox * 0.15) % vw + vw) % vw, y = ((f.y + time * f.v - oy * 0.15) % vh + vh) % vh; px(c, x, y, f.s === 2 ? '#ffffff' : '#dfe3ff', f.s, f.s); }
}
function drawTreeDyn(c) {
  const chase = demoChase;
  for (const l of treeLights) {
    let on = Math.sin(time * 3 + l.ph) > -0.2; let col = l.col;
    if (chase > 0) { const k = Math.floor(time * 10 - l.i * 0.5) % 6; col = LIGHT_COLS[(k + 6) % 6]; on = true; }
    px(c, l.x, l.y, on ? col : '#123d24');
    if (on && (Math.sin(time * 5 + l.ph * 3) > 0.85 || chase > 0 && (l.i + Math.floor(time * 8)) % 9 === 0)) { px(c, l.x - 1, l.y, col); px(c, l.x + 1, l.y, col); px(c, l.x, l.y - 1, col); px(c, l.x, l.y + 1, col); }
  }
  for (const o of ornaments) {
    const s = treeSlots[o.slot], oc = ORN_COLS[o.color]; const age = time - o.t;
    const dy = age < 0.4 ? Math.round((1 - age / 0.4) * -6) : 0;
    const x = s.x, y = s.y + dy;
    px(c, x, y - 2, '#c9c9d9'); px(c, x - 1, y - 1, oc.c, 3, 3); px(c, x + 1, y, oc.d); px(c, x, y + 1, oc.d); px(c, x - 1, y - 1, '#ffffff');
    if (o.mine || (myHandle && o.handle === myHandle)) { if (Math.sin(time * 6) > -0.2) { c.fillStyle = '#fff6b0'; c.fillRect(x - 2, y - 3, 5, 1); c.fillRect(x - 2, y + 2, 5, 1); c.fillRect(x - 2, y - 2, 1, 4); c.fillRect(x + 2, y - 2, 1, 4); } }
  }
}
function drawChar(c, ch) {
  const [sx, sy] = P(ch.x, ch.y);
  let pose = ch.moving ? 'walk' : 'idle';
  if (ch.action && ch.action.type === 'hang' && ch.action.t > 0.25 && ch.action.t < 1.45) pose = 'hang';
  if (ch.waveT > 0) pose = 'wave';
  drawCharRaw(c, sx, sy, { coat: ch.coat, hat: ch.hat, skin: ch.skin, hair: ch.hair, scarf: ch.scarf, pom: ch.pom, face: pose === 'hang' ? 'back' : ch.face, flip: ch.flip, frame: Math.floor(ch.moving ? ch.walkT : time * 3), pose, item: ch.item, sip: ch.sipT > 0 });
  if (ch.emote === 'heart') { const t = ch.emoteT, hx = Math.round(sx), hy = Math.round(sy - 25 - t * 6); if (t < 1.4 || Math.floor(t * 10) % 2) { const R = '#ff4d6d'; px(c, hx - 2, hy, R, 2, 1); px(c, hx + 1, hy, R, 2, 1); px(c, hx - 2, hy + 1, R, 5, 1); px(c, hx - 1, hy + 2, R, 3, 1); px(c, hx, hy + 3, R); px(c, hx - 2, hy, '#ffb3c1'); } }
  if (ch.sparkleT > 0) { const k = 1 - ch.sparkleT / 1.2; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + k * 2, r = 4 + k * 12; px(c, sx + Math.cos(a) * r, sy - 9 + Math.sin(a) * r * 0.8, i % 2 ? '#fff6b0' : '#ffffff'); } }
}
function drawFx(c, e) {
  const t = e.t;
  if (e.type === 'coin') { const y = e.y - t * 18; const w = [3, 2, 1, 2][Math.floor(t * 12) % 4]; px(c, e.x - (w >> 1), y - 1, C.gold, w, 3); px(c, e.x - (w >> 1), y - 1, '#fff6c0', 1, 1); px(c, e.x - (w >> 1), y + 1, C.goldD, w, 1); }
  else if (e.type === 'sparkle') { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28, r = 3 + t * 16; const col = i % 2 ? '#fff6b0' : '#ffffff'; const x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r; if (t < 0.8 || i % 2) { px(c, x, y, col); if (t < 0.3) { px(c, x - 1, y, col); px(c, x + 1, y, col); } } } }
  else if (e.type === 'puff' || e.type === 'steam') { for (let i = 0; i < 4; i++) { const x = e.x + Math.sin(t * 5 + i * 2) * 2 + (i - 1.5) * 1.5, y = e.y - t * 10 - i * 2; px(c, x, y, e.type === 'steam' ? '#eef0ff' : '#ffffff', i % 2 ? 1 : 2, i % 2 ? 1 : 2); } }
  else if (e.type === 'pop') { const r = 2 + t * 14; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; px(c, e.x + Math.cos(a) * r, e.y + 10 + Math.sin(a) * r, '#fff6b0'); } }
}
function fxLife(e) { return { coin: 0.9, sparkle: 1.1, puff: 1.1, steam: 1.3, pop: 0.5 }[e.type] || 1; }

// ---- hi-res overlay (text stays sharp)
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath(); }
function overlays(v) {
  const c = v.c, s = v.S, u = v.u; const D = (lx, ly) => [(lx - v.cx) * s, (ly - v.cy) * s];
  c.textAlign = 'center'; c.textBaseline = 'middle';
  // stall signs
  const signRects = [];
  c.font = `800 ${Math.round(9.5 * u)}px system-ui,-apple-system,Segoe UI,sans-serif`;
  for (const st of STALLS) {
    const [x, y] = D(st.sign[0], st.sign[1]); const tw = c.measureText(st.name).width, w = tw + 14 * u, h = 17 * u;
    if (x < -w || x > v.W + w || y < -h || y > v.H + h) continue;
    c.fillStyle = '#3d2416'; c.fillRect(x - w / 2 - 2 * u, y - h / 2 - 2 * u, w + 4 * u, h + 4 * u);
    c.fillStyle = '#a5734c'; c.fillRect(x - w / 2, y - h / 2, w, h); c.fillStyle = '#b8845a'; c.fillRect(x - w / 2, y - h / 2, w, 2 * u);
    c.fillStyle = '#fff6e6'; c.fillText(st.name, x, y + 0.5 * u);
    signRects.push([x - w / 2 - 2 * u, y - h / 2 - 2 * u, w + 4 * u, h + 4 * u]);
  }
  // photo spot label
  if (!DEMO) { const [x, y] = D(...P(PHOTO.x, PHOTO.y + 0.9)); c.font = `700 ${Math.round(8 * u)}px system-ui,sans-serif`; c.fillStyle = 'rgba(20,18,45,0.6)'; const t = '📸 photo spot'; const w = c.measureText(t).width + 10 * u; rr(c, x - w / 2, y - 7 * u, w, 14 * u, 7 * u); c.fill(); c.fillStyle = '#fff'; c.fillText(t, x, y); }
  // name tags (greedy, nearest first, overlapping ones hidden)
  const fx0 = v.focus[0], fy0 = v.focus[1];
  const tagList = chars.filter(ch => !(v.hide && v.hide.includes(ch))).map(ch => ({ ch, d: ch.isPlayer ? -1 : Math.hypot(ch.x - fx0, ch.y - fy0) - (ch.tagGold ? 100 : 0) }));
  if (v.extraChar) tagList.push({ ch: v.extraChar, d: -2 });
  tagList.sort((a, b) => a.d - b.d);
  const placed = signRects.slice();
  for (const p of pops) { const [x, y] = D(p.x, p.y); c.font = `800 ${Math.round((p.gold ? 11 : 9.5) * u * (p.gold ? 1.15 : 1))}px system-ui,sans-serif`; const w = c.measureText(p.text).width + 12 * u, h = 20 * u, yy = y - p.t * 6 * u - 6 * u; placed.push([x - w / 2, yy - h / 2 - 8 * u, w, h + 16 * u]); }
  c.font = `700 ${Math.round(10 * u)}px system-ui,-apple-system,Segoe UI,sans-serif`;
  for (const { ch, d } of tagList) {
    const [sx, sy] = P(ch.x, ch.y); let [x, y] = D(sx, sy - 22);
    const txt = '@' + ch.handle; const w = c.measureText(txt).width + 12 * u, h = 15 * u;
    if (x < -w || x > v.W + w || y < -h || y > v.H + h) continue;
    let alpha = d <= 0 ? 1 : d < 6 ? 1 : Math.max(0, 1 - (d - 6) / 6); if (alpha < 0.12) continue;
    let ok = false;
    for (const off of [0, -h - 2 * u, h + 2 * u, -2 * (h + 2 * u)]) { const r = [x - w / 2, y + off - h / 2, w, h]; if (!placed.some(p => r[0] < p[0] + p[2] && r[0] + r[2] > p[0] && r[1] < p[1] + p[3] && r[1] + r[3] > p[1])) { y += off; placed.push(r); ok = true; break; } }
    if (!ok) { if (!ch.tagGold) continue; placed.push([x - w / 2, y - h / 2, w, h]); }
    c.globalAlpha = alpha;
    const gold = ch.tagGold;
    c.fillStyle = gold ? '#ffcf4a' : 'rgba(20,18,45,0.78)'; rr(c, x - w / 2, y - h / 2, w, h, h / 2); c.fill();
    if (gold) { c.strokeStyle = '#1b1733'; c.lineWidth = 2 * u; c.stroke(); }
    c.fillStyle = gold ? '#1b1733' : '#ffffff'; c.fillText(txt, x, y + 0.5 * u);
    c.globalAlpha = 1;
  }
  // my pre-hung ornament label
  if (v.showMine && myHandle) {
    const o = ornaments.find(o => o.handle === myHandle && o.pre) || ornaments.find(o => o.handle === myHandle);
    if (o) { const s0 = treeSlots[o.slot]; const [x, y] = D(s0.x, s0.y); drawLabel(c, x, y - 12 * u, '★ your ornament', u, '#fff6b0', '#1b1733', 0.92); }
  }
  // tapped ornament labels and name pops
  for (const p of pops) { const [x, y] = D(p.x, p.y); const a = p.t < 2.4 ? 1 : Math.max(0, 1 - (p.t - 2.4) / 0.8); drawLabel(c, x, y - p.t * 6 * u - 6 * u, p.text, u * (p.gold ? 1.15 : 1), p.gold ? '#ffcf4a' : '#ffffff', '#1b1733', a, p.gold); }
  // speech bubbles
  for (const ch of chars) if (ch.bubble) {
    const [sx, sy] = P(ch.x, ch.y); const [x, y] = D(sx, sy - 22); c.font = `800 ${Math.round(10.5 * u)}px system-ui,sans-serif`;
    const w = c.measureText(ch.bubble).width + 16 * u, h = 22 * u, by = y - 34 * u; const bx = clamp(x, w / 2 + 4 * u, v.W - w / 2 - 4 * u);
    c.globalAlpha = Math.min(1, (2.8 - ch.bubbleT) * 3);
    c.fillStyle = '#fff'; c.strokeStyle = '#1b1733'; c.lineWidth = 2 * u; c.fillRect(bx - w / 2, by - h / 2, w, h); c.strokeRect(bx - w / 2, by - h / 2, w, h);
    c.beginPath(); c.moveTo(x - 5 * u, by + h / 2 - 1); c.lineTo(x, by + h / 2 + 7 * u); c.lineTo(x + 5 * u, by + h / 2 - 1); c.fill(); c.stroke(); c.fillRect(x - 4 * u, by + h / 2 - 2 * u, 8 * u, 3 * u);
    c.fillStyle = '#c8323c'; c.fillText(ch.bubble, bx, by + 0.5 * u); c.globalAlpha = 1;
  }
}
function drawLabel(c, x, y, text, u, bg, fg, a, big) {
  c.globalAlpha = a; c.font = `800 ${Math.round((big ? 11 : 9.5) * u)}px system-ui,sans-serif`;
  const w = c.measureText(text).width + 12 * u, h = (big ? 18 : 15) * u;
  c.fillStyle = bg; c.strokeStyle = '#1b1733'; c.lineWidth = 2 * u; rr(c, x - w / 2, y - h / 2, w, h, 4 * u); c.fill(); c.stroke();
  c.fillStyle = fg; c.fillText(text, x, y + 0.5 * u); c.globalAlpha = 1;
}

// ---------------------------------------------------------------- camera
function camFocus() { if (DEMO) return demoCam.cur; if (player) return [player.x, player.y]; return [TREE.cx + 1.5, TREE.cy + 1.5]; }
function updateCamera(dt, snap) {
  const vw = W / S, vh = H / S; const [fx, fy] = camFocus(); const [sx, sy] = P(fx, fy);
  let tx = sx - vw / 2, ty = sy - vh * (DEMO ? demoFY : 0.55);
  if (!DEMO) {
    if (vw < WORLD_W - 40) tx = clamp(tx, 20, WORLD_W - 20 - vw); else tx = (WORLD_W - vw) / 2;
    if (vh < WORLD_H - 8) ty = clamp(ty, 40, WORLD_H - vh); else ty = WORLD_H - vh + (vh - WORLD_H) * 0.35 - 4;
  }
  if (snap || DEMO) { camX = tx; camY = ty; } else { const k = 1 - Math.pow(0.002, dt); camX += (tx - camX) * k; camY += (ty - camY) * k; }
}

// ---------------------------------------------------------------- main loop
function step(dt) {
  if (scene === 'map') { time += dt; updateUI(dt); return; }
  if (scene === 'market') { marketStep(dt); return; }
  time += dt;
  if (DEMO) demoUpdate(dt);
  if (player && !player.busy && !DEMO) keyMove(dt);
  for (const ch of chars) updChar(ch, dt);
  if (player && player.waveT > 0) player.waveT -= dt;
  for (const ch of chars) if (ch.waveT > 0 && ch !== player) ch.waveT -= dt;
  for (const e of effects) e.t += dt; effects = effects.filter(e => e.t < fxLife(e));
  for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 3.2);
  updateCamera(dt);
  if (!DEMO) updateUI(dt);
}
function render() {
  if (scene === 'map') { mapRender(); return; }
  if (scene === 'market') { marketRender(); return; }
  const ix = Math.floor(camX), iy = Math.floor(camY);
  renderWorld(bctx, ix, iy, buf.width, buf.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(buf, Math.round(-(camX - ix) * S), Math.round(-(camY - iy) * S), buf.width * S, buf.height * S);
  const focus = camFocus();
  overlays({ c: ctx, S, cx: camX, cy: camY, u: U, W, H, focus, showMine: !!player && Math.hypot(player.x - TREE.cx, player.y - TREE.cy) < 7 });
  if (DEMO) demoOverlay(ctx);
}
let last = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  step(dt); render();
  if (DEMO && time > 30.6) { location.reload(); return; }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', e => { if (document.activeElement && document.activeElement.tagName === 'INPUT') return; const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); e.preventDefault(); } if ((k === 'enter' || k === ' ') && !actBtn.hidden) { e.preventDefault(); actBtn.click(); } });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
function keyMove(dt) {
  let sx = 0, sy = 0;
  if (keys.has('arrowleft') || keys.has('a')) sx -= 1; if (keys.has('arrowright') || keys.has('d')) sx += 1;
  if (keys.has('arrowup') || keys.has('w')) sy -= 1; if (keys.has('arrowdown') || keys.has('s')) sy += 1;
  if (!sx && !sy) { if (player.kbd) { player.kbd = false; player.moving = false; } return; }
  player.path = []; player.onArrive = null; player.kbd = true;
  let wx = sx + sy, wy = sy - sx; const l = Math.hypot(wx, wy); wx /= l; wy /= l;
  const st = player.speed * dt; setFacing(player, wx, wy); player.moving = true; player.walkT += dt * player.speed * 2.6;
  if (canStand(player.x + wx * st, player.y + wy * st)) { player.x += wx * st; player.y += wy * st; }
  else if (canStand(player.x + wx * st, player.y)) player.x += wx * st;
  else if (canStand(player.x, player.y + wy * st)) player.y += wy * st;
  hideHint();
}
cv.addEventListener('pointerdown', e => {
  if (DEMO) return;
  e.preventDefault();
  const r = cv.getBoundingClientRect(); const dx = (e.clientX - r.left) * W / r.width, dy = (e.clientY - r.top) * H / r.height;
  if (scene === 'map') { mapTap(dx, dy); return; }
  if (scene === 'market') { marketTap(mcamX + dx / MS, mcamY + dy / MS); return; }
  if (scene !== 'village' || !player) return;
  const lx = camX + dx / S, ly = camY + dy / S;
  hideHint();
  // 1. another guest?
  let best = null, bd = 1e9;
  for (const ch of chars) { if (ch === player) continue; const [sx, sy] = P(ch.x, ch.y); if (lx > sx - 5 && lx < sx + 5 && ly > sy - 22 && ly < sy + 2) { const d = Math.abs(lx - sx) + Math.abs(ly - (sy - 9)); if (d < bd) { bd = d; best = ch; } } }
  if (best) { greet(best); return; }
  // 2. an ornament on the tree?
  for (const o of ornaments) { const s = treeSlots[o.slot]; if (Math.abs(lx - s.x) < 3 && Math.abs(ly - s.y) < 3) { pops = pops.filter(p => !p.orn); pops.push({ x: s.x, y: s.y - 2, text: (o.handle === myHandle ? '★ ' : '') + '@' + o.handle, t: 0.6, orn: true }); sfx('pop'); return; } }
  if (player.busy) return;
  // 3. tree / stall / photo spot -> walk there
  if (Math.abs(lx - TREE.bx) < 28 && ly > TREE.by - 86 && ly < TREE.by + 8) { const sp = nearestSpot(); goTo(player, sp[0], sp[1]); return; }
  for (const st of STALLS) { const sp = sprites.find(s => s.stall === st); if (lx > sp.x && lx < sp.x + sp.w && ly > sp.y - 12 && ly < sp.y + sp.h) { goTo(player, st.stand[0], st.stand[1]); return; } }
  const [wx, wy] = toWorld(lx, ly);
  goTo(player, wx, wy);
  fx('pop', lx, ly - 10);
}, { passive: false });
function nearestSpot() { let b = HANG_SPOTS[0], bd = 1e9; for (const s of HANG_SPOTS) { const d = Math.hypot(s[0] - player.x, s[1] - player.y); if (d < bd) { bd = d; b = s; } } return b; }
function greet(ch) {
  ch.bubble = 'Merry Christmas, @' + ch.handle + '!'; ch.bubbleT = 0; ch.emote = 'heart'; ch.emoteT = 0; ch.waveT = 1.4;
  if (!ch.action) { ch.path = []; ch.onArrive = null; ch.idleT = 2.5; if (player) setFacing(ch, player.x - ch.x, player.y - ch.y); }
  if (player && !player.busy) { setFacing(player, ch.x - player.x, ch.y - player.y); player.waveT = 1.2; }
  sfx('pop');
}

// ---------------------------------------------------------------- UI
const $ = id => document.getElementById(id);
const actBtn = $('act'), toastEl = $('toast');
let curAct = null, toastT = 0, hintHidden = false;
function hideHint() { if (!hintHidden) { hintHidden = true; $('hint').classList.add('off'); } }
function toast(t, dur = 2.8) { toastEl.textContent = t; toastEl.classList.add('on'); toastT = dur; }
function nearAct() {
  if (!player || player.busy || player.path.length) return null;
  if (Math.hypot(player.x - PHOTO.x, player.y - PHOTO.y) < 0.9) return { id: 'photo', label: '📸 Save a Christmas card' };
  for (const s of STALLS) if (Math.hypot(player.x - s.stand[0], player.y - s.stand[1]) < 1.25) return { id: 'stall', stall: s, label: s.icon + ' ' + s.verb };
  if (Math.abs(player.x - TREE.cx) < 3.3 && Math.abs(player.y - TREE.cy) < 3.3) return { id: 'tree', label: '🎄 Hang an ornament' };
  return null;
}
function updateUI(dt) {
  const a = scene === 'village' ? nearAct() : scene === 'market' ? mNearAct() : null; const key = a ? a.id + (a.stall ? a.stall.id : '') : '';
  if (key !== (curAct ? curAct.key : '')) { curAct = a ? Object.assign(a, { key }) : null; if (a) { actBtn.textContent = a.label; actBtn.hidden = false; } else actBtn.hidden = true; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.classList.remove('on'); }
}
actBtn.addEventListener('click', () => {
  if (!curAct) return;
  if (curAct.spot) { const a = curAct; actBtn.hidden = true; curAct = null; mAct(a); return; }
  if (!player || player.busy) return;
  const a = curAct;
  if (a.id === 'tree' || (a.id === 'stall' && a.stall.id === 'orn')) openPicker();
  else if (a.id === 'stall') { startBuy(player, a.stall, () => toast(a.stall.msg)); }
  else if (a.id === 'photo') saveCard();
  actBtn.hidden = true; curAct = null;
});
let pickCb = null;
function openPicker(cb) {
  pickCb = cb || hangMine;
  const sw = $('swatches'); sw.innerHTML = '';
  ORN_COLS.forEach((o, i) => { const b = document.createElement('button'); b.style.background = o.c; b.textContent = o.name; b.onclick = () => { $('picker').hidden = true; pickCb(i); }; sw.appendChild(b); });
  $('picker').hidden = false;
}
$('pickcancel').onclick = () => { $('picker').hidden = true; };
function hangMine(ci) {
  startHang(player, ci, o => {
    const list = loadMine(); list.push({ handle: myHandle, color: ci, slot: o.slot, t: Date.now() }); saveMine(list);
    toast('Your ornament is on the tree! 🎄');
  });
}

// ---- Christmas card
function renderCard() {
  const CW = 1080, CH = 1350, cs = 8, vw = CW / cs, vh = CH / cs;
  // stand the player on the photo spot just for the picture
  const me = Object.assign({}, player, { x: PHOTO.x, y: PHOTO.y, face: 'front', flip: false, moving: false, action: null, waveT: 1, emote: null, bubble: null });
  const midx = TREE.bx, top = TREE.by - 100;
  const ox = Math.round(midx - vw / 2), oy = Math.round(top);
  const b = mkCanvas(vw, vh); const savedT = time;
  const crowd = chars.filter(ch => ch === player || Math.hypot(ch.x - PHOTO.x, ch.y - PHOTO.y) < 1.6);
  renderWorld(b.getContext('2d'), ox, oy, vw, vh, { hide: crowd, extraChar: me });
  time = savedT;
  const card = mkCanvas(CW, CH), c = card.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(b, 0, 0, CW, CH);
  overlays({ c, S: cs, cx: ox, cy: oy, u: 2.6, W: CW, H: CH, focus: [PHOTO.x, PHOTO.y], hide: chars, extraChar: me });
  cardFrame(c, CW, CH, '— Pixel Village Christmas 2026 —');
  return card;
}
function cardFrame(c, CW, CH, sub) {
  c.fillStyle = '#c8323c'; c.fillRect(0, 0, CW, 24); c.fillRect(0, CH - 150, CW, 150); c.fillRect(0, 0, 24, CH); c.fillRect(CW - 24, 0, 24, CH);
  c.fillStyle = '#fff6e6'; for (let x = 0; x < CW; x += 48) { c.fillRect(x, CH - 150, 24, 8); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff6e6';
  c.font = '900 50px system-ui,-apple-system,Segoe UI,sans-serif'; fitText(c, '@' + myHandle, CW / 2, CH - 96, CW - 90, 50, 900);
  c.font = '700 32px system-ui,-apple-system,Segoe UI,sans-serif'; fitText(c, sub, CW / 2, CH - 44, CW - 80, 32, 700);
}
function fitText(c, t, x, y, maxW, size, wt) { let s = size; c.font = `${wt} ${s}px system-ui,sans-serif`; while (c.measureText(t).width > maxW && s > 18) { s -= 2; c.font = `${wt} ${s}px system-ui,sans-serif`; } c.fillText(t, x, y); }
function saveCard() { showCard(renderCard()); }
function showCard(card) {
  const url = card.toDataURL('image/png');
  $('cardimg').src = url; const dl = $('carddl'); dl.href = url; dl.download = 'pixel-village-christmas-' + myHandle.replace(/[^a-z0-9_.-]/gi, '') + '.png';
  $('cardview').hidden = false;
  try { dl.click(); } catch (e) { /* in-app browsers: long-press the picture instead */ }
  window.__lastCard = url.length;
}
$('cardclose').onclick = () => { $('cardview').hidden = true; };

// ---- sound toggle
const carol = $('carol');
$('snd').onclick = () => {
  soundOn = !soundOn; $('snd').textContent = soundOn ? '🔊' : '🔇';
  if (soundOn) { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) { } carol.volume = 0.55; const p = carol.play(); if (p && p.catch) p.catch(() => { }); }
  else carol.pause();
};

// ---- start screen
const qEl = $('q'), suggEl = $('sugg'), msgEl = $('msg');
let suggSel = 0, suggList = [];
function suggest() {
  const q = norm(qEl.value); msgEl.textContent = '';
  if (!q) { suggList = []; suggEl.innerHTML = ''; return; }
  const all = guests.map(g => g.handle);
  suggList = all.filter(h => h.toLowerCase().startsWith(q)).concat(all.filter(h => !h.toLowerCase().startsWith(q) && h.toLowerCase().includes(q))).slice(0, 6);
  suggSel = 0; drawSugg();
}
function drawSugg() { suggEl.innerHTML = ''; suggList.forEach((h, i) => { const li = document.createElement('li'); li.textContent = '@' + h; if (i === suggSel) li.className = 'sel'; li.onpointerdown = e => { e.preventDefault(); qEl.value = '@' + h; suggList = []; suggEl.innerHTML = ''; tryStart(); }; suggEl.appendChild(li); }); }
qEl.addEventListener('input', suggest);
qEl.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' && suggList.length) { suggSel = (suggSel + 1) % suggList.length; drawSugg(); e.preventDefault(); }
  else if (e.key === 'ArrowUp' && suggList.length) { suggSel = (suggSel + suggList.length - 1) % suggList.length; drawSugg(); e.preventDefault(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (suggList.length && norm(qEl.value) !== norm(suggList[suggSel])) qEl.value = '@' + suggList[suggSel]; tryStart(); }
});
$('go').onclick = () => { if (suggList.length === 1) qEl.value = '@' + suggList[0]; tryStart(); };
$('visit').onclick = () => begin('visitor', false);
function tryStart() {
  const q = norm(qEl.value);
  if (!q) { msgEl.textContent = 'Type your @handle, or tap "Just visit".'; return; }
  const g = guests.find(g => g.handle.toLowerCase() === q);
  if (g) begin(g.handle, true);
  else msgEl.textContent = suggList.length ? 'Pick your name from the list 👆' : "Can't find that name yet. Comment on our videos to join, or just visit!";
}
function begin(handle, isGuest) {
  qEl.blur(); $('start').hidden = true; $('ui').hidden = false;
  myHandle = handle; isGuestUser = isGuest;
  $('who').textContent = '@' + handle;
  goMap();
  toast(isGuest ? `Welcome, @${handle}! Pick a place to visit 🗺` : 'Welcome! Pick a place to visit 🗺', 3.5);
}
let isGuestUser = false;
function enterVillage() {
  const handle = myHandle, isGuest = isGuestUser;
  scene = 'village'; showUI(); $('place').textContent = 'Pixel Village · Christmas square'; $('place').hidden = false; effects = []; pops = [];
  resize();
  if (player) { updateCamera(0, true); toast('Back in Pixel Village 🎄', 2.5); return; }
  const npc = chars.find(c => c.handle === handle); if (npc) chars.splice(chars.indexOf(npc), 1);
  player = makeChar(handle, 12.5, 20.5, true); player.sparkleT = 1.2; chars.push(player);
  $('who').textContent = '@' + handle;
  updateCamera(0, true);
  for (const m of loadMine()) if (m.handle === handle && treeSlots[m.slot] && !ornaments.some(o => o.mine && o.slot === m.slot)) { slotUsed.add(m.slot); ornaments.push({ slot: m.slot, color: m.color, handle, mine: true, t: -99 }); }
  if (isGuest) toast(`Welcome home, @${handle}! Your ornament is already on the tree ✨`, 4);
  else toast('Welcome to Pixel Village! Tap anywhere to walk 🎄', 4);
  window.PV.player = player;
}

// ---------------------------------------------------------------- hub: world map + market scenes
const CFG = window.PV_MARKETS || { places: [] };
const UNLOCK_ALL = Q.get('unlock') === 'all';
const NOW_Q = Q.get('now') ? Date.parse(Q.get('now')) : NaN;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const nowMs = () => isNaN(NOW_Q) ? Date.now() : NOW_Q;
const opensAt = p => p.opens ? Date.parse(p.opens + 'T' + (CFG.openTime || '12:30') + ':00' + (CFG.tz || '+09:00')) : 0;
const isOpen = p => UNLOCK_ALL || nowMs() >= opensAt(p);
const opensLabel = p => { const [, m, d] = p.opens.split('-').map(Number); return 'Opens ' + MONTHS[m - 1] + ' ' + d; };
const isNew = p => p.opens && isOpen(p) && nowMs() - opensAt(p) < 3 * 864e5 && nowMs() >= opensAt(p);
let scene = 'start';

// ---- market scenes (coordinates are pixels of the 360x640 background still)
const MK = {
  nuremberg: {
    title: 'Nuremberg', sub: 'Christkindlesmarkt', bg: 'assets/bg_nuremberg.png', spawn: [182, 478],
    walk: [[[92, 456], [112, 452], [130, 460], [155, 467], [180, 469], [205, 467], [228, 460], [245, 447], [258, 434], [285, 430], [318, 436], [330, 446], [300, 458], [270, 470], [240, 483], [205, 498], [178, 507], [150, 499], [120, 489], [95, 479]]],
    tree: [[180, 300], [242, 428], [118, 428]],
    spots: [
      { id: 'tree', x: 180, y: 380, r: 46, stand: [180, 472], label: '🎄 Hang an ornament', act: 'hang' },
      { id: 'lebkuchen', x: 262, y: 478, r: 26, stand: [246, 476], label: '🍪 Buy Lebkuchen', act: 'buy', item: 'ginger', pop: '🍪 Lebkuchen!', msg: 'Nuremberg gingerbread, yum! 🍪' }
    ],
    signs: [{ x: 262, y: 462, text: 'Lebkuchen' }]
  },
  strasbourg: {
    title: 'Strasbourg', sub: 'Capital of Christmas', bg: 'assets/bg_strasbourg.png', spawn: [120, 450],
    walk: [[[12, 452], [80, 416], [150, 386], [225, 362], [280, 352], [338, 374], [130, 482], [75, 496], [12, 484]]],
    spots: [
      { id: 'teddy', x: 198, y: 300, r: 40, stand: [196, 382], label: '📸 Teddy-bear photo card', act: 'card' }
    ],
    signs: [{ x: 198, y: 330, text: 'Teddy-bear shop' }]
  },
  prague: {
    title: 'Prague', sub: 'Old Town Square', bg: 'assets/bg_prague.png', spawn: [128, 560],
    walk: [[[75, 560], [100, 541], [130, 526], [170, 520], [178, 532], [172, 558], [150, 574], [130, 585], [110, 590], [95, 585], [75, 575]]],
    clock: { x: 92, y: 450, death: [131, 434], win: [[72, 388, 14, 16], [99, 384, 16, 16]] },
    spots: [
      { id: 'clock', x: 92, y: 450, r: 26, stand: [104, 548], label: '🔔 Ring the Astronomical Clock', act: 'clock' },
      { id: 'wine', x: 178, y: 505, r: 24, stand: [166, 530], label: '🍷 Mulled wine & gingerbread', act: 'buy', item: 'wine', pop: '🍷 Svařák & gingerbread!', msg: 'Warm svařák and perník! 🍷' }
    ],
    signs: [{ x: 178, y: 490, text: 'Svařák & Perník' }]
  }
  // cologne, vienna: videos not made yet. space: being remade (astronauts decorating the ISS) - add MK.space here.
};

let mk = null, mchars = [], mplayer = null, mcamX = 0, mcamY = 0, MS = 6, mOrn = [], clockT = -1;
const BGW = 360, BGH = 640, CELL = 3, GW = BGW / CELL, GH = Math.ceil(BGH / CELL);
function pinPoly(pts, x, y) { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }
function prepMarket(m) {
  if (m.mask) return;
  m.mask = new Uint8Array(BGW * BGH);
  for (let y = 0; y < BGH; y++) for (let x = 0; x < BGW; x++) if (m.walk.some(p => pinPoly(p, x + 0.5, y + 0.5))) m.mask[y * BGW + x] = 1;
  m.grid = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) { const x = gx * CELL + 1, y = gy * CELL + 1; if (y < BGH && m.mask[y * BGW + x]) m.grid[gy * GW + gx] = 1; }
  m.img = new Image(); m.img.onload = () => { m.ready = true; }; m.img.src = m.bg;
  if (m.tree) { m.slots = []; const r = mulberry32(hash(m.title)); let k = 0; while (m.slots.length < 60 && k++ < 4000) { const x = Math.round(110 + r() * 140), y = Math.round(300 + r() * 128); if (pinPoly(m.tree, x, y) && !m.slots.some(s => Math.abs(s.x - x) < 5 && Math.abs(s.y - y) < 5)) m.slots.push({ x, y }); } }
}
const mWalk = (x, y) => x >= 0 && y >= 0 && x < BGW && y < BGH && mk.mask[(y | 0) * BGW + (x | 0)] === 1;
function mNearest(x, y) { let best = null, bd = 1e9; for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) if (mk.grid[gy * GW + gx]) { const px2 = gx * CELL + 1.5, py2 = gy * CELL + 1.5, d = (px2 - x) ** 2 + (py2 - y) ** 2; if (d < bd) { bd = d; best = [px2, py2]; } } return best; }
function mAstar(sx, sy, tx, ty) {
  const N2 = GW * GH, g = new Float32Array(N2).fill(1e9), from = new Int32Array(N2).fill(-1), closed = new Uint8Array(N2);
  const heap = []; const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const s = sy * GW + sx, t = ty * GW + tx; g[s] = 0; push(0, s);
  while (heap.length) {
    const [, i] = pop(); if (closed[i]) continue; closed[i] = 1; if (i === t) break;
    const x = i % GW, y = (i / GW) | 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; const j = ny * GW + nx;
      if (!mk.grid[j] || closed[j]) continue; if (dx && dy && (!mk.grid[y * GW + nx] || !mk.grid[ny * GW + x])) continue;
      const ng = g[i] + (dx && dy ? 1.414 : 1); if (ng < g[j]) { g[j] = ng; from[j] = i; push(ng + Math.hypot(nx - tx, ny - ty), j); }
    }
  }
  if (from[t] < 0 && s !== t) return null;
  const out = []; for (let c = t; c !== s && c >= 0; c = from[c]) out.unshift([(c % GW) * CELL + 1.5, ((c / GW) | 0) * CELL + 1.5]); return out;
}
function mLos(ax, ay, bx, by) { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 1.5); for (let i = 1; i <= n; i++) if (!mWalk(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; return true; }
function mGoTo(ch, x, y, cb) {
  if (!mWalk(x, y)) { const n = mNearest(x, y); if (!n) return; [x, y] = n; }
  if (!mWalk(ch.x, ch.y)) { const n = mNearest(ch.x, ch.y); ch.x = n[0]; ch.y = n[1]; }
  const p = mAstar(Math.floor(ch.x / CELL), Math.floor(ch.y / CELL), Math.floor(x / CELL), Math.floor(y / CELL));
  ch.onArrive = null; if (!p) { if (cb) cb(); return; }
  if (p.length) p[p.length - 1] = [x, y]; else p.push([x, y]);
  const out = []; let cur = [ch.x, ch.y], i = 0;
  while (i < p.length) { let j = p.length - 1; while (j > i && !mLos(cur[0], cur[1], p[j][0], p[j][1])) j--; out.push(p[j]); cur = p[j]; i = j + 1; }
  ch.path = out; ch.onArrive = cb || null;
}
function mRandomPoint() { for (let k = 0; k < 200; k++) { const x = rnd() * BGW, y = rnd() * BGH; if (mWalk(x, y)) return [x, y]; } return mk.spawn.slice(); }

function enterMarket(id) {
  mk = MK[id]; prepMarket(mk); scene = 'market'; mk.id = id;
  mchars = []; mOrn = []; clockT = -1;
  for (const g of guests) { if (g.handle === myHandle || mchars.length >= 10) continue; const [x, y] = mRandomPoint(); const ch = makeChar(g.handle, x, y, false); ch.speed = 11 + rnd() * 5; ch.idleT = rnd() * 3; mchars.push(ch); }
  mplayer = makeChar(myHandle, mk.spawn[0], mk.spawn[1], true); mplayer.speed = 26; mplayer.sparkleT = 1.2; mchars.push(mplayer);
  for (const o of loadKey('pv-xmas26-' + id)) if (mk.slots && mk.slots[o.slot]) mOrn.push({ slot: o.slot, color: o.color, handle: o.handle, t: -99 });
  effects = []; pops = [];
  showUI(); $('place').textContent = mk.title + ' · ' + mk.sub; $('place').hidden = false;
  resize(); mCamera(0, true);
  toast(`Welcome to ${mk.title}! Tap to walk 🎄`, 3);
  window.PV.mplayer = mplayer;
}
function loadKey(k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } }
function saveKey(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }

function mFacing(ch, dx, dy) { if (Math.abs(dx) > 0.01) ch.flip = dx < 0; if (Math.abs(dy) > Math.abs(dx) * 0.4) ch.face = dy < 0 ? 'back' : 'front'; }
function mUpd(ch, dt) {
  const a = ch.action;
  if (a) {
    a.t += dt;
    if (a.type === 'hang') {
      ch.face = 'back';
      if (!a.done && a.t > 1.1) { a.done = true; const free = mk.slots.map((s, i) => i).filter(i => !mOrn.some(o => o.slot === i)); const si = (free.length ? free : mk.slots.map((s, i) => i)).sort((p, q) => Math.abs(mk.slots[p].x - ch.x) + rnd() * 30 - Math.abs(mk.slots[q].x - ch.x) - rnd() * 30)[0]; const s = mk.slots[si]; mOrn.push({ slot: si, color: a.color, handle: ch.handle, t: time, mine: true }); pops.push({ x: s.x, y: s.y - 3, text: '★ @' + ch.handle + ' ★', t: 0, gold: true }); fx('sparkle', s.x, s.y); sfx('chime'); ch.emote = 'heart'; ch.emoteT = 0; a.slot = si; }
      if (a.t > 1.6) { ch.action = null; ch.busy = false; if (a.cb) a.cb(a.slot); }
    } else if (a.type === 'buy') {
      if (!a.coin) { a.coin = true; fx('coin', a.spot.x, a.spot.y - 6); sfx('coin'); }
      if (!a.got && a.t > 0.7) { a.got = true; ch.item = a.spot.item; ch.itemT = 0; pops.push({ x: ch.x, y: ch.y - 16, text: a.spot.pop, t: 0 }); }
      if (!a.happy && a.t > 1.8) { a.happy = true; ch.emote = 'heart'; ch.emoteT = 0; sfx('pop'); }
      if (a.t > 2.3) { ch.action = null; ch.busy = false; if (a.cb) a.cb(); }
    } else if (a.type === 'wait') { if (a.t > a.dur) { ch.action = null; ch.busy = false; } }
  } else if (ch.path.length) {
    const tg = ch.path[0], dx = tg[0] - ch.x, dy = tg[1] - ch.y, d = Math.hypot(dx, dy), st = ch.speed * dt;
    mFacing(ch, dx, dy); ch.moving = true;
    if (d <= st) { ch.x = tg[0]; ch.y = tg[1]; ch.path.shift(); if (!ch.path.length) { ch.moving = false; if (ch.onArrive) { const f = ch.onArrive; ch.onArrive = null; f(); } } }
    else { ch.x += dx / d * st; ch.y += dy / d * st; }
  } else ch.moving = false;
  if (ch.moving) ch.walkT += dt * 7;
  if (ch.item) { ch.itemT += dt; if (ch.itemT > 1.5 && Math.floor((ch.itemT - dt) / 2.4) !== Math.floor(ch.itemT / 2.4)) { ch.sipT = 0.6; fx(ch.item === 'wine' ? 'steam' : 'puff', ch.x + (ch.flip ? -3 : 3), ch.y - 10); } if (ch.itemT > 11) ch.item = null; }
  if (ch.sipT > 0) ch.sipT -= dt;
  if (ch.emote) { ch.emoteT += dt; if (ch.emoteT > 1.6) ch.emote = null; }
  if (ch.bubble) { ch.bubbleT += dt; if (ch.bubbleT > 2.8) ch.bubble = null; }
  if (ch.waveT > 0) ch.waveT -= dt;
  if (ch.sparkleT > 0) ch.sparkleT -= dt;
  if (!ch.isPlayer && !ch.action && !ch.path.length) { ch.idleT -= dt; if (ch.idleT <= 0) { ch.idleT = 2 + rnd() * 5; const [x, y] = mRandomPoint(); mGoTo(ch, x, y); } }
}
function mKeys(dt) {
  let sx = 0, sy = 0;
  if (keys.has('arrowleft') || keys.has('a')) sx -= 1; if (keys.has('arrowright') || keys.has('d')) sx += 1;
  if (keys.has('arrowup') || keys.has('w')) sy -= 1; if (keys.has('arrowdown') || keys.has('s')) sy += 1;
  const p = mplayer; if (!sx && !sy) { if (p.kbd) { p.kbd = false; p.moving = false; } return; }
  p.path = []; p.onArrive = null; p.kbd = true; const l = Math.hypot(sx, sy), st = p.speed * dt; sx /= l; sy /= l;
  mFacing(p, sx, sy); p.moving = true; p.walkT += dt * 7;
  if (mWalk(p.x + sx * st, p.y + sy * st)) { p.x += sx * st; p.y += sy * st; } else if (mWalk(p.x + sx * st, p.y)) p.x += sx * st; else if (mWalk(p.x, p.y + sy * st)) p.y += sy * st;
  hideHint();
}
function mCamera(dt, snap) {
  const vw = W / MS, vh = H / MS; let tx = mplayer.x - vw / 2, ty = mplayer.y - vh * 0.6;
  tx = vw >= BGW ? (BGW - vw) / 2 : clamp(tx, 0, BGW - vw); ty = vh >= BGH ? (BGH - vh) / 2 : clamp(ty, 0, BGH - vh);
  if (snap) { mcamX = tx; mcamY = ty; } else { const k = 1 - Math.pow(0.003, dt); mcamX += (tx - mcamX) * k; mcamY += (ty - mcamY) * k; }
}
function marketStep(dt) {
  time += dt;
  if (!mplayer.busy) mKeys(dt);
  for (const ch of mchars) mUpd(ch, dt);
  for (const e of effects) e.t += dt; effects = effects.filter(e => e.t < fxLife(e));
  for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 3.2);
  if (clockT >= 0) { const before = clockT; clockT += dt; for (let k = 0; k < 4; k++) { const tt = 0.3 + k * 0.8; if (before < tt && clockT >= tt) sfx('bell'); } if (clockT > 8) { clockT = -1; pops.push({ x: mk.clock.x, y: mk.clock.y - 40, text: '🔔 The apostles say hello!', t: 0 }); } }
  mCamera(dt);
  updateUI(dt);
}
function drawMini(c, x, y, o) {
  x = Math.round(x); y = Math.round(y);
  const fr = o.pose === 'walk' ? o.frame % 2 : 0;
  const F = (dx, dy, col, w = 1, h = 1) => { c.fillStyle = col; c.fillRect(o.flip ? x - dx - w + 1 : x + dx, y + dy, w, h); };
  c.fillStyle = 'rgba(12,10,40,0.38)'; c.fillRect(x - 2, y, 5, 1);
  F(-2, -2 - (fr ? 1 : 0), '#2a2440', 2, 2); F(1, -2 - (fr ? 0 : 1) * (o.pose === 'walk' ? 1 : 0), '#2a2440', 2, 2);
  const dk = shade(o.coat, -0.25);
  F(-2, -6, o.coat, 5, 4); F(2, -6, dk, 1, 4); F(-2, -6, o.scarf, 5, 1);
  if (o.pose === 'hang' || o.pose === 'wave') { F(-3, -6, dk, 1, 3); F(3, -10 + (o.pose === 'wave' ? o.frame % 2 : 0), dk, 1, 4); }
  else { F(-3, -6, dk, 1, 3); F(3, -6, dk, 1, 3); }
  F(-1, -9, o.skin, 3, 3);
  if (o.face === 'front') { F(-1, -8, '#1c1428'); F(1, -8, '#1c1428'); } else F(-1, -9, o.hair || '#3a2416', 3, 2);
  F(-2, -10, shade(o.hat, -0.18), 5, 1); F(-1, -11, o.hat, 3, 1); if (o.pom) F(0, -12, '#fff');
  if (o.item) { const ix = o.flip ? x - 5 : x + 3, iy = y - 6 - (o.sip ? 3 : 0); const col = { ginger: ['#b5652b', '#fff'], wine: ['#ffffff', '#8a1a2a'], cocoa: ['#fff', '#7a3e1e'] }[o.item] || ['#fff', '#c00']; px(c, ix, iy, col[0], 2, 2); px(c, ix, iy, col[1], 2, 1); }
}
function drawClock(c) {
  const ck = mk.clock; if (!ck || clockT < 0) return;
  const t = clockT;
  // Death rings his bell
  const [dx, dy] = ck.death; const up = Math.floor(t / 0.4) % 2 === 0 && t < 3.4;
  px(c, dx - 1, dy - 8, '#f4f1e8', 3, 3); px(c, dx - 1, dy - 7, '#1c1428'); px(c, dx + 1, dy - 7, '#1c1428');
  px(c, dx - 1, dy - 5, '#e8e4d8', 3, 5); px(c, dx, dy - 4, '#1c1428', 1, 3);
  px(c, dx + 2, up ? dy - 9 : dy - 5, '#e8e4d8', 1, 3); px(c, dx + 2, up ? dy - 11 : dy - 7, '#ffcf4a', 2, 2);
  // twelve apostles pass the two windows
  const robes = ['#c8323c', '#3a6fd1', '#2f8a52', '#e08a2e', '#8a4fc2', '#2aa6a0', '#c24f8f', '#b5462a', '#5a6b8a', '#d6b13a', '#3f9a5a', '#7a4bd1'];
  ck.win.forEach(([wx, wy, ww, wh], wi) => {
    c.save(); c.beginPath(); c.rect(wx, wy, ww, wh); c.clip();
    c.fillStyle = 'rgba(255,214,120,0.55)'; c.fillRect(wx, wy, ww, wh);
    for (let i = 0; i < 12; i++) {
      const t0 = 1.0 + i * 0.5 + wi * 0.25, k = (t - t0) / 1.0; if (k < 0 || k > 1) continue;
      const ax = wx - 4 + k * (ww + 8), ay = wy + wh - 1;
      px(c, ax - 1, ay - 9, '#f2c9a0', 3, 3); px(c, ax - 1, ay - 10, '#e8e0c8', 3, 1); px(c, ax - 2, ay - 6, robes[i], 5, 6);
    }
    c.restore();
  });
  if (t < 0.6) { c.globalAlpha = 0.25 * (1 - t / 0.6); c.fillStyle = '#fff6c0'; c.fillRect(ck.x - 20, ck.y - 20, 40, 40); c.globalAlpha = 1; }
}
function marketRender() {
  const vw = Math.ceil(W / MS) + 2, vh = Math.ceil(H / MS) + 2;
  if (buf.width !== vw || buf.height !== vh) { buf.width = vw; buf.height = vh; }
  const ix = Math.floor(mcamX), iy = Math.floor(mcamY), c = bctx;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#141a42'; c.fillRect(0, 0, vw, vh);
  c.setTransform(1, 0, 0, 1, -ix, -iy);
  if (mk.ready) c.drawImage(mk.img, 0, 0);
  if (DEBUG_WALK) { c.globalAlpha = 0.35; for (const p of mk.walk) poly(c, p, '#00ff88'); c.globalAlpha = 1; for (const s of mk.spots) { c.strokeStyle = '#ff0'; c.strokeRect(s.stand[0] - 1, s.stand[1] - 1, 3, 3); } }
  for (const o of mOrn) { const s = mk.slots[o.slot], oc = ORN_COLS[o.color], age = time - o.t, dy = age < 0.4 ? Math.round((1 - age / 0.4) * -5) : 0; px(c, s.x - 1, s.y - 1 + dy, oc.c, 3, 3); px(c, s.x + 1, s.y + 1 + dy, oc.d); px(c, s.x - 1, s.y - 1 + dy, '#fff'); if (o.handle === myHandle && Math.sin(time * 6) > -0.2) { c.fillStyle = '#fff6b0'; c.fillRect(s.x - 2, s.y - 3 + dy, 5, 1); c.fillRect(s.x - 2, s.y + 3 + dy, 5, 1); } }
  drawClock(c);
  const list = mchars.slice().sort((a, b) => a.y - b.y);
  for (const ch of list) {
    let pose = ch.moving ? 'walk' : 'idle'; if (ch.action && ch.action.type === 'hang' && ch.action.t > 0.2 && ch.action.t < 1.45) pose = 'hang'; if (ch.waveT > 0) pose = 'wave';
    drawMini(c, ch.x, ch.y, { coat: ch.coat, hat: ch.hat, skin: ch.skin, hair: ch.hair, scarf: ch.scarf, pom: ch.pom, face: ch.face, flip: ch.flip, frame: Math.floor(ch.moving ? ch.walkT : time * 3), pose, item: ch.item, sip: ch.sipT > 0 });
    if (ch.emote === 'heart') { const hx = Math.round(ch.x), hy = Math.round(ch.y - 17 - ch.emoteT * 5); px(c, hx - 2, hy, '#ff4d6d', 2, 1); px(c, hx + 1, hy, '#ff4d6d', 2, 1); px(c, hx - 2, hy + 1, '#ff4d6d', 5, 1); px(c, hx - 1, hy + 2, '#ff4d6d', 3, 1); px(c, hx, hy + 3, '#ff4d6d'); }
    if (ch.sparkleT > 0) { const k = 1 - ch.sparkleT / 1.2; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + k * 2, r = 3 + k * 9; px(c, ch.x + Math.cos(a) * r, ch.y - 6 + Math.sin(a) * r * 0.8, i % 2 ? '#fff6b0' : '#fff'); } }
  }
  for (const e of effects) drawFx(c, e);
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (const f of snow) { const x = ((f.x + Math.sin(time * 0.8 + f.ph) * 3) % vw + vw) % vw, y = ((f.y + time * f.v) % vh + vh) % vh; px(c, x, y, f.s === 2 ? '#ffffff' : '#dfe3ff', f.s, f.s); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#141a42'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(buf, Math.round(-(mcamX - ix) * MS), Math.round(-(mcamY - iy) * MS), vw * MS, vh * MS);
  mOverlays({ c: ctx, S: MS, cx: mcamX, cy: mcamY, u: U, W, H });
  if (!mk.ready) { ctx.fillStyle = '#fff'; ctx.font = `700 ${16 * U}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Loading…', W / 2, H / 2); }
}
function mOverlays(v, only) {
  const c = v.c, u = v.u, D = (x, y) => [(x - v.cx) * v.S, (y - v.cy) * v.S];
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const placed = [];
  if (!only) for (const sg of mk.signs || []) { const [x, y] = D(sg.x, sg.y); c.font = `800 ${Math.round(9.5 * u)}px system-ui,sans-serif`; const w = c.measureText(sg.text).width + 14 * u, h = 17 * u; c.fillStyle = '#3d2416'; c.fillRect(x - w / 2 - 2 * u, y - h / 2 - 2 * u, w + 4 * u, h + 4 * u); c.fillStyle = '#a5734c'; c.fillRect(x - w / 2, y - h / 2, w, h); c.fillStyle = '#fff6e6'; c.fillText(sg.text, x, y + 0.5 * u); placed.push([x - w / 2, y - h / 2, w, h]); }
  for (const p of pops) { const [x, y] = D(p.x, p.y); placed.push([x - 70 * u, y - p.t * 6 * u - 20 * u, 140 * u, 30 * u]); }
  const people = (only || mchars).map(ch => ({ ch, d: ch.isPlayer ? -1 : Math.hypot(ch.x - mplayer.x, ch.y - mplayer.y) })).sort((a, b) => a.d - b.d);
  c.font = `700 ${Math.round(10 * u)}px system-ui,-apple-system,Segoe UI,sans-serif`;
  for (const { ch, d } of people) {
    let [x, y] = D(ch.x, ch.y - 15); const txt = '@' + ch.handle, w = c.measureText(txt).width + 12 * u, h = 15 * u;
    if (x < -w || x > v.W + w || y < -h || y > v.H + h) continue;
    const alpha = d < 60 ? 1 : Math.max(0, 1 - (d - 60) / 60); if (alpha < 0.12) continue;
    let ok = false;
    for (const off of [0, -h - 2 * u, h + 2 * u]) { const r = [x - w / 2, y + off - h / 2, w, h]; if (!placed.some(p => r[0] < p[0] + p[2] && r[0] + r[2] > p[0] && r[1] < p[1] + p[3] && r[1] + r[3] > p[1])) { y += off; placed.push(r); ok = true; break; } }
    if (!ok && !ch.isPlayer) continue;
    c.globalAlpha = alpha; const gold = ch.isPlayer;
    c.fillStyle = gold ? '#ffcf4a' : 'rgba(20,18,45,0.78)'; rr(c, x - w / 2, y - h / 2, w, h, h / 2); c.fill(); if (gold) { c.strokeStyle = '#1b1733'; c.lineWidth = 2 * u; c.stroke(); }
    c.fillStyle = gold ? '#1b1733' : '#fff'; c.fillText(txt, x, y + 0.5 * u); c.globalAlpha = 1;
  }
  if (only) return;
  for (const p of pops) { const [x, y] = D(p.x, p.y); const a = p.t < 2.4 ? 1 : Math.max(0, 1 - (p.t - 2.4) / 0.8); drawLabel(c, x, y - p.t * 6 * u - 6 * u, p.text, u * (p.gold ? 1.15 : 1), p.gold ? '#ffcf4a' : '#ffffff', '#1b1733', a, p.gold); }
  for (const ch of mchars) if (ch.bubble) {
    const [x, y0] = D(ch.x, ch.y - 15); c.font = `800 ${Math.round(10.5 * u)}px system-ui,sans-serif`;
    const w = c.measureText(ch.bubble).width + 16 * u, h = 22 * u, by = y0 - 30 * u, bx = clamp(x, w / 2 + 4 * u, v.W - w / 2 - 4 * u);
    c.globalAlpha = Math.min(1, (2.8 - ch.bubbleT) * 3); c.fillStyle = '#fff'; c.strokeStyle = '#1b1733'; c.lineWidth = 2 * u; c.fillRect(bx - w / 2, by - h / 2, w, h); c.strokeRect(bx - w / 2, by - h / 2, w, h);
    c.fillStyle = '#c8323c'; c.fillText(ch.bubble, bx, by + 0.5 * u); c.globalAlpha = 1;
  }
}
function marketTap(lx, ly) {
  let best = null, bd = 1e9;
  for (const ch of mchars) { if (ch === mplayer) continue; if (Math.abs(lx - ch.x) < 5 && ly > ch.y - 14 && ly < ch.y + 2) { const d = Math.abs(lx - ch.x) + Math.abs(ly - ch.y + 6); if (d < bd) { bd = d; best = ch; } } }
  if (best) { best.bubble = 'Merry Christmas, @' + best.handle + '!'; best.bubbleT = 0; best.emote = 'heart'; best.emoteT = 0; best.waveT = 1.4; best.path = []; best.onArrive = null; best.idleT = 2.5; mFacing(best, mplayer.x - best.x, mplayer.y - best.y); sfx('pop'); return; }
  if (mk.clock && Math.hypot(lx - mk.clock.x, ly - mk.clock.y) < 24) { startClock(); return; }
  for (const o of mOrn) { const s = mk.slots[o.slot]; if (Math.abs(lx - s.x) < 3 && Math.abs(ly - s.y) < 3) { pops.push({ x: s.x, y: s.y - 2, text: '★ @' + o.handle, t: 0.6 }); return; } }
  if (mplayer.busy) return;
  for (const s of mk.spots) if (Math.hypot(lx - s.x, ly - s.y) < s.r) { mGoTo(mplayer, s.stand[0], s.stand[1]); return; }
  mGoTo(mplayer, lx, ly); fx('pop', lx, ly - 10); hideHint();
}
function startClock() { if (clockT >= 0) return; clockT = 0; sfx('chime'); for (const ch of mchars) if (!ch.isPlayer && Math.random() < 0.7) { ch.path = []; ch.idleT = 6; mFacing(ch, mk.clock.x - ch.x, mk.clock.y - ch.y); } toast('The hour strikes! 💀🔔', 3); }
function mNearAct() {
  if (!mplayer || mplayer.busy || mplayer.path.length) return null;
  for (const s of mk.spots) if (Math.hypot(mplayer.x - s.stand[0], mplayer.y - s.stand[1]) < 14) return { id: 'm-' + s.id, spot: s, label: s.label };
  return null;
}
function mAct(a) {
  const s = a.spot, p = mplayer;
  if (s.act === 'buy') { p.busy = true; mFacing(p, s.x - p.x, s.y - p.y); p.action = { type: 'buy', t: 0, spot: s, cb: () => toast(s.msg) }; }
  else if (s.act === 'hang') openPicker(ci => { p.busy = true; p.action = { type: 'hang', t: 0, color: ci, cb: si => { const l = loadKey('pv-xmas26-' + mk.id); l.push({ handle: myHandle, color: ci, slot: si }); saveKey('pv-xmas26-' + mk.id, l); toast('Your ornament is on the Nuremberg tree! 🎄'); } }; });
  else if (s.act === 'clock') startClock();
  else if (s.act === 'card') saveMarketCard();
}
function saveMarketCard() {
  const CW = 1080, CH = 1350, cs = 8, vw = CW / cs, vh = CH / cs, s = mk.spots.find(q => q.act === 'card');
  const ox = Math.round(clamp(s.x - vw / 2, 0, BGW - vw)), oy = Math.round(s.y - 50);
  const b = mkCanvas(vw, vh), c = b.getContext('2d'); c.fillStyle = '#141a42'; c.fillRect(0, 0, vw, vh); c.drawImage(mk.img, -ox, -oy);
  const me = Object.assign({}, mplayer, { x: s.stand[0], y: s.stand[1] + 4 });
  drawMini(c, me.x - ox, me.y - oy, { coat: me.coat, hat: me.hat, skin: me.skin, hair: me.hair, scarf: me.scarf, pom: me.pom, face: 'front', flip: false, frame: 0, pose: 'wave', item: me.item });
  for (let i = 0; i < 40; i++) px(c, (i * 37) % vw, (i * 53) % vh, '#fff');
  const card = mkCanvas(CW, CH), cc = card.getContext('2d'); cc.imageSmoothingEnabled = false; cc.drawImage(b, 0, 0, CW, CH);
  mOverlays({ c: cc, S: cs, cx: ox, cy: oy, u: 2.6, W: CW, H: CH }, [me]);
  cardFrame(cc, CW, CH, '— ' + mk.title + ' · Pixel Village Christmas 2026 —');
  showCard(card);
}

// ---- world map
let mapCv = null, mapS = 4, mapPins = [];
const MAPV = { lon0: 2.6, lon1: 17.9, lat0: 44.6, lat1: 55.4 };
const COAST = [[-5, 58], [1.6, 50.9], [2.5, 51.1], [3.5, 51.4], [4.2, 52.0], [4.7, 52.9], [5.5, 53.4], [6.9, 53.5], [8.2, 53.6], [8.7, 54.0], [8.6, 55.5], [9.0, 57.5], [10.4, 57.5], [10.6, 54.6], [11.0, 54.0], [12.4, 54.35], [14.2, 53.9], [16.0, 54.5], [18.5, 54.7], [25, 54.5]];
const coastLat = lon => { for (let i = 0; i < COAST.length - 1; i++) { const [a, b] = [COAST[i], COAST[i + 1]]; if (lon >= a[0] && lon <= b[0]) return a[1] + (b[1] - a[1]) * (lon - a[0]) / (b[0] - a[0] || 1); } return 54; };
const RIVERS = [[[7.6, 47.6], [7.8, 48.6], [8.3, 49.3], [8.27, 50.0], [7.6, 50.4], [7.0, 50.9], [6.6, 51.5], [6.0, 51.9], [4.5, 51.9]], [[8.5, 47.95], [10.0, 48.4], [11.4, 48.75], [12.1, 49.0], [13.4, 48.57], [14.3, 48.3], [15.6, 48.4], [16.37, 48.21], [17.1, 48.1], [18.9, 47.8]], [[14.4, 49.0], [14.42, 50.08], [14.3, 50.6], [13.7, 51.05], [12.0, 52.0], [10.0, 53.55], [8.7, 53.9]]];
function mapProj(vw, vh) {
  const top = Math.round(vh * 0.27), mh = vh - top, kx = Math.cos(50 * Math.PI / 180);
  const sc = Math.min(vw / ((MAPV.lon1 - MAPV.lon0) * kx), mh / (MAPV.lat1 - MAPV.lat0));
  const cx = (MAPV.lon0 + MAPV.lon1) / 2, cy = (MAPV.lat0 + MAPV.lat1) / 2;
  return { top, f: (lon, lat) => [vw / 2 + (lon - cx) * kx * sc, top + mh / 2 - (lat - cy) * sc], inv: (x, y) => [cx + (x - vw / 2) / (kx * sc), cy - (y - top - mh / 2) / sc] };
}
const VIL = [5.4, 54.25];
function buildMap() {
  const vw = Math.ceil(W / mapS), vh = Math.ceil(H / mapS); mapCv = mkCanvas(vw, vh); const c = mapCv.getContext('2d'); const pr = mapProj(vw, vh); const r = mulberry32(77);
  for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
    const [lon, lat] = pr.inv(x + 0.5, y + 0.5); let col;
    const n = (Math.imul((x * 73856093) ^ (y * 19349663), 0x9E3779B1) >>> 24), isl = Math.hypot((lon - VIL[0]) * 0.64, lat - VIL[1]) < 0.3;
    if (y < pr.top) { const k = y / pr.top; col = k < 0.55 ? '#0b0e2a' : (k < 0.8 && n < 128) ? '#0b0e2a' : '#131a44'; }
    else if (isl) col = n < 20 ? '#ffffff' : '#d3d7f2';
    else if (lat > coastLat(lon)) col = n < 8 ? '#3a4a92' : '#1c2860';
    else if (lat < 47.4 + Math.sin(lon * 1.7) * 0.25 && lon > 5.8) col = n < 60 ? '#e9ebfa' : '#b9bee3';
    else col = n < 10 ? '#ffffff' : n > 240 ? '#b8bde3' : '#cdd2ef';
    c.fillStyle = col; c.fillRect(x, y, 1, 1);
  }
  if (pr.top > 0) { c.fillStyle = '#2d3a80'; c.fillRect(0, pr.top - 1, vw, 1); }
  for (let i = 0; i < 60; i++) px(c, r() * vw, r() * pr.top * 0.95, r() < 0.3 ? '#fff' : '#8d93c8');
  // Alps peaks
  for (let i = 0; i < 22; i++) { const lon = 6 + r() * 10, lat = 46.2 + r() * 1.0; const [x, y] = pr.f(lon, lat); if (y < pr.top) continue; c.fillStyle = '#8f95c6'; for (let k = 0; k < 5; k++) c.fillRect(Math.round(x - k), Math.round(y + k), k * 2 + 1, 1); c.fillStyle = '#fff'; c.fillRect(Math.round(x), Math.round(y), 1, 2); }
  // rivers
  c.fillStyle = '#7fa8e6';
  for (const rv of RIVERS) for (let i = 0; i < rv.length - 1; i++) { const [a, b] = [pr.f(...rv[i]), pr.f(...rv[i + 1])]; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; if (y > pr.top) c.fillRect(Math.round(x), Math.round(y), 1, 1); } }
  // little pines
  for (let i = 0; i < 70; i++) { const x = r() * vw, y = pr.top + 4 + r() * (vh - pr.top - 4); const [lon, lat] = pr.inv(x, y); if (lat > coastLat(lon) - 0.1 || (lat < 47.6 && lon > 5.8)) continue; px(c, x, y - 2, '#2f8048'); px(c, x - 1, y - 1, '#246b3c', 3, 1); px(c, x, y, '#5b3520'); }
  // village island tree + houses
  { const [x, y] = pr.f(VIL[0], VIL[1]); px(c, x, y - 4, '#2f8048'); px(c, x - 1, y - 3, '#2f8048', 3, 1); px(c, x - 2, y - 2, '#246b3c', 5, 1); px(c, x, y - 5, C.gold); px(c, x - 5, y - 1, '#83532f', 3, 2); px(c, x - 5, y - 2, '#fff', 3, 1); px(c, x + 3, y - 1, '#83532f', 3, 2); px(c, x + 3, y - 2, '#fff', 3, 1); }
  // ISS in the sky band
  mapPins = CFG.places.map(p => { let x, y; if (p.space) { x = vw * 0.7; y = pr.top * 0.86; } else if (p.id === 'village') [x, y] = pr.f(VIL[0], VIL[1]); else [x, y] = pr.f(p.lon, p.lat); return { p, x, y }; });
  const iss = mapPins.find(q => q.p.space); if (iss) { c.fillStyle = '#5c66a8'; for (let x = 0; x < vw; x += 3) { const y = pr.top * 0.98 - Math.sin(x / vw * Math.PI) * pr.top * 0.22; c.fillRect(x, Math.round(y), 1, 1); } const x = Math.round(iss.x), y = Math.round(iss.y) - 14; px(c, x - 7, y - 2, '#3a5bb8', 4, 5); px(c, x + 4, y - 2, '#3a5bb8', 4, 5); px(c, x - 3, y, '#c7cbe8', 7, 1); px(c, x - 1, y - 1, '#ffffff', 3, 3); }
}
const LSIDE = { nuremberg: 'left', strasbourg: 'left', vienna: 'left', prague: 'right', cologne: 'right', village: 'right', space: 'left' };
const LSIDE_P = { nuremberg: 'below', strasbourg: 'left', vienna: 'below', prague: 'above', cologne: 'above', village: 'right', space: 'left' };
function mapRender() {
  if (!mapCv || mapCv.width !== Math.ceil(W / mapS) || mapCv.height !== Math.ceil(H / mapS)) buildMap();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(mapCv, 0, 0, mapCv.width * mapS, mapCv.height * mapS);
  const u = U, s = mapS; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // falling snow
  for (const f of snow) { const x = ((f.x * 1.7 + Math.sin(time * 0.8 + f.ph) * 3) % mapCv.width + mapCv.width) % mapCv.width, y = ((f.y * 1.3 + time * f.v * 0.6) % mapCv.height + mapCv.height) % mapCv.height; ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x) * s, Math.round(y) * s, s, s); }
  const pr = mapProj(mapCv.width, mapCv.height);
  const ty0 = 84 * DPR; ctx.fillStyle = '#fff6e6'; ctx.font = `900 ${Math.round(22 * u)}px system-ui,sans-serif`; ctx.fillText('Christmas Markets', W / 2, ty0);
  ctx.font = `700 ${Math.round(11 * u)}px system-ui,sans-serif`; ctx.fillStyle = '#c9cef0'; ctx.fillText('Tap a place to walk around · new market every 3 days', W / 2, ty0 + 22 * u);
  const sorted = mapPins.slice().sort((a, b) => a.y - b.y);
  for (const q of sorted) {
    const open = isOpen(q.p), nw = isNew(q.p), x = q.x * s, y = q.y * s, bob = open ? Math.round(Math.sin(time * 3 + q.x) * 1.5) * s : 0;
    // pixel pin
    const P2 = (dx, dy, col, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(q.x + dx) * s, (Math.round(q.y + dy) * s) + bob, w * s, h * s); };
    const col = open ? (q.p.id === 'village' ? '#2c7a46' : nw ? '#ffcf4a' : '#e8333f') : '#7a7fa8', dk = shade(col, -0.35);
    P2(-1, -1, 'rgba(10,10,40,0.4)', 3, 1); P2(0, -4, dk, 1, 4); P2(-2, -9, dk, 5, 5); P2(-1, -10, dk, 3, 1); P2(-2, -9 + 0, col, 4, 4); P2(-1, -10, col, 2, 1); P2(-1, -8, '#fff', 1, 1);
    if (!open) { P2(-1, -8, '#2a2440', 3, 2); P2(-1, -9, '#2a2440', 1, 1); P2(1, -9, '#2a2440', 1, 1); }
    // label
    const name = q.p.name, st = !open ? '🔒 ' + opensLabel(q.p) : nw ? 'NEW · open now' : 'Open';
    ctx.font = `800 ${Math.round(11.5 * u)}px system-ui,sans-serif`; const w1 = ctx.measureText(name).width; ctx.font = `700 ${Math.round(9.5 * u)}px system-ui,sans-serif`; const w2 = ctx.measureText(st).width;
    const w = Math.max(w1, w2) + 14 * u, h = 34 * u, side = (W < H ? LSIDE_P : LSIDE)[q.p.id] || 'right'; let lx, ly = y - 6 * s + bob;
    if (side === 'above' || side === 'below') { lx = clamp(x, w / 2 + 4 * u, W - w / 2 - 4 * u); ly = side === 'above' ? y - 11 * s - h / 2 + bob : y + h / 2 + 3 * u + bob; }
    else { lx = side === 'left' ? x - 4 * s - w / 2 : x + 4 * s + w / 2; if (lx + w / 2 > W - 4 * u) lx = x - 4 * s - w / 2; if (lx - w / 2 < 4 * u) lx = x + 4 * s + w / 2; }
    ctx.globalAlpha = open ? 1 : 0.88; ctx.fillStyle = open ? '#fff6e6' : '#c9cbe0'; ctx.strokeStyle = '#1b1733'; ctx.lineWidth = 2 * u; ctx.fillRect(lx - w / 2, ly - h / 2, w, h); ctx.strokeRect(lx - w / 2, ly - h / 2, w, h);
    ctx.fillStyle = open ? '#c8323c' : '#4a4a66'; ctx.font = `800 ${Math.round(11.5 * u)}px system-ui,sans-serif`; ctx.fillText(name, lx, ly - 7 * u);
    ctx.fillStyle = open ? (nw ? '#b8861a' : '#2c7a46') : '#4a4a66'; ctx.font = `700 ${Math.round(9.5 * u)}px system-ui,sans-serif`; ctx.fillText(st, lx, ly + 8 * u); ctx.globalAlpha = 1;
    q.hit = [Math.min(lx - w / 2, x - 10 * u), ly - h / 2 - 4 * u, Math.max(lx + w / 2, x + 10 * u) - Math.min(lx - w / 2, x - 10 * u), Math.max(h + 8 * u, y - ly + h / 2 + 6 * u)];
  }
}
function mapTap(dx, dy) {
  for (const q of mapPins.slice().sort((a, b) => b.y - a.y)) { const h = q.hit; if (h && dx >= h[0] && dx <= h[0] + h[2] && dy >= h[1] && dy <= h[1] + h[3]) { openPlace(q.p); return; } }
}
function openPlace(p) {
  if (!isOpen(p)) { toast(`${p.name} ${opensLabel(p).toLowerCase()} 🎄 (12:30 KST)`, 3); return; }
  if (p.id === 'village') { enterVillage(); return; }
  if (MK[p.id]) { enterMarket(p.id); return; }
  toast(`${p.name} is still being built 🛠 Coming soon!`, 3);
}
function goMap() {
  scene = 'map'; actBtn.hidden = true; curAct = null; $('mapbtn').hidden = true; $('place').hidden = true; $('hint').classList.add('off'); hideHint();
  $('ui').hidden = false;
}
function showUI() { $('ui').hidden = false; $('mapbtn').hidden = false; }
$('mapbtn').onclick = () => goMap();

// ---------------------------------------------------------------- demo (promo video, 1080x1920, 30 s)
let demoChase = 0; const demoCam = { cur: [13.5, 15.5], from: [13.5, 15.5], to: [13.5, 15.5], t0: 0, dur: 1 };
let demoQueue = [], demoTyped = '';
const byName = n => chars.find(c => c.handle === n);
function camTo(x, y, dur) { demoCam.from = demoCam.cur.slice(); demoCam.to = [x, y]; demoCam.t0 = time; demoCam.dur = dur; }
let demoFY = 0.62;
function cut(scale, x, y, fy) { S = scale; demoFY = fy; resize(); demoCam.from = demoCam.to = demoCam.cur = [x, y]; demoCam.t0 = time; demoCam.dur = 0.01; }
function demoSetup() {
  const R = 'rookieandpon', Cc = '_colt_25_', Z = 'z3r016_0', L = 'liamsin._';
  // wanderers already in the square
  const pos = { yvngmilkyspage: [8.5, 12.5], agusadan_18: [16.5, 12.5], yakobzaw: [10.5, 18.5], jaamespatton: [15.5, 17.5] };
  for (const g of guests) { const p = pos[g.handle]; if (p) { const ch = makeChar(g.handle, p[0], p[1], false); ch.idleT = 1 + rnd() * 2; chars.push(ch); } }
  const Q = (t, f) => demoQueue.push({ t, f });
  const spawn = (n, x, y, sp) => { const c = makeChar(n, x, y, false); c.scripted = true; c.speed = sp; chars.push(c); return c; };
  // 0-5.8 s: wide shot, title + name search
  Q(0, () => camTo(12.5, 14.5, 0.01));
  Q(0.1, () => camTo(13.6, 15.2, 5.6));
  // helpers walk to their stalls off-camera so they are ready for their close-ups
  Q(4.0, () => { const c = spawn(Cc, 4.5, 15.5, 1.6); goTo(c, STALLS[0].stand[0], STALLS[0].stand[1], () => setFacing(c, 0, -1)); });
  Q(4.2, () => { const z = spawn(Z, 17.5, 4.5, 1.6); goTo(z, STALLS[1].stand[0], STALLS[1].stand[1], () => setFacing(z, -1, 0)); });
  // 5.8-11 s: close-up, @rookieandpon appears and hangs a gold ornament
  Q(5.8, () => { cut(9, 13.9, 16.2, 0.66); const r = spawn(R, 14.5, 17.6, 1.5); r.tagGold = true; r.sparkleT = 1.2; sfx('pop'); const [sx, sy] = P(14.5, 17.6); fx('sparkle', sx, sy - 10); });
  Q(6.2, () => { const r = byName(R); goTo(r, 13.5, 14.55, () => { r.action = { type: 'hang', t: 0, color: 1, side: 'L' }; r.busy = true; }); });
  Q(6.3, () => camTo(13.5, 15.1, 2.4));
  // 11-14.6 s: close-up, @_colt_25_ buys hot cocoa
  Q(11.0, () => cut(10, 6.1, 11.9, 0.62));
  Q(11.5, () => { const c = byName(Cc); c.path = []; c.action = { type: 'buy', t: 0, stall: STALLS[0] }; c.busy = true; });
  // 14.6-17.8 s: close-up, @z3r016_0 buys gingerbread
  Q(14.6, () => cut(10, 11.9, 6.1, 0.62));
  Q(15.0, () => { const z = byName(Z); z.path = []; z.action = { type: 'buy', t: 0, stall: STALLS[1] }; z.busy = true; });
  Q(14.8, () => { const l = spawn(L, 19.5, 15.5, 1.7); goTo(l, 14.55, 13.5); });
  // 17.8-25.9 s: wide, everyone gathers at the tree, @liamsin._ hangs a blue one, lights chase
  Q(17.8, () => {
    cut(7, 13.4, 15.0, 0.62);
    const spots = { [Cc]: [11.2, 15.6], [Z]: [15.7, 11.4], yvngmilkyspage: [10.3, 14.7], agusadan_18: [15.6, 13.3], yakobzaw: [12.5, 16.3], jaamespatton: [14.6, 15.9], [R]: [13.2, 15.4] };
    for (const [n, p] of Object.entries(spots)) { const ch = byName(n); if (!ch) continue; ch.scripted = true; ch.action = null; ch.busy = true; goTo(ch, p[0], p[1], () => { ch.action = { type: 'wait', t: 0, dur: 30, face: [TREE.cx, TREE.cy] }; }); }
  });
  Q(18.2, () => { const l = byName(L); l.path = []; l.x = 14.55; l.y = 13.5; l.action = { type: 'hang', t: 0, color: 2, side: 'R' }; l.busy = true; });
  Q(21.6, () => { demoChase = 1; sfx('chime'); for (const ch of chars) { ch.emote = 'heart'; ch.emoteT = -rnd() * 0.6; } });
  Q(23.4, () => { for (const ch of chars) { ch.waveT = 2.5; } });
  Q(24.0, () => camTo(13.4, 14.6, 5));
  demoQueue.sort((a, b) => a.t - b.t);
}
function demoUpdate(dt) {
  while (demoQueue.length && demoQueue[0].t <= time) demoQueue.shift().f();
  const k = ease((time - demoCam.t0) / demoCam.dur); demoCam.cur = [lerp(demoCam.from[0], demoCam.to[0], k), lerp(demoCam.from[1], demoCam.to[1], k)];
}
function panel(c, cx, cy, w, h, a) { c.globalAlpha = a; c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(cx - w / 2 + 14, cy - h / 2 + 14, w, h); c.fillStyle = '#fff6e6'; c.fillRect(cx - w / 2, cy - h / 2, w, h); c.strokeStyle = '#1b1733'; c.lineWidth = 10; c.strokeRect(cx - w / 2, cy - h / 2, w, h); }
function demoOverlay(c) {
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
  const t = time, F = (wt, s) => `${wt} ${s}px system-ui,-apple-system,Segoe UI,sans-serif`;
  // title card 0-3 s
  if (t < 3.1) {
    const a = t < 2.7 ? Math.min(1, t / 0.25 + 0.6) : Math.max(0, (3.1 - t) / 0.4);
    panel(c, 540, 820, 900, 380, a);
    c.fillStyle = '#2c7a46'; c.font = F(800, 38); c.fillText('🎄  Christmas Day  🎄', 540, 690);
    c.fillStyle = '#c8323c'; c.font = F(900, 82); c.fillText('Find your name', 540, 790);
    c.fillStyle = '#1b1733'; c.font = F(900, 64); c.fillText('in Pixel Village 🎄', 540, 880);
    c.font = F(700, 34); c.fillStyle = '#5a5270'; c.fillText('Dec 25 · walk around the market', 540, 950);
  }
  // search mock 3-5.8 s
  if (t > 3.0 && t < 5.9) {
    const a = t < 3.3 ? (t - 3.0) / 0.3 : t > 5.5 ? Math.max(0, (5.9 - t) / 0.4) : 1;
    panel(c, 540, 800, 860, 420, a);
    c.fillStyle = '#1b1733'; c.font = F(800, 40); c.textAlign = 'left'; c.fillText('Find your name', 150, 650);
    c.fillStyle = '#fff'; c.fillRect(150, 690, 780, 100); c.lineWidth = 7; c.strokeStyle = '#c8323c'; c.strokeRect(150, 690, 780, 100);
    const full = '@rookieandpon', n = clamp(Math.floor((t - 3.4) / 0.11), 0, 5); const typed = full.slice(0, n);
    c.fillStyle = '#1b1733'; c.font = F(700, 50); c.fillText(typed, 178, 742);
    if (Math.floor(t * 3) % 2 === 0) c.fillRect(184 + c.measureText(typed).width, 712, 5, 58);
    if (n >= 3) {
      const sel = t > 4.7; c.fillStyle = sel ? '#ffe9b0' : '#fff'; c.fillRect(150, 790, 780, 96); c.strokeStyle = '#1b1733'; c.lineWidth = 7; c.strokeRect(150, 790, 780, 96);
      c.fillStyle = '#1b1733'; c.font = F(800, 46); c.fillText('@rookieandpon', 178, 840);
      if (sel) { c.fillStyle = '#c8323c'; c.font = F(900, 40); c.textAlign = 'right'; c.fillText("That's me! ✨", 905, 840); }
      if (t > 4.95 && t < 5.4) { c.globalAlpha = a * (1 - (t - 4.95) / 0.45); c.fillStyle = '#ffcf4a'; c.beginPath(); c.arc(760, 845, 30 + (t - 4.95) * 120, 0, 6.29); c.fill(); }
    }
    c.textAlign = 'center';
  }
  // end card 26-30 s
  if (t > 25.9) {
    const a = Math.min(1, (t - 25.9) / 0.4);
    c.globalAlpha = a * 0.45; c.fillStyle = '#0d1030'; c.fillRect(0, 0, 1080, 1920);
    panel(c, 540, 900, 940, 500, a);
    c.fillStyle = '#c8323c'; c.font = F(900, 84); c.fillText('Join as a guest!', 540, 740);
    c.fillStyle = '#1b1733'; c.font = F(800, 46); c.fillText('Comment on our videos', 540, 830); c.fillText('and walk around as yourself 🎄', 540, 892);
    c.fillStyle = '#2c7a46'; c.fillRect(300, 960, 480, 96); c.fillStyle = '#fff'; c.font = F(900, 54); c.fillText('Link in bio', 540, 1010);
  }
  c.restore();
}
window.demoStep = function (dt) { step(dt); render(); return time; };
window.demoEvents = () => demoEvents;

// ---------------------------------------------------------------- boot
window.PV = { get scene() { return scene; }, enterMarket: id => enterMarket(id), goMap: () => goMap(), openPlace: id => openPlace(CFG.places.find(p => p.id === id)), isOpen: id => isOpen(CFG.places.find(p => p.id === id)), get mk() { return mk; }, mchars: () => mchars, mOrn: () => mOrn, get mcam() { return [mcamX, mcamY, MS, W, H]; }, get clockT() { return clockT; }, get mapPins() { return mapPins; }, chars: () => chars, STALLS, TREE, PHOTO, P, toWorld, get cam() { return [camX, camY, S, W, H]; }, ornaments: () => ornaments, greet, step: (dt) => { step(dt); render(); } };
async function boot() {
  try { const r = await fetch('guests.json', { cache: 'no-store' }); const j = await r.json(); guests = (j.guests || []).filter(g => g && g.handle).map(g => ({ handle: String(g.handle).replace(/^@+/, ''), test: !!g.test })); }
  catch (e) { guests = []; console.warn('guests.json could not be loaded (open the page through a web server, not as a file).'); }
  if (DEMO) guests = guests.filter(g => !g.test);
  buildStatic(); buildSprites(); prehang();
  resize(); addEventListener('resize', resize);
  if (DEMO) { document.body.classList.add('demo'); demoSetup(); }
  else {
    // every guest is already in the square
    for (const g of guests) { let x, y, k = 0; do { x = 4 + Math.floor(rnd() * 18); y = 4 + Math.floor(rnd() * 18); k++; } while (!isWalk(x, y) && k < 50); chars.push(makeChar(g.handle, x + 0.5, y + 0.5, false)); }
    $('start').hidden = false;
  }
  updateCamera(0, true);
  if (MANUAL) { render(); window.demoReady = true; }
  else requestAnimationFrame(t => { last = t; loop(t); });
}
boot();
})();
