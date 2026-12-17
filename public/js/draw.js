// Helpers de pixel art (1 unidade = 1 "pixel de arte"; a câmera amplia)
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const hx = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const mixc = (h1, h2, t) => { const a = hx(h1), b = hx(h2); return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(',')})`; };
export const shade = (h, t) => (t >= 0 ? mixc(h, '#ffffff', t) : mixc(h, '#000000', -t));
export const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rng = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
export function R(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
export function E(c, cx, cy, rx, ry, col) {   // elipse "pixelada" por linhas
  c.fillStyle = col; cx = Math.round(cx); cy = Math.round(cy);
  for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) { const k = 1 - (y * y) / (ry * ry + 0.25); if (k < 0) continue; const w = Math.round(rx * Math.sqrt(k)); if (w > 0) c.fillRect(cx - w, cy + y, w * 2, 1); }
}
export function mk(w, h, fn) { const cv = document.createElement('canvas'); cv.width = Math.ceil(w); cv.height = Math.ceil(h); const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; fn(c, cv.width, cv.height); return cv; }
// sprite com âncora na base-centro
export const S = (w, h, fn, ax = w / 2) => ({ cv: mk(w, h, fn), ax, ay: h });
import { epx } from './smooth.js';
export const blit = (c, s, x, y, a = 1) => { if (a !== 1) c.globalAlpha = a; c.drawImage(s.hi || (s.hi = epx(s.cv, 2)), Math.round(x - s.ax), Math.round(y - s.ay), s.cv.width, s.cv.height); if (a !== 1) c.globalAlpha = 1; };
