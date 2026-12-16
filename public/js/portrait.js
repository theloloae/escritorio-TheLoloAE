import { drawChar, lookFor } from './chars.js';
// Retrato "chubby" (busto) de um funcionário em um <canvas> pixelado
export function portrait(e, px = 56, expr) {
  const c = document.createElement('canvas'); c.width = c.height = 48; c.className = 'pt'; c.style.width = c.style.height = px + 'px';
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.scale(2, 2);
  try { drawChar(x, 12, 33, lookFor(e), { t: 0, anim: 'idle', expr: expr || e.mood || 'focused' }); } catch { /* sprite indisponível */ }
  return c;
}
