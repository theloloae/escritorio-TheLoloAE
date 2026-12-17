import { R, E, shade, hash } from './draw.js';
import { epx } from './smooth.js';
// Personagens chubby/chibi desenhados por código. Origem = centro dos pés.
const D = {
  eloa:   { skin: '#f3c9a5', hair: '#f2cf6a', style: 'long',    outfit: '#7b3fc4', pants: '#3b2a5a', acc: 'scarf', c1: '#d9b13b', c2: '#9b1d2b' },
  helena: { skin: '#f3c9a5', hair: '#a8421f', style: 'bun',     outfit: '#2b2d3a', pants: '#2b2d3a', acc: 'glasses' },
  viktor: { skin: '#e0ad84', hair: '#4a4a52', style: 'short',   outfit: '#7b8794', pants: '#3a3f4a', acc: 'glasses', brows: true },
  icaro:  { skin: '#9a6a46', hair: '#15151a', style: 'curly',   outfit: '#f1f1ee', pants: '#2f4f4f', acc: 'tie', c1: '#2e7d5b' },
  luna:   { skin: '#f0c4a0', hair: '#1fb5b0', style: 'bob',     outfit: '#ff7eb6', pants: '#4b5fa8', acc: 'headphones', c1: '#222' },
  caio:   { skin: '#c98f63', hair: '#1d1d26', style: 'short',   outfit: '#6b7280', pants: '#2b2f3a', acc: 'glasses' },
  maya:   { skin: '#f7d3b5', hair: '#e8c36a', style: 'pony',    outfit: '#f5c518', pants: '#3b4a6b', acc: 'none' },
  theo:   { skin: '#d9a47a', hair: '#7a4a2a', style: 'messy',   outfit: '#8fc8ff', pants: '#555a66', acc: 'none' },
  nina:   { skin: '#f7d3b5', hair: '#c0402b', style: 'pigtails',outfit: '#d83a3a', pants: '#2c2c3a', acc: 'glasses' },
  beto:   { skin: '#c98f63', hair: '#3a2a20', style: 'short',   outfit: '#d9c7a0', pants: '#5b4636', acc: 'beard' },
  gabi:   { skin: '#eab98f', hair: '#6fd3b0', style: 'short',   outfit: '#8fe3c0', pants: '#3f6f66', acc: 'clip', c1: '#ffd84a' },
};
const SK = ['#f7d3b5', '#eab98f', '#c98f63', '#9a6a46'], HR = ['#2b1d17', '#7a4a2a', '#c0602b', '#e8c36a', '#8a8f99'];
const OF = ['#e07a5f', '#3d85c6', '#81b29a', '#f2cc8f', '#9b5de5'], ST = ['short', 'curly', 'bob', 'messy', 'pony'];
export function lookFor(e) {
  const h = hash(e.id), g = D[e.id] || { skin: SK[h % 4], hair: HR[(h >> 3) % 5], style: ST[(h >> 5) % 5], outfit: OF[(h >> 7) % 5], pants: '#3a3f4a', acc: ['none', 'glasses', 'headphones'][(h >> 9) % 3] };
  return { ...g, ...(e.sprite || {}) };
}
export function drawChar(c, x, y, L, p) {
  const t = p.t || 0, a = p.anim || 'idle', sit = !!p.sit, face = p.face || 's', ex = p.expr || 'focused';
  const walk = a === 'walk', ph = Math.sin(t * 11);
  const bob = walk ? Math.abs(ph) * 1.3 : sit ? 0 : Math.sin(t * 2.2) * 0.5;
  c.save(); c.translate(Math.round(x), Math.round(y)); if (p.alpha !== undefined) c.globalAlpha = p.alpha;
  if (!sit) {
    E(c, 0, 0, 6, 2, 'rgba(0,0,0,.22)');
    const l = walk ? Math.round(ph * 1.6) : 0;
    R(c, -4, -3 - Math.max(0, l), 3, 3, L.pants); R(c, 1, -3 - Math.max(0, -l), 3, 3, L.pants);
    R(c, -4, -1 - Math.max(0, l), 3, 1, '#23232b'); R(c, 1, -1 - Math.max(0, -l), 3, 1, '#23232b');
  }
  const by = (sit ? -3 : -4) - Math.round(bob);          // base do corpo
  const hy = by - 11;                                     // centro da cabeça
  const dark = shade(L.outfit, -0.22);
  // cabelo de trás
  const hairBack = () => {
    if (L.style === 'long') { R(c, -7, hy - 1, 14, 11, L.hair); }
    if (L.style === 'bob') { R(c, -7, hy - 1, 14, 7, L.hair); }
    if (L.style === 'pigtails') { E(c, -8, hy + 2, 2.5, 3.5, L.hair); E(c, 8, hy + 2, 2.5, 3.5, L.hair); }
    if (L.style === 'pony') { E(c, 8, hy + 3, 2, 4, L.hair); R(c, 6, hy, 2, 1, '#ff6f91'); }
  };
  hairBack();
  // corpo
  E(c, 0, by - 4, 5.5, 4.6, L.outfit); E(c, 0, by - 1, 5.5, 2.4, dark); E(c, -1, by - 6, 2.5, 1.5, shade(L.outfit, 0.2));
  if (L.acc === 'tie') R(c, -1, by - 8, 2, 5, L.c1 || '#c00');
  if (L.acc === 'scarf') { R(c, -5, by - 9, 10, 2, L.c2); R(c, -5, by - 8, 10, 1, L.c1); R(c, 3, by - 8, 2, 5, L.c2); R(c, 3, by - 6, 2, 1, L.c1); }
  if (L.acc === 'beard') { /* desenhado no rosto */ }
  // braços / animações
  const arm = (dx, dy, h = 4) => R(c, dx, by - 8 + dy, 2, h, L.outfit);
  const hand = (dx, dy) => R(c, dx, by - 8 + dy, 2, 2, L.skin);
  const tt = Math.sin(t * 9) > 0 ? 1 : 0;
  if (a === 'walk') { arm(-7, ph > 0 ? 0 : 1); arm(5, ph > 0 ? 1 : 0); }
  else if (a === 'hand') { arm(-7, 1); R(c, 5, by - 15, 2, 8, L.outfit); hand(5 + Math.round(Math.sin(t * 8)), -9); }
  else if (a === 'talk') { arm(-7, tt ? -1 : 1); arm(5, tt ? 1 : -2); hand(-7, tt ? 2 : 4); hand(5, tt ? 4 : 1); }
  else if (a === 'type') { arm(-6, 3, 3); arm(4, 3, 3); R(c, -6 + tt, by - 4, 2, 2, L.skin); R(c, 4 - tt, by - 4, 2, 2, L.skin); }
  else if (a === 'read') { R(c, -5, by - 8, 10, 6, L.c1 && L.acc !== 'tie' ? '#c0392b' : '#3b6ea5'); R(c, -4, by - 7, 8, 4, '#fff7e0'); R(c, 0, by - 7, 1, 4, '#c9b99a'); arm(-7, 1, 3); arm(5, 1, 3); }
  else if (a === 'coffee') { arm(-7, 1); arm(5, -3, 6); R(c, 6, by - 13, 4, 4, '#fff'); R(c, 7, by - 12, 2, 2, '#5b3a29'); R(c, 10, by - 12, 1, 2, '#fff');
    for (let i = 0; i < 3; i++) R(c, 7 + (i % 2), by - 15 - ((t * 6 + i * 2) % 6 | 0), 1, 1, 'rgba(255,255,255,.7)'); }
  else if (a === 'phone') { arm(-7, 1); arm(5, -4, 7); R(c, 5, by - 17, 3, 5, '#222'); R(c, 6, by - 16, 1, 3, '#7fd4ff'); }
  else { arm(-7, 1); arm(5, 1); }
  if (L.acc === 'mug' || (L.mug && a === 'idle')) R(c, 7, by - 5, 3, 3, '#fff');
  // cabeça
  E(c, 0, hy, 6.9, 6.3, L.skin); E(c, 0, hy + 3, 5.8, 3, shade(L.skin, -0.05));
  if (face === 'n') {   // de costas
    E(c, 0, hy, 6.7, 6.2, L.hair);
  } else {
    const sx = face === 'e' ? 2 : face === 'w' ? -2 : 0;
    const eyeY = hy + 1, my = hy + 4;
    R(c, -6 + sx, eyeY + 2, 3, 2, 'rgba(255,105,135,.5)'); R(c, 3 + sx, eyeY + 2, 3, 2, 'rgba(255,105,135,.5)');   // bochechas
    const blink = Math.sin(t * 1.3) > 0.985;
    const eye = (px) => {
      if (blink && ex !== 'happy') return R(c, px, eyeY + 1, 2, 1, '#2a2a2a');
      if (ex === 'happy') { R(c, px, eyeY, 1, 1, '#2a2a2a'); R(c, px + 1, eyeY - 1, 1, 1, '#2a2a2a'); R(c, px + 2, eyeY, 1, 1, '#2a2a2a'); }
      else if (ex === 'tired') { R(c, px, eyeY + 1, 3, 1, '#2a2a2a'); R(c, px, eyeY + 2, 3, 1, 'rgba(90,60,120,.35)'); }
      else if (ex === 'attentive') { R(c, px, eyeY - 1, 2, 3, '#fff'); R(c, px + (face === 'e' ? 1 : 0), eyeY, 1, 2, '#1b1b1b'); }
      else { R(c, px, eyeY, 2, 3, '#2a2a2a'); R(c, px + 1, eyeY, 1, 1, '#fff'); }
    };
    eye(-4 + sx); eye(2 + sx);
    if (ex === 'frustrated') { R(c, -5 + sx, eyeY - 2, 3, 1, '#2a2a2a'); R(c, 2 + sx, eyeY - 2, 3, 1, '#2a2a2a'); R(c, -3 + sx, eyeY - 1, 1, 1, '#2a2a2a'); R(c, 2 + sx, eyeY - 1, 1, 1, '#2a2a2a');
      const s = (t * 3) % 2; R(c, 6, hy - 3 + s, 1, 2, '#6fc3ff'); }
    if (L.brows && ex !== 'frustrated') { R(c, -5 + sx, eyeY - 2, 3, 1, '#2a2a2a'); R(c, 2 + sx, eyeY - 2, 3, 1, '#2a2a2a'); }
    if (ex === 'attentive') { R(c, -4 + sx, eyeY - 3, 2, 1, shade(L.hair, 0.1)); R(c, 2 + sx, eyeY - 3, 2, 1, shade(L.hair, 0.1)); }
    const open = a === 'talk' && Math.sin(t * 14) > 0;
    if (open) R(c, -1 + sx, my, 2, 2, '#7a2a2a');
    else if (ex === 'happy') { R(c, -2 + sx, my, 4, 1, '#7a2a2a'); R(c, -2 + sx, my - 1, 1, 1, '#7a2a2a'); R(c, 1 + sx, my - 1, 1, 1, '#7a2a2a'); }
    else if (ex === 'tired') { const y2 = Math.sin(t * 0.8) > 0.6; R(c, -1 + sx, my, 2, y2 ? 3 : 1, '#7a2a2a'); }
    else if (ex === 'frustrated') { R(c, -2 + sx, my + 1, 4, 1, '#7a2a2a'); R(c, -2 + sx, my, 1, 1, '#7a2a2a'); R(c, 1 + sx, my, 1, 1, '#7a2a2a'); }
    else if (ex === 'attentive') R(c, -1 + sx, my, 2, 1, '#7a2a2a');
    else R(c, -1 + sx, my, 2, 1, '#8a3a3a');
    if (L.acc === 'beard') { E(c, 0 + sx, hy + 4, 5, 2.5, L.hair); R(c, -1 + sx, my - 1, 2, 1, '#8a3a3a'); }
    if (L.acc === 'glasses') { c.fillStyle = '#25252d'; for (const gx of [-5 + sx, 1 + sx]) { c.fillRect(gx, eyeY - 1, 4, 1); c.fillRect(gx, eyeY + 2, 4, 1); c.fillRect(gx, eyeY - 1, 1, 4); c.fillRect(gx + 3, eyeY - 1, 1, 4); } c.fillRect(-1 + sx, eyeY, 2, 1); }
  }
  // cabelo da frente
  if (face !== 'n') {
    const f = (fn) => fn();
    switch (L.style) {
      case 'short': f(() => { E(c, 0, hy - 4, 6.8, 3.4, L.hair); R(c, -7, hy - 3, 2, 4, L.hair); R(c, 5, hy - 3, 2, 4, L.hair); }); break;
      case 'messy': f(() => { E(c, 0, hy - 4, 7, 3.6, L.hair); R(c, -7, hy - 3, 2, 3, L.hair); R(c, 5, hy - 3, 2, 3, L.hair); R(c, -3, hy - 8, 2, 2, L.hair); R(c, 2, hy - 8, 3, 2, L.hair); }); break;
      case 'curly': f(() => { for (const [cx, cy] of [[-5, -3], [-2, -6], [2, -6], [5, -3], [0, -4]]) E(c, cx, hy + cy, 3, 2.6, L.hair); }); break;
      case 'long': f(() => { E(c, 0, hy - 4, 7, 3.4, L.hair); R(c, -7, hy - 3, 2, 8, L.hair); R(c, 5, hy - 3, 2, 8, L.hair); }); break;
      case 'bob': f(() => { E(c, 0, hy - 4, 7, 3.6, L.hair); R(c, -7, hy - 3, 2, 6, L.hair); R(c, 5, hy - 3, 2, 6, L.hair); R(c, -5, hy - 3, 10, 1, L.hair); }); break;
      case 'bun': f(() => { E(c, 0, hy - 4, 6.8, 3.2, L.hair); E(c, 0, hy - 9, 3, 2.6, L.hair); R(c, -7, hy - 3, 2, 3, L.hair); R(c, 5, hy - 3, 2, 3, L.hair); }); break;
      case 'pony': case 'pigtails': f(() => { E(c, 0, hy - 4, 6.8, 3.4, L.hair); R(c, -7, hy - 3, 2, 4, L.hair); R(c, 5, hy - 3, 2, 4, L.hair); }); break;
    }
    if (L.acc === 'clip') R(c, 3, hy - 4, 2, 2, L.c1);
    if (L.acc === 'headphones') { R(c, -7, hy - 7, 14, 1, L.c1); R(c, -8, hy - 2, 2, 5, '#ff4fa3'); R(c, 6, hy - 2, 2, 5, '#ff4fa3'); }
  } else if (L.acc === 'headphones') { R(c, -8, hy - 2, 2, 5, '#ff4fa3'); R(c, 6, hy - 2, 2, 5, '#ff4fa3'); }
  if (a === 'sleep') { c.fillStyle = '#fff'; c.font = '6px monospace'; c.fillText('z', 6, hy - 8 - ((t * 4) % 4)); }
  c.restore();
}

// Versão suavizada: desenha o boneco em 1x num canvas pequeno, dobra com EPX e aplica no mundo
const hiBuf = document.createElement('canvas'); hiBuf.width = 48; hiBuf.height = 60; const hiCtx = hiBuf.getContext('2d', { willReadFrequently: true });
const hiCache = new Map();
export function drawCharHi(c, x, y, L, p) {
  const key = [L.hair, L.outfit, L.skin, L.style, L.acc, L.pants, p.anim, p.sit, p.face, p.expr, Math.floor((p.t || 0) * 10)].join('|');
  let big = hiCache.get(key);
  if (!big) { if (hiCache.size > 800) hiCache.clear(); hiCtx.clearRect(0, 0, 48, 60); drawChar(hiCtx, 24, 50, L, { ...p, t: Math.floor((p.t || 0) * 10) / 10, alpha: undefined }); big = epx(hiBuf, 1); hiCache.set(key, big); }
  if (p.alpha !== undefined && p.alpha !== 1) c.globalAlpha = p.alpha;
  c.drawImage(big, Math.round(x) - 24, Math.round(y) - 50, 48, 60); c.globalAlpha = 1;
}
