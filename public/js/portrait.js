import { drawChar, lookFor } from './chars.js';
import { epx } from './smooth.js';
// Retrato "chubby" (busto) de um funcionário em um <canvas> pixelado
export function portrait(e, px = 56, expr) {
  const c = document.createElement('canvas'); c.width = c.height = 96; c.className = 'pt'; c.style.width = c.style.height = px + 'px';
  const b = document.createElement('canvas'); b.width = b.height = 24; const x = b.getContext('2d', { willReadFrequently: true });
  try { drawChar(x, 12, 33, lookFor(e), { t: 0, anim: 'idle', expr: expr || e.mood || 'focused' }); } catch { /* sprite indisponível */ }
  const c2 = c.getContext('2d'); c2.imageSmoothingEnabled = true; c2.drawImage(epx(b, 2), 0, 0, 96, 96);
  return c;
}
