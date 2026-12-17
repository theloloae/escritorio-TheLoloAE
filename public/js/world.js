import { R, E, mk, S, blit, mixc, shade, hash, rng, mix } from './draw.js';

export const WORLD = { x: -140, y: -120, w: 1280, h: 1240 };
export const BLD = { x: 40, y: 60, w: 920, h: 480 };
const O = (id, x, name, owner) => ({ x, y: 60, w: 150, h: 110, name, floor: 'office', owner });
export const ROOMS = {
  dir: { x: 40, y: 60, w: 170, h: 110, name: 'Sala da Diretoria', floor: 'purple' },
  ger: O('ger', 210, 'Sala da Gerência', 'helena'), qa: O('qa', 360, 'Sala de QA & Segurança', 'viktor'),
  rh: O('rh', 510, 'Sala de RH & Controladoria', 'icaro'), ux: O('ux', 660, 'Estúdio UI/UX', 'luna'), be: O('be', 810, 'Sala de Back-end', 'caio'),
  meet: { x: 40, y: 204, w: 180, h: 140, name: 'Sala de Reunião Executiva', floor: 'meet' },
  big: { x: 240, y: 204, w: 460, h: 176, name: 'Sala Grande da Equipe Operacional', floor: 'wood' },
  copa: { x: 720, y: 204, w: 240, h: 110, name: 'Copa & Cozinha', floor: 'tile' },
  lounge: { x: 720, y: 314, w: 240, h: 120, name: 'Lounge de Leitura & Pet', floor: 'lounge' },
  wc: { x: 40, y: 374, w: 180, h: 100, name: 'Sanitários', floor: 'bath' },
  store: { x: 720, y: 450, w: 240, h: 90, name: 'Almoxarifado & TI', floor: 'office' },
  hall: { x: 360, y: 414, w: 280, h: 126, name: 'Hall dos Elevadores & Recepção', floor: 'marble' },
};
export const OWN = { helena: 'ger', viktor: 'qa', icaro: 'rh', luna: 'ux', caio: 'be' };
const DOORS = {
  dir: [{ s: 'S', at: 125, w: 20 }], ger: [{ s: 'S', at: 285, w: 20 }], qa: [{ s: 'S', at: 435, w: 20 }], rh: [{ s: 'S', at: 585, w: 20 }], ux: [{ s: 'S', at: 735, w: 20 }], be: [{ s: 'S', at: 885, w: 20 }],
  meet: [{ s: 'N', at: 125, w: 22 }], big: [{ s: 'N', at: 285, w: 22 }, { s: 'E', at: 290, w: 22 }, { s: 'S', at: 430, w: 22 }],
  copa: [{ s: 'W', at: 258, w: 20 }], lounge: [{ s: 'W', at: 370, w: 20 }], wc: [{ s: 'N', at: 200, w: 18 }], store: [{ s: 'W', at: 495, w: 20 }], hall: [{ s: 'N', at: 570, w: 20 }],
};
const GLASS = { ger: 'SWE', qa: 'SWE', rh: 'SWE', ux: 'SWE', be: 'SWE', meet: 'NE', big: 'NS' };
const WALLCOL = { dir: '#7a4aa8', wc: '#cfe6ee', copa: '#f4e8d2', lounge: '#eadff2', hall: '#efe9e1', meet: '#efe9e1', store: '#e6e2dc' };
export const roomAt = (x, y) => Object.entries(ROOMS).find(([, r]) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)?.[0] || null;
export const inBuilding = (x, y) => x >= BLD.x && x <= BLD.x + BLD.w && y >= BLD.y && y <= BLD.y + BLD.h;

// ---------- Paredes ----------
function buildWalls() {
  const map = new Map(), rs = Object.entries(ROOMS);
  const perim = (h, a, b) => (h ? a === BLD.y || a === BLD.y + BLD.h : a === BLD.x || a === BLD.x + BLD.w);
  for (const [id, r] of rs) {
    const E4 = [['N', r.x, r.y, r.x + r.w, r.y], ['S', r.x, r.y + r.h, r.x + r.w, r.y + r.h], ['W', r.x, r.y, r.x, r.y + r.h], ['E', r.x + r.w, r.y, r.x + r.w, r.y + r.h]];
    for (const [s, x1, y1, x2, y2] of E4) {
      const h = s === 'N' || s === 'S'; if (perim(h, h ? y1 : x1)) continue;
      const gaps = (DOORS[id] || []).filter((d) => d.s === s).map((d) => [d.at - d.w / 2, d.at + d.w / 2]).sort((a, b) => a[0] - b[0]);
      let cur = h ? x1 : y1; const end = h ? x2 : y2, parts = [];
      for (const [a, b] of gaps) { if (a > cur) parts.push([cur, a]); cur = b; } if (cur < end) parts.push([cur, end]);
      let back = false;
      if (s === 'N') back = !rs.some(([i, q]) => i !== id && q.y + q.h === r.y && q.x < r.x + r.w && q.x + q.w > r.x);
      for (const [a, b] of parts) {
        const sg = h ? { x1: a, y1, x2: b, y2: y1 } : { x1, y1: a, x2: x1, y2: b };
        sg.horiz = h; sg.back = back; sg.k = (GLASS[id] || '').includes(s) ? 'glass' : 'solid'; sg.color = WALLCOL[id] || '#efe9e1'; sg.room = id;
        const key = `${sg.x1},${sg.y1},${sg.x2},${sg.y2}`, old = map.get(key);
        if (!old || (old.k === 'glass' && sg.k === 'solid')) map.set(key, sg); else if (back) old.back = true;
      }
    }
  }
  const b = BLD, w = (x1, y1, x2, y2, back) => ({ x1, y1, x2, y2, horiz: y1 === y2, back, k: 'window', color: '#e8e2da', room: 'ext' });
  return [...map.values(), w(b.x, b.y, b.x + b.w, b.y, true), w(b.x, b.y + b.h, b.x + b.w, b.y + b.h, false), w(b.x, b.y, b.x, b.y + b.h, false), w(b.x + b.w, b.y, b.x + b.w, b.y + b.h, false)];
}
export const WALLS = buildWalls();
export const wallH = (sg, mode) => (mode === 'raised' ? (sg.k === 'window' ? 26 : 22) : mode === 'cut' ? (sg.back ? (sg.k === 'window' ? 26 : 22) : sg.k === 'window' ? 10 : 8) : 2);
export function drawWall(c, sg, H) {
  const { x1, y1, x2, y2, k } = sg, col = sg.color;
  if (sg.horiz) {
    const x = Math.min(x1, x2), w = Math.abs(x2 - x1), y = y1;
    if (k === 'solid') { R(c, x, y - H, w, H, col); R(c, x, y - H, w, 2, shade(col, -0.14)); if (H > 6) { R(c, x, y - 2, w, 2, shade(col, -0.2)); R(c, x, y - H + 2, w, 1, 'rgba(255,255,255,.35)'); } }
    else {
      R(c, x, y - H, w, H, k === 'window' ? 'rgba(140,200,235,.55)' : 'rgba(190,232,248,.28)');
      if (H > 6) { c.fillStyle = 'rgba(255,255,255,.28)'; for (let i = x + 14; i < x + w; i += 60) c.fillRect(i, y - H + 1, 6, H - 2); }
      R(c, x, y - H, w, 1, 'rgba(255,255,255,.85)'); R(c, x, y - 2, w, 2, k === 'window' ? '#aeb6bf' : 'rgba(110,140,160,.85)');
      if (H > 12) { c.fillStyle = k === 'window' ? '#6b7480' : 'rgba(255,255,255,.6)'; const st = k === 'window' ? 46 : 38; for (let i = x; i <= x + w; i += st) c.fillRect(Math.round(i), y - H, 1, H); }
    }
  } else {
    const y = Math.min(y1, y2), h = Math.abs(y2 - y1), x = x1;
    if (k === 'solid') { R(c, x - 1, y - H, 3, h + H, col); R(c, x - 1, y - H, 3, 1, shade(col, -0.2)); R(c, x + 1, y - H, 1, h + H, shade(col, -0.18)); }
    else { R(c, x - 1, y - H, 3, h + H, k === 'window' ? 'rgba(140,200,235,.6)' : 'rgba(190,232,248,.35)'); R(c, x - 1, y - H, 3, 1, '#fff'); R(c, x, y - H, 1, h + H, k === 'window' ? '#7d8791' : 'rgba(255,255,255,.7)'); }
  }
}

// ---------- Grafo de navegação ----------
const N = { };
const nd = (id, x, y) => (N[id] = [x, y]);
[['o0', 125], ['w0', 230], ['o1', 285], ['o2', 435], ['o3', 585], ['e0', 710], ['o4', 735], ['o5', 885]].forEach(([i, x]) => nd(i, x, 182));
nd('w1', 230, 290); nd('w2', 230, 356); nd('w3', 230, 388); nd('wcN', 200, 356);
nd('s1', 430, 388); nd('s2', 570, 388); nd('s3', 710, 388);
nd('e1', 710, 258); nd('e2', 710, 290); nd('e3', 710, 370); nd('e4', 710, 495);
nd('bN', 285, 214); for (let i = 0; i < 6; i++) nd('A' + i, 290 + 70 * i, 290);
nd('bE', 690, 290); nd('bS', 430, 372); nd('hD', 570, 428); nd('hE', 420, 444); nd('mIn', 125, 220);
nd('copaIn', 736, 258); nd('loIn', 736, 370); nd('stIn', 736, 495);
['dir', 'ger', 'qa', 'rh', 'ux', 'be'].forEach((r, i) => nd('in_' + r, [125, 285, 435, 585, 735, 885][i], 158));
const EDGES = [['o0', 'w0'], ['w0', 'o1'], ['o1', 'o2'], ['o2', 'o3'], ['o3', 'e0'], ['e0', 'o4'], ['o4', 'o5'], ['w0', 'w1'], ['w1', 'w2'], ['w2', 'w3'], ['w2', 'wcN'], ['w3', 's1'], ['s1', 's2'], ['s2', 's3'],
  ['e0', 'e1'], ['e1', 'e2'], ['e2', 'e3'], ['e3', 's3'], ['s3', 'e4'], ['bN', 'o1'], ['bN', 'A0'], ['A0', 'A1'], ['A1', 'A2'], ['A2', 'A3'], ['A3', 'A4'], ['A4', 'A5'], ['A5', 'bE'], ['bE', 'e2'], ['A2', 'bS'], ['bS', 's1'],
  ['s2', 'hD'], ['hD', 'hE'], ['mIn', 'o0'], ['e1', 'copaIn'], ['e3', 'loIn'], ['e4', 'stIn'], ['in_dir', 'o0'], ['in_ger', 'o1'], ['in_qa', 'o2'], ['in_rh', 'o3'], ['in_ux', 'o4'], ['in_be', 'o5']];
const ADJ = {}; for (const [a, b] of EDGES) { const d = Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]); (ADJ[a] ||= []).push([b, d]); (ADJ[b] ||= []).push([a, d]); }
export function nearestNode(x, y) { let b = null, bd = 1e9; for (const [id, [nx, ny]] of Object.entries(N)) { const d = Math.hypot(nx - x, ny - y); if (d < bd) { bd = d; b = id; } } return b; }
export function route(a, b) {   // Dijkstra
  if (a === b) return [a]; const dist = { [a]: 0 }, prev = {}, q = new Set([a]);
  while (q.size) { let u = null; for (const k of q) if (u === null || dist[k] < dist[u]) u = k; q.delete(u); if (u === b) break;
    for (const [v, d] of ADJ[u] || []) if (dist[v] === undefined || dist[u] + d < dist[v]) { dist[v] = dist[u] + d; prev[v] = u; q.add(v); } }
  const p = []; for (let u = b; u; u = prev[u]) p.unshift(u); return p;
}
export const nodePt = (id) => N[id];

// ---------- Vagas de estacionamento ----------
const SLOT_W = 22;
export const slotPos = (row, i) => ({ x: 262 + i * SLOT_W, y: row === 'A' ? 793 : 858 });
const SLOT_PREF = {
  vip: ['A0'], alta: ['A1', 'A2', 'A3', 'A6', 'A7', 'A8'], media: ['A4', 'A5', 'A9', 'A10', 'B2', 'B3'], baixa: ['B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B5', 'B4', 'B12', 'B13'],
};
export function assignSlot(prio, taken) {
  const all = [...(SLOT_PREF[prio] || SLOT_PREF.baixa), ...SLOT_PREF.baixa, ...SLOT_PREF.media, ...SLOT_PREF.alta];
  for (const s of all) if (!taken.has(s)) { taken.add(s); return { id: s, ...slotPos(s[0], +s.slice(1)) }; }
  return { id: 'X', x: 650, y: 880 };
}

// ---------- Distribuição de mesas e pontos de interesse ----------
const BIG_ORDER = [[1, 0], [2, 0], [3, 0], [2, 1], [3, 1], [1, 1], [0, 0], [4, 0], [0, 1], [4, 1], [5, 0], [5, 1]];
export function layout(emps) {
  const seats = {}, desks = [];
  const bigEmps = emps.filter((e) => !OWN[e.id]).sort((a, b) => a.sort - b.sort);
  for (const e of emps) if (OWN[e.id]) {
    const r = ROOMS[OWN[e.id]], cx = r.x + 75;
    seats[e.id] = { x: cx, y: r.y + 52, desk: { x: cx, y: r.y + 70 }, node: 'in_' + OWN[e.id], entry: [[cx + 30, r.y + 56], [cx + 30, 150]], room: OWN[e.id] };
  }
  bigEmps.forEach((e, i) => {
    const [col, row] = BIG_ORDER[i % BIG_ORDER.length], sx = 290 + 70 * col, y = row ? 322 : 248;
    seats[e.id] = { x: sx, y, desk: { x: sx, y: y + 12 }, node: 'A' + col, entry: row ? [[sx, 296]] : [[sx + 35, y - 2], [sx + 35, 290]], room: 'big' };
  });
  const dr = ROOMS.dir; seats.eloa = { x: 115, y: 98, desk: { x: 115, y: 116 }, node: 'in_dir', entry: [[150, 104], [150, 150]], room: 'dir', exec: true };
  const coffee = [[766, 230], [786, 230], [806, 230], [826, 230]].map(([x, y]) => ({ x, y, node: 'copaIn', entry: [[736, 258]] }));
  const read = [[832, 342, 'sit'], [866, 342, 'sit'], [775, 384, 'sit'], [806, 402, 'sit'], [914, 392, 'sit'], [748, 410, '']].map(([x, y, s]) => ({ x, y, sit: !!s, node: 'loIn', entry: [[736, 370]] }));
  const talk = [[826, 386], [850, 386]].map(([x, y]) => ({ x, y, node: 'loIn', entry: [[736, 370]] }));
  const meet = [[62, 282], [198, 282], [90, 262], [110, 262], [130, 262], [150, 262], [170, 262]].map(([x, y]) => ({ x, y, sit: true, node: 'mIn', entry: [[x, 236]] }));
  const visit = { x: 115, y: 138, node: 'in_dir', entry: [[125, 150]] };
  const elev = [{ x: 396, y: 448, node: 'hE', entry: [[420, 446]], i: 0 }, { x: 436, y: 448, node: 'hE', entry: [[420, 446]], i: 1 }];
  const lobby = { x: 560, y: 470, node: 'hD', entry: [[570, 440]] };
  return { seats, coffee, read, talk, meet, visit, elev, lobby };
}

// ---------- Sprites de mobília ----------
const cache = new Map();
const memo = (k, f) => cache.get(k) || (cache.set(k, f()), cache.get(k));
const GR = ['#2f7d3a', '#3e9a4a', '#58b35a', '#78c96a'];
function leafBlob(c, x, y, r, s) { E(c, x, y, r, r * 0.85, GR[0]); E(c, x - 1, y - 1, r * 0.8, r * 0.7, GR[1]); E(c, x - r * 0.3, y - r * 0.4, r * 0.35, r * 0.3, GR[3]); void s; }
export const plant = (sz = 'md', pot = '#c46a3a') => memo('pl' + sz + pot, () => {
  const d = { sm: [14, 18, 3], md: [20, 28, 4.5], lg: [28, 42, 6.5] }[sz], [w, h, r] = d;
  return S(w, h, (c) => {
    const px = w / 2, ph = Math.round(h * 0.28);
    R(c, px - r * 0.7, h - ph, r * 1.4, ph, pot); R(c, px - r * 0.7, h - ph, r * 1.4, 2, shade(pot, -0.25)); R(c, px - r * 0.5, h - ph - 1, r, 1, '#4a3322');
    const rr = rng(hash(sz + pot));
    for (let i = 0; i < 6 + (sz === 'lg' ? 5 : 0); i++) leafBlob(c, px + (rr() - 0.5) * w * 0.7, h - ph - 4 - rr() * (h - ph - 10), r * (0.9 + rr() * 0.6));
  });
});
export const shelf = (w = 30, seed = 1) => memo('sh' + w + seed, () => S(w, 36, (c) => {
  R(c, 0, 0, w, 36, '#6b4527'); R(c, 1, 1, w - 2, 34, '#3b2616');
  const rr = rng(seed * 77 + w), cols = ['#c0392b', '#2980b9', '#27ae60', '#f1c40f', '#8e44ad', '#ecf0f1', '#e67e22', '#16a085'];
  for (let sh = 0; sh < 3; sh++) { let x = 2; const y0 = 2 + sh * 11; while (x < w - 4) { const bw = 2 + ((rr() * 3) | 0), bh = 6 + ((rr() * 4) | 0); R(c, x, y0 + 10 - bh, bw, bh, cols[(rr() * cols.length) | 0]); x += bw; } R(c, 1, y0 + 10, w - 2, 1, '#6b4527'); }
  R(c, 0, 35, w, 1, '#4a2f19');
}));
export function desk(o = {}) {
  return memo('dk' + JSON.stringify(o), () => { const W = o.exec ? 62 : 44; return S(W, 34, (c) => {
    const wood = o.plain ? '#b59a78' : o.exec ? '#6b3f26' : '#b37b45';
    R(c, 0, 12, W, 14, shade(wood, 0.12)); R(c, 0, 12, W, 1, shade(wood, 0.35)); R(c, 0, 26, W, 5, wood); R(c, 0, 30, W, 1, shade(wood, -0.3));
    R(c, 2, 31, 3, 3, '#333'); R(c, W - 5, 31, 3, 3, '#333');
    const mon = (x) => { R(c, x, 2, 14, 10, '#23262e'); R(c, x + 1, 3, 12, 7, '#2f3440'); R(c, x + 6, 12, 2, 2, '#444'); R(c, x + 12, 9, 1, 1, '#4dff88'); };
    if (!o.plain) { if (o.monitors === 2) { mon(W / 2 - 16); mon(W / 2 + 2); } else mon(W / 2 - 7); } else { R(c, W / 2 - 6, 4, 12, 8, '#2a2d35'); R(c, W / 2 - 1, 12, 2, 2, '#555'); }
    if (o.lamp) { R(c, 5, 6, 1, 7, '#333'); R(c, 3, 4, 6, 3, '#ff8a3d'); R(c, 4, 7, 4, 1, 'rgba(255,230,150,.7)'); }
    if (o.nerd) { R(c, 8, 8, 3, 5, '#6fc3ff'); R(c, 12, 10, 3, 3, '#ff6f91'); R(c, W - 10, 8, 3, 5, '#9b5de5'); }
    if (o.mugs) for (let i = 0; i < o.mugs; i++) R(c, W - 9 - i * 5, 14, 3, 3, i % 2 ? '#fff' : '#d9534f');
    if (o.planner) { R(c, 4, 15, 9, 6, '#f4efe0'); R(c, 4, 15, 9, 1, '#b33'); }
    if (o.plantTop) { R(c, W - 14, 6, 5, 4, '#c46a3a'); leafBlob(c, W - 11.5, 4, 3.5); }
    if (o.exec) { R(c, 4, 16, 14, 7, '#f4efe0'); R(c, 6, 18, 10, 1, '#999'); R(c, W - 14, 6, 10, 6, '#3a2d6b'); }
    R(c, o.nbx ?? W - 12, 19, 9, 6, o.nb || '#3d85c6'); R(c, (o.nbx ?? W - 12) + 1, 20, 7, 1, '#fff'); R(c, o.nbx ?? W - 12, 19, 1, 6, '#222');   // caderneta
  }); });
}
export const nbOffset = (o) => (o.exec ? 62 : 44) - 12 + 4;
export const chair = (col = '#2f3340') => memo('ch' + col, () => S(16, 20, (c) => { R(c, 2, 0, 12, 12, shade(col, 0.08)); R(c, 3, 1, 10, 9, col); R(c, 6, 12, 4, 5, '#444'); R(c, 2, 17, 12, 2, '#333'); R(c, 1, 18, 2, 2, '#222'); R(c, 13, 18, 2, 2, '#222'); }));
export const chairBack = (col = '#3a3f4c') => memo('cb' + col, () => S(16, 18, (c) => { R(c, 2, 0, 12, 11, col); R(c, 3, 1, 10, 8, shade(col, 0.1)); R(c, 6, 11, 4, 4, '#444'); R(c, 2, 15, 12, 2, '#333'); }));
export const sofa = (w = 54, col = '#8c8fa3') => memo('sf' + w + col, () => S(w, 26, (c) => {
  R(c, 2, 0, w - 4, 14, shade(col, -0.12)); R(c, 3, 1, w - 6, 8, col); R(c, 0, 8, 6, 16, shade(col, -0.2)); R(c, w - 6, 8, 6, 16, shade(col, -0.2)); R(c, 1, 9, 4, 3, col); R(c, w - 5, 9, 4, 3, col);
  R(c, 6, 12, w - 12, 11, shade(col, 0.1)); R(c, w / 2, 12, 1, 11, shade(col, -0.2)); R(c, 6, 22, w - 12, 2, shade(col, -0.3)); R(c, 3, 24, 3, 2, '#333'); R(c, w - 6, 24, 3, 2, '#333');
  R(c, 8, 4, 8, 7, '#ff9f5a'); R(c, w - 16, 4, 8, 7, '#6fd3b0');
}));
export const armchair = (col = '#6b3fa0') => memo('ac' + col, () => S(22, 24, (c) => { R(c, 2, 0, 18, 13, shade(col, -0.15)); R(c, 3, 1, 16, 9, col); R(c, 0, 8, 5, 14, shade(col, -0.2)); R(c, 17, 8, 5, 14, shade(col, -0.2)); R(c, 5, 11, 12, 10, shade(col, 0.12)); R(c, 3, 22, 3, 2, '#333'); R(c, 16, 22, 3, 2, '#333'); }));
export const beanbag = (col) => memo('bb' + col, () => S(22, 16, (c) => { E(c, 11, 9, 10, 6.5, shade(col, -0.2)); E(c, 11, 8, 9.5, 6, col); E(c, 8, 5, 3.5, 2, shade(col, 0.3)); R(c, 5, 2, 3, 2, shade(col, -0.1)); }));
export const table = (w = 30, h = 18, col = '#b37b45') => memo('tb' + w + h + col, () => S(w, h + 8, (c) => { E(c, w / 2, h / 2 + 2, w / 2, h / 2, shade(col, -0.25)); E(c, w / 2, h / 2, w / 2, h / 2 - 1, col); E(c, w / 2 - 2, h / 2 - 2, w / 2 - 6, h / 2 - 5, shade(col, 0.15)); R(c, w / 2 - 1, h, 2, 7, '#5a3d22'); R(c, w / 2 - 5, h + 6, 10, 2, '#4a3220'); }));
export const woodChair = () => memo('wch', () => S(12, 18, (c) => { R(c, 1, 0, 10, 9, '#a5683b'); R(c, 2, 1, 8, 6, '#c4844f'); R(c, 1, 9, 10, 2, '#8a5530'); R(c, 1, 11, 2, 6, '#6b4527'); R(c, 9, 11, 2, 6, '#6b4527'); }));
export const rect = (w, h, fn) => S(w, h, fn);
export const fridge = () => memo('fr', () => S(18, 36, (c) => { R(c, 0, 0, 18, 36, '#d7dde3'); R(c, 0, 0, 18, 1, '#fff'); R(c, 1, 13, 16, 1, '#8a949c'); R(c, 14, 4, 2, 6, '#8a949c'); R(c, 14, 17, 2, 10, '#8a949c'); R(c, 3, 6, 5, 4, '#ff6f91'); R(c, 0, 35, 18, 1, '#9aa4ac'); }));
export const coffeeM = () => memo('cm', () => S(16, 18, (c) => { R(c, 0, 0, 16, 18, '#3a3f4a'); R(c, 1, 1, 14, 5, '#555c6a'); R(c, 4, 8, 8, 6, '#14161c'); R(c, 6, 12, 4, 3, '#fff'); R(c, 11, 2, 2, 2, '#ff5a4d'); R(c, 0, 17, 16, 1, '#222'); }));
export const micro = () => memo('mw', () => S(14, 9, (c) => { R(c, 0, 0, 14, 9, '#c9ccd2'); R(c, 1, 1, 9, 7, '#2a2d35'); R(c, 11, 2, 2, 5, '#6b7380'); }));
export const counter = (w = 40, top = '#e8e2d6') => memo('ct' + w + top, () => S(w, 22, (c) => { R(c, 0, 0, w, 6, top); R(c, 0, 0, w, 1, '#fff'); R(c, 0, 6, w, 15, '#a56d3f'); for (let x = 2; x < w - 2; x += 14) { R(c, x, 8, 12, 11, '#b97d4b'); R(c, x + 5, 10, 2, 2, '#e8d9a0'); } R(c, 0, 21, w, 1, '#5a3a20'); }));
export const sink = () => memo('sk', () => S(24, 22, (c) => { R(c, 0, 6, 24, 15, '#a56d3f'); R(c, 0, 4, 24, 3, '#e8e2d6'); R(c, 5, 4, 14, 2, '#8fb2c4'); R(c, 11, 0, 2, 5, '#aab'); R(c, 9, 0, 6, 1, '#aab'); R(c, 0, 21, 24, 1, '#5a3a20'); }));
export const cooler = () => memo('wcool', () => S(12, 28, (c) => { R(c, 1, 0, 10, 10, '#8fd0ff'); R(c, 2, 1, 8, 6, '#bfe8ff'); R(c, 0, 10, 12, 18, '#e4e7ec'); R(c, 4, 14, 4, 2, '#4aa3ff'); R(c, 4, 18, 4, 2, '#ff6a5a'); }));
export const arcade = () => memo('arc', () => S(20, 38, (c) => { R(c, 0, 0, 20, 38, '#3b2a78'); R(c, 1, 0, 18, 3, '#ff4fa3'); R(c, 3, 5, 14, 12, '#111'); R(c, 4, 6, 12, 10, '#35e0ff'); R(c, 6, 9, 3, 3, '#ff4fa3'); R(c, 11, 11, 3, 3, '#ffe14a'); R(c, 3, 19, 14, 6, '#5a45b0'); R(c, 6, 21, 2, 2, '#ff3b3b'); R(c, 12, 21, 2, 2, '#4aff6a'); R(c, 0, 37, 20, 1, '#1c1240'); }));
export const bench = (w = 40) => memo('bn' + w, () => S(w, 14, (c) => { R(c, 0, 0, w, 4, '#a5683b'); R(c, 0, 4, w, 3, '#8a5530'); R(c, 3, 7, 3, 6, '#444'); R(c, w - 6, 7, 3, 6, '#444'); }));
export const cabinet = () => memo('fc', () => S(18, 26, (c) => { R(c, 0, 0, 18, 26, '#8c95a0'); for (let i = 0; i < 3; i++) { R(c, 1, 1 + i * 8, 16, 7, '#a9b2bc'); R(c, 7, 4 + i * 8, 4, 1, '#333'); } }));
export const rack = () => memo('rk', () => S(20, 40, (c) => { R(c, 0, 0, 20, 40, '#1f232b'); for (let i = 0; i < 7; i++) { R(c, 2, 2 + i * 5, 16, 4, '#2d333f'); R(c, 14, 3 + i * 5, 2, 1, i % 3 ? '#4aff6a' : '#ffb84a'); } }));
export const boxes = () => memo('bx', () => S(24, 16, (c) => { R(c, 0, 5, 12, 10, '#c8a26a'); R(c, 0, 5, 12, 2, '#a98450'); R(c, 11, 0, 12, 15, '#d4b27c'); R(c, 11, 0, 12, 2, '#b99660'); R(c, 16, 0, 2, 15, '#b99660'); }));
export const printer = () => memo('pr', () => S(24, 20, (c) => { R(c, 0, 6, 24, 13, '#d6d9de'); R(c, 3, 2, 18, 5, '#f4f4f4'); R(c, 4, 12, 16, 2, '#555'); R(c, 18, 9, 3, 1, '#4aff6a'); }));
export const stall = () => memo('stall', () => S(28, 40, (c) => { R(c, 0, 0, 28, 38, '#9fb5c4'); R(c, 1, 1, 26, 36, '#bcd0dc'); R(c, 4, 4, 20, 30, '#a9c0cf'); R(c, 22, 18, 2, 3, '#555'); R(c, 0, 38, 28, 2, '#6b7f8c'); R(c, 3, 34, 22, 2, 'rgba(0,0,0,.12)'); }));
export const wcSink = () => memo('wsk', () => S(20, 20, (c) => { R(c, 0, 6, 20, 13, '#e8eef2'); R(c, 3, 4, 14, 3, '#fff'); R(c, 9, 0, 2, 5, '#9ab'); R(c, 0, 19, 20, 1, '#aab'); }));
export const reception = () => memo('rec', () => S(96, 34, (c) => {
  R(c, 0, 8, 96, 22, '#f2f2f5'); R(c, 0, 8, 96, 2, '#fff'); R(c, 0, 24, 96, 6, '#e0e0ea'); R(c, 0, 29, 96, 2, '#b45cff'); R(c, 0, 31, 96, 3, 'rgba(180,92,255,.35)');
  R(c, 6, 0, 16, 9, '#23262e'); R(c, 7, 1, 14, 6, '#35e0ff'); R(c, 13, 9, 2, 2, '#444'); R(c, 70, 4, 6, 5, '#c46a3a'); leafBlob(c, 73, 3, 4); R(c, 40, 3, 10, 6, '#fff'); R(c, 42, 4, 6, 1, '#999');
}));
export const elevFrame = () => memo('ef', () => S(36, 44, (c) => { R(c, 0, 0, 36, 44, '#aeb6bf'); R(c, 2, 4, 32, 40, '#20242c'); R(c, 6, 0, 24, 3, '#222'); R(c, 8, 1, 3, 1, '#ff5a4d'); R(c, 24, 1, 3, 1, '#4aff6a'); }));
export const elevCore = () => memo('ecore', () => S(88, 54, (c) => {
  R(c, 0, 8, 88, 46, '#d9d4cc'); R(c, 0, 0, 88, 8, '#f1ede6'); R(c, 0, 8, 88, 1, '#fff'); R(c, 0, 50, 88, 4, '#a9a39a'); R(c, 0, 0, 2, 54, '#bdb7ae'); R(c, 86, 0, 2, 54, '#bdb7ae');
  for (const x0 of [6, 46]) { R(c, x0, 11, 36, 43, '#8a929c'); R(c, x0 + 2, 13, 32, 41, '#14171d'); R(c, x0 + 2, 13, 32, 3, '#0b0d11'); R(c, x0 + 2, 13, 2, 41, '#0b0d11'); R(c, x0 + 12, 9, 12, 3, '#1d2027'); R(c, x0 + 14, 10, 3, 1, '#ff5a4d'); R(c, x0 + 19, 10, 3, 1, '#4aff6a'); }
  R(c, 42, 24, 4, 6, '#3a3f4a'); R(c, 43, 25, 2, 2, '#ffd86b');
}), 44);
export function drawElev(c, x, y, open) {   // x,y = base-centro
  const g = Math.round(open * 15);
  R(c, x - 15, y - 40, 15 - g, 40, '#c4ccd4'); R(c, x + g, y - 40, 15 - g, 40, '#c4ccd4'); R(c, x - 15, y - 40, 1, 40, '#8f98a2'); R(c, x + 14, y - 40, 1, 40, '#8f98a2'); R(c, x - 1, y - 40, 2, 40, '#7b848e');
  if (open > 0.2) R(c, x - g, y - 38, g * 2, 38, `rgba(255,236,170,${0.55 * open})`);
}
export const clock = () => memo('clk', () => S(12, 12, (c) => { E(c, 6, 6, 5.5, 5.5, '#2b2b33'); E(c, 6, 6, 4.5, 4.5, '#fff'); R(c, 6, 3, 1, 4, '#222'); R(c, 6, 6, 3, 1, '#222'); }));
export const wallTV = (w = 36, h = 20) => memo('tv' + w, () => S(w, h, (c) => { R(c, 0, 0, w, h, '#14161b'); R(c, 1, 1, w - 2, h - 2, '#1f3a5f'); R(c, 3, 3, w - 6, 3, '#35e0ff'); R(c, 3, 8, (w - 6) * 0.6, 2, '#ff6f91'); R(c, 3, 12, (w - 6) * 0.4, 2, '#ffe14a'); }));
export const whiteboard = (w = 44, h = 22, type = 'flow') => memo('wb' + w + type, () => S(w, h, (c) => {
  R(c, 0, 0, w, h, '#9aa3ad'); R(c, 1, 1, w - 2, h - 3, '#fbfbff'); R(c, 1, h - 2, w - 2, 1, '#c3c9d0');
  if (type === 'flow') { R(c, 4, 4, 9, 5, '#ffd84a'); R(c, 18, 4, 9, 5, '#6fc3ff'); R(c, 32, 4, 8, 5, '#ff8fb1'); R(c, 13, 6, 5, 1, '#444'); R(c, 27, 6, 5, 1, '#444'); R(c, 8, 9, 1, 4, '#444'); R(c, 4, 13, 12, 5, '#8fe3a0'); R(c, 22, 13, 14, 1, '#888'); R(c, 22, 16, 10, 1, '#888'); }
  if (type === 'chart') { R(c, 5, 15, 4, 3, '#4aa3ff'); R(c, 11, 11, 4, 7, '#4aa3ff'); R(c, 17, 8, 4, 10, '#ff6f91'); R(c, 23, 13, 4, 5, '#4aa3ff'); R(c, 30, 5, 10, 1, '#555'); R(c, 30, 8, 8, 1, '#555'); }
  if (type === 'sprint') { for (let i = 0; i < 3; i++) { R(c, 3 + i * 14, 3, 12, 15, '#eef1f6'); for (let j = 0; j < 3; j++) R(c, 4 + i * 14, 5 + j * 4, 10, 3, ['#ffd84a', '#8fe3a0', '#ff9fb1'][(i + j) % 3]); } }
}));
export const cork = (w = 38, h = 24, seed = 3) => memo('ck' + w, () => S(w, h, (c) => {
  R(c, 0, 0, w, h, '#7a4f2d'); R(c, 2, 2, w - 4, h - 4, '#c99a5e'); const rr = rng(seed), cols = ['#ffe14a', '#ff8fb1', '#8fe3a0', '#6fc3ff', '#ffb84a', '#d9a6ff'];
  for (let i = 0; i < 11; i++) { const x = 4 + ((rr() * (w - 14)) | 0), y = 4 + ((rr() * (h - 12)) | 0); R(c, x, y, 7, 6, cols[i % 6]); R(c, x + 3, y, 1, 1, '#d33'); R(c, x + 1, y + 2, 5, 1, 'rgba(0,0,0,.25)'); }
}));
export const art = (kind) => memo('art' + kind, () => S(16, 20, (c) => {
  R(c, 0, 0, 16, 20, '#2a2330'); R(c, 1, 1, 14, 18, '#14101c');
  if (kind === 'arcane1') { E(c, 8, 10, 5, 5, '#35e0ff'); E(c, 8, 10, 3, 3, '#14101c'); for (let a = 0; a < 6; a++) R(c, 7 + Math.round(Math.cos(a) * 5), 9 + Math.round(Math.sin(a) * 5), 2, 2, '#35e0ff'); R(c, 7, 9, 2, 2, '#ff4fa3'); }
  if (kind === 'arcane2') { R(c, 3, 3, 10, 14, '#3a1f6b'); R(c, 5, 5, 6, 10, '#ff4fa3'); R(c, 7, 7, 2, 6, '#35e0ff'); R(c, 4, 15, 8, 1, '#9b5de5'); }
  if (kind === 'owl') { E(c, 8, 11, 4.5, 5.5, '#8a5a3a'); E(c, 8, 7, 4, 3.5, '#a9754c'); R(c, 5, 6, 2, 2, '#ffe14a'); R(c, 9, 6, 2, 2, '#ffe14a'); R(c, 6, 7, 1, 1, '#000'); R(c, 10, 7, 1, 1, '#000'); R(c, 7, 9, 2, 1, '#e8a33a'); R(c, 3, 3, 3, 3, '#a9754c'); R(c, 10, 3, 3, 3, '#a9754c'); }
  if (kind === 'crest') { R(c, 3, 3, 10, 12, '#7a1d2b'); R(c, 3, 3, 5, 6, '#d9b13b'); R(c, 8, 9, 5, 6, '#d9b13b'); R(c, 5, 15, 6, 2, '#7a1d2b'); R(c, 7, 7, 2, 2, '#fff'); }
  if (kind === 'book') { R(c, 3, 5, 10, 10, '#7a2d9a'); R(c, 4, 6, 8, 8, '#f4e8c0'); R(c, 8, 6, 1, 8, '#a9854c'); R(c, 5, 8, 2, 1, '#a9854c'); R(c, 10, 9, 1, 1, '#ffd84a'); R(c, 6, 11, 2, 1, '#a9854c'); }
  if (kind === 'shield') { R(c, 3, 3, 10, 9, '#35e0ff'); R(c, 4, 12, 8, 2, '#35e0ff'); R(c, 6, 14, 4, 2, '#35e0ff'); R(c, 4, 4, 8, 8, '#14243a'); R(c, 7, 5, 2, 7, '#35e0ff'); R(c, 5, 7, 6, 2, '#35e0ff'); }
  if (kind === 'palette') { R(c, 2, 2, 12, 16, '#f6f1ea'); ['#ff6f91', '#ffd84a', '#6fe3b0', '#6fc3ff', '#b57bff', '#ff9a4a'].forEach((cl, i) => R(c, 3 + (i % 2) * 5, 3 + ((i / 2) | 0) * 5, 4, 4, cl)); }
  if (kind === 'neonA') { R(c, 1, 1, 14, 18, '#150f26'); R(c, 3, 3, 10, 14, '#2b1760'); R(c, 4, 4, 8, 1, '#ff4fa3'); R(c, 4, 15, 8, 1, '#35e0ff'); E(c, 8, 10, 3, 3, '#9b5de5'); }
}));
export const wallScreen = (type) => memo('ws' + type, () => S(44, 24, (c) => {
  R(c, 0, 0, 44, 24, '#15171c'); R(c, 1, 1, 42, 20, '#0d1a14'); R(c, 18, 22, 8, 2, '#333');
  if (type === 'code') for (let i = 0; i < 6; i++) { R(c, 3, 3 + i * 3, 4 + ((i * 7) % 18), 1, '#4aff6a'); R(c, 24, 3 + i * 3, 3 + ((i * 5) % 12), 1, '#35e0ff'); }
  if (type === 'quota') for (let i = 0; i < 5; i++) { R(c, 3, 3 + i * 4, 36, 2, '#1d2a24'); R(c, 3, 3 + i * 4, 14 + ((i * 9) % 22), 2, i === 4 ? '#ffb84a' : '#4aff6a'); }
  if (type === 'alert') { R(c, 4, 4, 14, 6, '#ff4d4d'); R(c, 22, 4, 16, 2, '#888'); R(c, 22, 8, 12, 2, '#888'); R(c, 4, 13, 34, 2, '#4aff6a'); R(c, 4, 17, 20, 2, '#ffb84a'); }
}));
export const flat = (w, h, col) => memo('fl' + w + h + col, () => S(w, h, (c) => { R(c, 0, 0, w, h, col); R(c, 0, 0, w, 1, shade(col, 0.3)); }));
export const lamp = () => memo('lamp', () => S(10, 34, (c) => { R(c, 4, 6, 2, 26, '#555'); R(c, 1, 32, 8, 2, '#333'); R(c, 0, 0, 10, 8, '#ffd9a0'); R(c, 1, 1, 8, 4, '#fff1c8'); }));
export const planter = (w = 40) => memo('pln' + w, () => S(w, 18, (c) => { R(c, 0, 8, w, 9, '#8d8a84'); R(c, 0, 8, w, 2, '#b3b0aa'); const rr = rng(w); for (let x = 3; x < w - 2; x += 5) leafBlob(c, x, 6 - ((rr() * 3) | 0), 4 + rr() * 2); for (let x = 6; x < w - 6; x += 12) { R(c, x, 2, 2, 2, '#ff6f91'); R(c, x + 4, 4, 2, 2, '#ffd84a'); } }));
export const dog = (state, t) => (c, x, y) => {   // desenhado direto (animado)
  const wag = Math.sin(t * 12) > 0 ? 1 : 0;
  if (state === 'sleep') { E(c, x, y - 4, 8, 4, '#e0983e'); E(c, x - 6, y - 4, 3.5, 3.2, '#f2b866'); R(c, x - 9, y - 7, 2, 2, '#b86f24'); R(c, x + 6, y - 6, 3, 2, '#e0983e'); R(c, x - 8, y - 5, 1, 1, '#222'); c.fillStyle = '#fff'; c.font = '6px monospace'; c.fillText('z', x + 2, y - 10 - ((t * 3) % 3)); return; }
  E(c, x, y, 7, 2, 'rgba(0,0,0,.2)'); const l = state === 'walk' ? Math.round(Math.sin(t * 14)) : 0;
  R(c, x - 5, y - 3 + l, 2, 3, '#b86f24'); R(c, x - 1, y - 3 - l, 2, 3, '#b86f24'); R(c, x + 3, y - 3 + l, 2, 3, '#b86f24');
  E(c, x, y - 6, 7, 4, '#e0983e'); E(c, x + 1, y - 4, 5, 2, '#f7e2b8'); R(c, x - 9, y - 9 - wag, 2, 4, '#e0983e');
  E(c, x + 7, y - 9, 4, 3.5, '#f2b866'); R(c, x + 4, y - 13, 2, 4, '#b86f24'); R(c, x + 9, y - 13, 2, 4, '#b86f24'); R(c, x + 9, y - 10, 2, 2, '#222'); R(c, x + 11, y - 9, 1, 1, '#222'); R(c, x + 8, y - 8, 1, 1, '#ff7a8a');
};
const CARCOL = [['preto', '#26272d'], ['prata', '#b8bcc4'], ['branco', '#f2f2f2'], ['turquesa', '#1fb5b0'], ['grafite', '#575b66'], ['amarelo', '#f5c518'], ['azul claro', '#8fc8ff'], ['vermelho', '#d83a3a'], ['bege', '#d9c7a0'], ['menta', '#8fe3c0'], ['roxo', '#7b3fc4']];
export const carColor = (s = '') => (CARCOL.find(([k]) => s.toLowerCase().includes(k)) || [0, shade('#6688aa', (hash(s) % 5) / 10)])[1];
export function carType(s = '') { s = s.toLowerCase(); return s.includes('suv') ? 'suv' : s.includes('espor') ? 'sport' : s.includes('fusca') ? 'fusca' : s.includes('hatch') ? 'hatch' : s.includes('compacto') ? 'compact' : 'sedan'; }
export const car = (type, col) => memo('car' + type + col, () => {
  const d = { suv: [24, 17], sport: [24, 13], fusca: [19, 15], hatch: [19, 14], compact: [17, 13], sedan: [23, 14] }[type] || [22, 14], [w, h] = d;
  return S(w, h + 2, (c) => {
    R(c, 1, h - 1, w - 2, 3, 'rgba(0,0,0,.28)');
    if (type === 'fusca') { E(c, w / 2, h / 2 + 2, w / 2 - 1, h / 2 - 1, shade(col, -0.2)); E(c, w / 2, h / 2 + 1, w / 2 - 1, h / 2 - 2, col); E(c, w / 2, h / 2 - 1, w / 2 - 5, 3, '#2a3b4a'); }
    else { R(c, 1, 3, w - 2, h - 5, shade(col, -0.2)); R(c, 1, 2, w - 2, h - 6, col); R(c, 3, 0, w - 6, 5, shade(col, -0.1)); R(c, 4, 1, w - 8, 3, '#2a3b4a'); R(c, 5, 1, 2, 1, '#6fa3c4'); R(c, 2, 5, w - 4, 1, shade(col, 0.2)); }
    R(c, 2, h - 6, 3, 2, '#ffe9a0'); R(c, w - 5, h - 6, 3, 2, '#ffe9a0'); R(c, 0, h - 3, 3, 4, '#15151a'); R(c, w - 3, h - 3, 3, 4, '#15151a'); R(c, w / 2 - 3, h - 5, 6, 1, '#555');
  });
});

// ---------- Árvores / exterior ----------
function tree(c, x, y, r, rr) {
  E(c, x + 3, y + r * 0.5, r, r * 0.7, 'rgba(10,35,15,.45)');
  const g = ['#2c6b34', '#357a3b', '#43924a', '#5aae5b'][(rr() * 3) | 0];
  E(c, x, y, r, r * 0.85, shade(g, -0.2)); E(c, x - 1, y - 1, r * 0.85, r * 0.7, g); E(c, x - r * 0.3, y - r * 0.35, r * 0.4, r * 0.3, shade(g, 0.25));
  for (let i = 0; i < 4; i++) R(c, x + (rr() - 0.5) * r * 1.2, y + (rr() - 0.5) * r, 2, 1, shade(g, 0.35));
}
function forest(c, x, y, w, h, seed, step) {
  const rr = rng(seed), list = [];
  for (let j = y; j < y + h; j += step) for (let i = x; i < x + w; i += step) list.push([i + rr() * step, j + rr() * step, 9 + rr() * 8]);
  list.sort((a, b) => a[1] - b[1]); for (const [a, b, r] of list) tree(c, a, b, r, rr);
}
const planks = (c, x, y, w, h, base, seed) => { const rr = rng(seed); R(c, x, y, w, h, base); for (let yy = y, i = 0; yy < y + h; yy += 5, i++) { R(c, x, yy, w, 5, i % 2 ? shade(base, 0.03) : shade(base, -0.02)); R(c, x, yy + 4, w, 1, shade(base, -0.12)); for (let xx = x + rr() * 40; xx < x + w; xx += 38 + rr() * 30) R(c, xx, yy, 1, 4, shade(base, -0.14)); } };
const tiles = (c, x, y, w, h, a, b, s) => { for (let yy = 0; yy < h; yy += s) for (let xx = 0; xx < w; xx += s) R(c, x + xx, y + yy, Math.min(s, w - xx), Math.min(s, h - yy), ((xx / s + yy / s) | 0) % 2 ? a : b); };
const carpet = (c, x, y, w, h, base) => { R(c, x, y, w, h, base); c.fillStyle = shade(base, -0.05); for (let yy = 0; yy < h; yy += 4) for (let xx = (yy / 4) % 2 ? 2 : 0; xx < w; xx += 4) c.fillRect(x + xx, y + yy, 1, 1); };
const rug = (c, x, y, w, h, main, border, acc) => { R(c, x, y, w, h, border); R(c, x + 3, y + 3, w - 6, h - 6, main); R(c, x + 6, y + 6, w - 12, 1, acc); R(c, x + 6, y + h - 7, w - 12, 1, acc); R(c, x + 6, y + 6, 1, h - 12, acc); R(c, x + w - 7, y + 6, 1, h - 12, acc); for (let i = x + 10; i < x + w - 10; i += 9) R(c, i, y + h / 2 - 1, 3, 3, acc); for (let i = x; i < x + w; i += 4) { R(c, i, y - 1, 2, 1, border); R(c, i, y + h, 2, 1, border); } };

export function renderStatic() {
  const W = WORLD; return mk(W.w, W.h, (c) => {
    c.translate(-W.x, -W.y);
    R(c, W.x, W.y, W.w, W.h, '#4f8f4b');
    // telhados vizinhos (norte)
    for (const [x, w] of [[-140, 150], [30, 120], [170, 240], [420, 170], [610, 230], [850, 290]]) { R(c, x, -120, w, 138, '#7d838d'); R(c, x, -120, w, 3, '#9aa0aa'); for (let i = x + 6; i < x + w - 20; i += 38) { R(c, i, -90 + ((i * 7) % 30), 16, 12, '#a9afb8'); R(c, i, -78 + ((i * 7) % 30), 16, 2, '#6c727c'); } for (let yy = -120; yy < 18; yy += 14) R(c, x, yy, w, 1, '#747a84'); }
    R(c, W.x, 18, W.w, 18, '#5d636d');
    // florestas laterais e fundo
    forest(c, W.x, 30, 156, 690, 11, 17); forest(c, 984, 30, 160, 690, 12, 17);
    // terraço
    R(c, 16, 36, 968, 528, '#cdc5b9'); for (let x = 16; x < 984; x += 24) R(c, x, 36, 1, 528, '#c0b8ab'); for (let y = 36; y < 564; y += 24) R(c, 16, y, 968, 1, '#c0b8ab');
    R(c, 16, 36, 968, 3, '#9d958a'); R(c, 16, 561, 968, 3, '#9d958a'); R(c, 16, 36, 3, 528, '#9d958a'); R(c, 981, 36, 3, 528, '#9d958a');
    // facade
    R(c, 16, 564, 968, 136, '#bdb7ad'); R(c, 16, 564, 968, 4, '#8f897f');
    for (let row = 0; row < 4; row++) for (let x = 28; x < 970; x += 34) { const y = 574 + row * 31; R(c, x, y, 28, 22, '#5e86a6'); R(c, x + 1, y + 1, 26, 8, '#9cc9e6'); R(c, x + 1, y + 9, 26, 12, '#6c9bbc'); R(c, x + 13, y, 2, 22, '#8f98a2'); R(c, x, y + 22, 28, 2, '#9a948a'); R(c, x + 4, y + 3, 6, 1, 'rgba(255,255,255,.6)'); }
    R(c, 300, 664, 80, 36, '#2a3340'); R(c, 302, 666, 36, 34, '#6f8ea6'); R(c, 342, 666, 36, 34, '#6f8ea6'); R(c, 339, 666, 2, 34, '#9aa'); R(c, 290, 656, 100, 8, '#b02a3a'); R(c, 290, 664, 100, 2, '#7a1d2b');
    // rua e calçada
    R(c, W.x, 700, W.w, 46, '#464a54'); for (let x = W.x; x < W.x + W.w; x += 30) R(c, x, 722, 16, 2, '#e8d06a'); R(c, W.x, 700, W.w, 2, '#9a9ea8'); R(c, W.x, 744, W.w, 2, '#9a9ea8');
    R(c, W.x, 746, W.w, 14, '#cfc9bf'); for (let x = W.x; x < W.x + W.w; x += 20) R(c, x, 746, 1, 14, '#bdb7ad');
    // gramado + estacionamento
    R(c, W.x, 760, W.w, 160, '#5b9a52'); R(c, 190, 758, 410, 134, '#50535d'); R(c, 190, 758, 410, 2, '#6c707a');
    for (let r = 0; r < 2; r++) for (let i = 0; i <= 14; i++) R(c, 251 + i * SLOT_W, r ? 843 : 778, 1, 30, '#e9e9ee');
    R(c, 251, 778, 308, 1, '#e9e9ee'); R(c, 251, 872, 308, 1, '#e9e9ee');
    for (let x = 262; x < 560; x += 24) R(c, x, 822, 10, 1, '#8a8e98');
    R(c, 196, 800, 8, 1, '#8a8e98');
    const v = slotPos('A', 0); R(c, v.x - 10, 780, 21, 26, '#2c3f8f'); R(c, v.x - 9, 781, 19, 24, '#3a54b8'); c.fillStyle = '#fff'; c.font = 'bold 6px monospace'; c.fillText('VIP', v.x - 7, 805);
    R(c, 214, 766, 18, 22, '#e8e2d6'); R(c, 214, 766, 18, 4, '#b02a3a'); R(c, 216, 774, 14, 8, '#6f8ea6'); R(c, 196, 790, 20, 2, '#d33'); R(c, 196, 790, 8, 2, '#fff');  // portaria + cancela
    for (const [x, y] of [[200, 762], [420, 762], [590, 762], [230, 888], [420, 888], [590, 888]]) { R(c, x, y - 14, 1, 14, '#333'); R(c, x - 2, y - 15, 5, 2, '#ffe9a0'); }
    forest(c, W.x, 905, W.w, 215, 21, 17);
    for (const [x, y, w, h] of [[640, 770, 330, 120]]) forest(c, x, y, w, h, 31, 21);
    // área externa: piscina com deck, espreguiçadeiras e guarda-sol
    R(c, 668, 800, 252, 96, '#d8c2a0'); R(c, 672, 804, 244, 88, '#c9ad86'); R(c, 680, 812, 228, 72, '#2a2f3a'); R(c, 684, 816, 220, 64, '#3fc1e0');
    for (let x = 700; x < 890; x += 26) R(c, x, 818, 14, 1, '#9be6f5'); R(c, 684, 816, 220, 3, '#bff3ff'); R(c, 892, 834, 8, 6, '#ffffff');
    for (const x of [690, 740]) { R(c, x, 896, 16, 6, '#f4f4f4'); R(c, x, 896, 16, 1, '#e6a0b0'); }
    for (const [x, y] of [[850, 900], [880, 900]]) { R(c, x, y - 12, 2, 16, '#6b4a2c'); R(c, x - 10, y - 14, 22, 5, '#ff7a8a'); R(c, x - 8, y - 9, 18, 2, '#ffe9f0'); }
    // janela da frente do terraço, planters, bancos
    for (let x = 60; x < 960; x += 120) c.drawImage(planter(40).cv, x, 543);
    for (let x = 100; x < 960; x += 240) c.drawImage(planter(40).cv, x, 40);
    c.drawImage(bench(46).cv, 66, 545 - 4); c.drawImage(bench(46).cv, 850, 545 - 4);
    for (const x of [24, 976]) for (let y = 70; y < 540; y += 90) { c.drawImage(planter(14).cv, x - 7, y); }
    // corrimão de vidro
    c.fillStyle = 'rgba(170,215,235,.35)'; c.fillRect(16, 558, 968, 6); c.fillStyle = '#c3ccd6'; c.fillRect(16, 558, 968, 1); for (let x = 16; x <= 984; x += 60) R(c, x, 556, 2, 8, '#8a95a1');
    // piso interno: corredores
    R(c, BLD.x, BLD.y, BLD.w, BLD.h, '#ddd6cb'); for (let x = BLD.x; x < BLD.x + BLD.w; x += 20) R(c, x, BLD.y, 1, BLD.h, '#cfc8bc'); for (let y = BLD.y; y < BLD.y + BLD.h; y += 20) R(c, BLD.x, y, BLD.w, 1, '#cfc8bc');
    for (const [id, r] of Object.entries(ROOMS)) {
      const { x, y, w, h } = r;
      if (r.floor === 'wood') planks(c, x, y, w, h, '#d6ae78', 5);
      else if (r.floor === 'office') carpet(c, x, y, w, h, '#cdc7bd');
      else if (r.floor === 'purple') carpet(c, x, y, w, h, '#6a3d9a');
      else if (r.floor === 'meet') planks(c, x, y, w, h, '#b88a58', 9);
      else if (r.floor === 'tile') tiles(c, x, y, w, h, '#efe9dd', '#ddd5c6', 8);
      else if (r.floor === 'lounge') planks(c, x, y, w, h, '#d2a066', 14);
      else if (r.floor === 'bath') tiles(c, x, y, w, h, '#e4f2f6', '#cfe5ec', 8);
      else if (r.floor === 'marble') { R(c, x, y, w, h, '#eae7e2'); const rr = rng(4); for (let i = 0; i < 30; i++) R(c, x + rr() * w, y + rr() * h, 14 + rr() * 30, 1, '#d6d1ca'); for (let i = x; i < x + w; i += 40) R(c, i, y, 1, h, '#ddd9d2'); }
      void id;
    }
    // tapetes
    rug(c, 58, 92, 140, 64, '#8a52c4', '#4b2a78', '#e0b6ff');
    carpet(c, 258, 218, 424, 146, '#8c97a6'); R(c, 258, 218, 424, 2, '#6f7a89'); R(c, 258, 362, 424, 2, '#6f7a89');
    carpet(c, 62, 252, 136, 56, '#7b8794'); R(c, 62, 252, 136, 1, '#5d6773');
    rug(c, 782, 352, 130, 62, '#e87fa5', '#5a4a8a', '#ffe14a'); R(c, 800, 366, 30, 12, '#6fd3b0'); R(c, 860, 384, 36, 14, '#ffb84a'); R(c, 820, 392, 24, 10, '#6fc3ff');
    R(c, 484, 468, 72, 40, '#4a4d57'); R(c, 486, 470, 68, 36, '#3a3d47'); R(c, 496, 484, 48, 1, '#6b6f7b');
    R(c, 744, 200, 90, 1, 'rgba(0,0,0,0)');
    // sombras suaves nas bases das paredes externas
    R(c, 40, 540, 920, 4, 'rgba(0,0,0,.12)');
  });
}

// ---------- Itens (mobília) por colaborador ----------
export function buildItems(emps, L) {
  const items = [], wall = [], hits = [];   // items: {spr,x,y}; wall: decor de parede (só aparece com paredes altas)
  const add = (spr, x, y, extra) => items.push({ spr, x, y, ...extra });
  const dec = (spr, x, y) => wall.push({ spr, x, y });
  const byId = Object.fromEntries(emps.map((e) => [e.id, e]));
  const deskOpts = (e) => {
    if (!e) return {};
    const t = e.traits || {};
    return { monitors: e.priority === 'alta' || e.model === 'pro' ? 2 : 1, plain: !!t.plain_desk, lamp: e.id === 'luna' || !!t.creative, nerd: e.id === 'luna' || !!t.creative, mugs: t.coffee_addict ? 3 : 0, planner: e.priority === 'alta', plantTop: e.id === 'gabi' || e.id === 'caio', nb: lookNb(e) };
  };
  const lookNb = (e) => ['#3d85c6', '#c0392b', '#27ae60', '#8e44ad', '#e67e22'][hash(e.id) % 5];
  // mesas dos colaboradores (cadeira + mesa)
  for (const [id, s] of Object.entries(L.seats)) {
    const e = id === 'eloa' ? { id, priority: 'alta', model: 'pro' } : byId[id];
    const o = id === 'eloa' ? { exec: true, monitors: 1, planner: true, nb: '#7b3fc4', lamp: true } : deskOpts(e);
    add(chair(id === 'eloa' ? '#4b2a78' : '#2f3340'), s.x, s.y + 4, { sy: s.y - 6 });
    add(desk(o), s.desk.x, s.desk.y + 12, { nb: { x: s.desk.x + (o.exec ? 21 : 16), y: s.desk.y + 2 }, owner: id });
    if (e || id === 'eloa') hits.push({ kind: 'notebook', id, x: s.desk.x + (o.exec ? 21 : 16), y: s.desk.y - 2, r: 7 });
  }
  // cadeiras vazias nas salas privativas (visitantes)
  for (const r of ['ger', 'qa', 'rh', 'ux', 'be']) { const R0 = ROOMS[r]; add(chairBack('#59617a'), R0.x + 50, R0.y + 100); add(chairBack('#59617a'), R0.x + 100, R0.y + 100); }
  // Diretoria
  add(shelf(34, 1), 60, 92); add(shelf(34, 2), 190, 92); add(shelf(30, 3), 152, 92); add(plant('lg'), 52, 160); add(plant('lg'), 200, 160); add(plant('md', '#fff'), 56, 124); add(plant('sm', '#b9653a'), 180, 130);
  add(armchair('#6b3fa0'), 86, 158); add(armchair('#6b3fa0'), 146, 158); add(table(20, 12, '#7a4a2a'), 116, 162);
  add(flat(8, 5, '#c0392b'), 175, 150); add(flat(7, 4, '#2980b9'), 175, 146); add(flat(8, 4, '#f1c40f'), 175, 142);
  dec(art('arcane1'), 92, 60); dec(art('neonA'), 112, 60); dec(art('arcane2'), 132, 60); dec(art('owl'), 156, 60); dec(art('crest'), 176, 60); dec(art('book'), 72, 60);
  // salas individuais
  const O5 = { ger: 'helena', qa: 'viktor', rh: 'icaro', ux: 'luna', be: 'caio' };
  for (const [r, owner] of Object.entries(O5)) {
    const R0 = ROOMS[r], x0 = R0.x;
    add(plant('md'), x0 + 12, R0.y + 100); add(plant('sm'), x0 + 138, R0.y + 100);
    if (r === 'ger') { dec(whiteboard(46, 22, 'sprint'), x0 + 50, 60); dec(clock(), x0 + 112, 60); add(shelf(28, 5), x0 + 128, R0.y + 34); }
    if (r === 'qa') { dec(art('shield'), x0 + 44, 60); dec(art('shield'), x0 + 100, 60); dec(wallScreen('alert'), x0 + 74, 60); add(cabinet(), x0 + 20, R0.y + 38); }
    if (r === 'rh') { dec(wallScreen('quota'), x0 + 76, 60); add(cabinet(), x0 + 20, R0.y + 38); add(cabinet(), x0 + 38, R0.y + 38); add(cabinet(), x0 + 130, R0.y + 38); }
    if (r === 'ux') { dec(art('palette'), x0 + 40, 60); dec(art('palette'), x0 + 60, 60); dec(art('neonA'), x0 + 90, 60); dec(art('arcane2'), x0 + 110, 60); add(beanbag('#b57bff'), x0 + 130, R0.y + 98); add(lamp(), x0 + 16, R0.y + 38); }
    if (r === 'be') { dec(wallScreen('code'), x0 + 76, 60); add(rack(), x0 + 130, R0.y + 40); }
    void owner;
  }
  // Reunião
  const T = { x: 130, y: 292 };
  add(table(116, 30, '#9a6a3c'), T.x, T.y);
  for (const x of [90, 110, 130, 150, 170]) { add(chair('#2f3340'), x, 264, { sy: 252 }); add(chairBack('#2f3340'), x, 308); }
  add(chair('#2f3340'), 58, 282); add(chair('#2f3340'), 202, 282);
  dec(whiteboard(60, 22, 'flow'), 92, 204);
  add(plant('lg'), 54, 330); add(plant('lg'), 206, 330); add(plant('md'), 56, 226); add(counter(36), 196, 232); add(coffeeM(), 192, 220);
  // Sala Grande
  for (const [i, x] of [[0, 262], [1, 676]]) { add(plant('lg'), x, 372); void i; }
  add(plant('md'), 252, 226); add(plant('md'), 690, 226); add(printer(), 262, 232 + 12); add(cooler(), 676, 242);
  add(plant('sm'), 360, 288); add(plant('sm'), 570, 288);
  dec(clock(), 650, 204); for (const [x, k] of [[290, 'sites'], [420, 'wa'], [550, 'team']]) wall.push({ spr: wallTV(100, 34), x, y: 204, tv: k });
  // Copa
  add(counter(122), 810, 228); add(coffeeM(), 770, 217); add(micro(), 818, 214); add(sink(), 856, 228); add(fridge(), 916, 232); add(shelf(26, 9), 944, 232);
  dec(cork(44, 26, 5), 800, 204); dec(clock(), 860, 204);
  add(table(32, 20, '#e8dcc4'), 842, 292); add(woodChair(), 824, 296); add(woodChair(), 860, 296); add(woodChair(), 842, 276); add(plant('md'), 740, 306);
  hits.push({ kind: 'mural', x: 800, y: 192, r: 20 });
  hits.push({ kind: 'pool', x: 792, y: 848, r: 46 });
  items.push({ spr: S(26, 34, (c) => { R(c, 0, 0, 26, 34, '#2b1d4a'); R(c, 3, 4, 20, 14, '#0b2b4a'); R(c, 5, 6, 16, 10, '#38e0ff'); R(c, 6, 22, 14, 3, '#ffd86b'); R(c, 4, 30, 18, 4, '#1d1431'); }), x: 935, y: 352 });
  hits.push({ kind: 'arcade', x: 935, y: 352, r: 16 });
  // Lounge
  add(shelf(30, 11), 746, 346); add(shelf(30, 12), 780, 346); add(sofa(56, '#8c8fa3'), 848, 352, { sy: 336 }); add(table(30, 16, '#a5683b'), 848, 382);
  add(beanbag('#ffd84a'), 776, 390, { sy: 376 }); add(beanbag('#4fd1c5'), 806, 408, { sy: 394 }); add(beanbag('#ff9a4a'), 914, 400, { sy: 386 }); add(arcade(), 942, 360); add(lamp(), 764, 372); add(plant('lg'), 944, 428);
  add(flat(20, 4, '#c97d3e'), 880, 424);
  // Sanitários
  [62, 90, 118].forEach((x) => add(stall(), x, 410)); add(wcSink(), 150, 404); add(wcSink(), 175, 404); add(plant('md'), 52, 468);
  dec(flat(18, 16, '#b8d8e6'), 150, 374); dec(flat(18, 16, '#b8d8e6'), 175, 374);
  // Almoxarifado/TI
  add(rack(), 740, 492); add(rack(), 762, 492); add(shelf(32, 20), 800, 492); add(boxes(), 850, 520); add(cabinet(), 900, 492); add(cabinet(), 920, 492);
  // Hall
  add(elevCore(), 416, 453, { sy: 447 }); add(S(1, 1, () => {}), 396, 453, { elevator: 0, sy: 447.5 }); add(S(1, 1, () => {}), 436, 453, { elevator: 1, sy: 447.5 });
  add(reception(), 560, 504); add(sofa(48, '#7a6fa8'), 420, 530); add(plant('lg'), 372, 470); add(plant('lg'), 628, 530); add(plant('md'), 372, 530);
  dec(flat(76, 12, '#241338'), 560, 414); wall.push({ neon: 'MULAREKS', x: 560, y: 414 }); 
  // Corredores
  add(plant('lg'), 52, 188); add(bench(40), 100, 342); add(plant('md'), 232, 395); add(plant('md'), 702, 396); add(plant('lg'), 948, 194); add(plant('md'), 52, 548 - 0);
  add(bench(44), 150, 530); add(plant('lg'), 220, 522); add(plant('lg'), 700, 522); add(bench(40), 540, 394);
  return { items, wall, hits };
}
