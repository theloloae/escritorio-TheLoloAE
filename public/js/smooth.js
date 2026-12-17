// Suavização EPX/Scale2x: dobra a resolução arredondando cantos e diagonais do pixel art (sem borrar)
export function epx(src, passes = 1) {
  let cv = src;
  for (let n = 0; n < passes; n++) {
    const w = cv.width, h = cv.height, ctx = cv.getContext('2d'), id = ctx.getImageData(0, 0, w, h), s = new Uint32Array(id.data.buffer);
    const out = document.createElement('canvas'); out.width = w * 2; out.height = h * 2; const oc = out.getContext('2d'), od = oc.createImageData(w * 2, h * 2), d = new Uint32Array(od.data.buffer), W2 = w * 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const P = s[y * w + x], A = y > 0 ? s[(y - 1) * w + x] : P, D = y < h - 1 ? s[(y + 1) * w + x] : P, C = x > 0 ? s[y * w + x - 1] : P, B = x < w - 1 ? s[y * w + x + 1] : P;
      let p1 = P, p2 = P, p3 = P, p4 = P;
      if (C === A && C !== D && A !== B) p1 = A; if (A === B && A !== C && B !== D) p2 = B; if (D === C && D !== B && C !== A) p3 = C; if (B === D && B !== A && D !== C) p4 = D;
      const o = y * 2 * W2 + x * 2; d[o] = p1; d[o + 1] = p2; d[o + W2] = p3; d[o + W2 + 1] = p4;
    }
    oc.putImageData(od, 0, 0); cv = out;
  }
  return cv;
}
