import { mix, clamp } from './draw.js';
import { ROOMS, BLD, WORLD } from './world.js';
const q = new URLSearchParams(location.search);
export const env = { weather: 'clear', sunrise: 375, sunset: 1105, offsetMin: -180, flash: 0, hour: q.has('hour') ? +q.get('hour') : null, wOverride: q.get('weather') };
export const wx = () => env.wOverride || env.weather;
const CL = { clear: 0, cloud: 0.6, rain: 0.8, storm: 0.92 };
export const locMin = () => (env.hour != null ? env.hour * 60 : (((Date.now() / 60000 + env.offsetMin) % 1440) + 1440) % 1440);
export function spMin() {
  if (env.hour != null) return env.hour * 60;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return +p.hour * 60 + +p.minute;
}
export function skyF() {
  const m = locMin(), { sunrise: sr, sunset: ss } = env;
  const d = clamp((m - (sr - 30)) / 60) * clamp((ss + 30 - m) / 60);
  return { d, n: 1 - d, u: Math.max(0, 1 - Math.abs(m - ss) / 55), a: Math.max(0, 1 - Math.abs(m - sr) / 50), cl: CL[wx()] ?? 0 };
}
const wmo = (c) => (c >= 95 ? 'storm' : (c >= 51 && c <= 67) || (c >= 80 && c <= 82) ? 'rain' : c >= 2 ? 'cloud' : 'clear');
export async function initWeather() {
  if (env.hour != null && env.wOverride) return;
  let lat = -23.55, lon = -46.63;
  try { const p = await new Promise((res, rej) => (navigator.geolocation ? navigator.geolocation.getCurrentPosition(res, rej, { timeout: 4000 }) : rej())); lat = p.coords.latitude; lon = p.coords.longitude; } catch { /* fallback São Paulo */ }
  const load = async () => { try {
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code&daily=sunrise,sunset&timezone=auto&forecast_days=1`)).json();
    env.offsetMin = j.utc_offset_seconds / 60; env.weather = wmo(j.current.weather_code);
    const hm = (s) => { const [h, m] = s.slice(11, 16).split(':'); return +h * 60 + +m; }; env.sunrise = hm(j.daily.sunrise[0]); env.sunset = hm(j.daily.sunset[0]);
  } catch { /* mantém o último */ } };
  await load(); setInterval(load, 20 * 60000);
}
const M3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), css = (a, al = 1) => `rgba(${a.map(Math.round).join(',')},${al})`;
export function drawSky(c, W, H) {
  const f = skyF(), g = c.createLinearGradient(0, 0, 0, H);
  let top = M3([7, 11, 36], [104, 180, 236], f.d), bot = M3([34, 28, 78], [196, 228, 246], f.d);
  top = M3(top, [90, 70, 140], f.u * 0.8); bot = M3(bot, [255, 150, 90], f.u * 0.9); top = M3(top, [120, 110, 170], f.a * 0.6); bot = M3(bot, [255, 190, 160], f.a * 0.8);
  const gray = f.d > 0.3 ? [140, 150, 162] : [22, 26, 40]; top = M3(top, gray, f.cl); bot = M3(bot, gray, f.cl);
  g.addColorStop(0, css(top)); g.addColorStop(1, css(bot)); c.fillStyle = g; c.fillRect(0, 0, W, H);
}
let drops = null;
export function drawRain(c, W, H, dt) {
  const w = wx(); if (w !== 'rain' && w !== 'storm') return;
  const n = w === 'storm' ? 320 : 190; if (!drops || drops.length !== n) drops = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 700 + Math.random() * 400 }));
  c.strokeStyle = 'rgba(200,222,245,.55)'; c.lineWidth = 1; c.beginPath();
  for (const d of drops) { d.y += d.v * dt; d.x -= d.v * 0.18 * dt; if (d.y > H) { d.y = -12; d.x = Math.random() * W * 1.2; } c.moveTo(d.x, d.y); c.lineTo(d.x - 3, d.y + 12); }
  c.stroke();
  if (w === 'storm') { if (Math.random() < 0.003) env.flash = 1; if (env.flash > 0) { c.fillStyle = `rgba(235,240,255,${env.flash * 0.55})`; c.fillRect(0, 0, W, H); env.flash -= dt * 3.2; } }
}
export function sunRays(c, t) {
  const f = skyF(); if (wx() !== 'clear' || f.d < 0.25) return; const a = 0.11 * f.d * (1 - f.u * 0.3);
  c.save(); c.fillStyle = `rgba(255,${f.u > 0.2 ? 214 : 244},${f.u > 0.2 ? 150 : 200},${a})`;
  for (const id of ['ger', 'qa', 'rh', 'ux', 'be', 'dir']) { const r = ROOMS[id]; c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
    for (let k = 0; k < 2; k++) { const x = r.x + 22 + k * 62 + Math.sin(t * 0.2 + k) * 2; c.beginPath(); c.moveTo(x, r.y); c.lineTo(x + 34, r.y); c.lineTo(x + 78, r.y + r.h); c.lineTo(x + 36, r.y + r.h); c.fill(); } c.restore(); }
  for (const id of ['copa', 'lounge']) { const r = ROOMS[id]; c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
    for (let k = 0; k < 2; k++) { const y = r.y + 10 + k * 46; c.beginPath(); c.moveTo(r.x + r.w, y); c.lineTo(r.x + r.w, y + 26); c.lineTo(r.x + r.w - 110, y + 60); c.lineTo(r.x + r.w - 110, y + 34); c.fill(); } c.restore(); }
  c.restore();
}
export function windowRain(c, t, H) {
  const w = wx(); if (w !== 'rain' && w !== 'storm') return;
  c.strokeStyle = 'rgba(210,235,255,.7)'; c.lineWidth = 1; c.beginPath();
  for (let i = 0; i < 110; i++) { const x = 42 + ((i * 97) % 916), y = 60 - H + (((t * (10 + (i % 7) * 3)) + i * 31) % H); c.moveTo(x, y); c.lineTo(x + 0.4, y + 4 + (i % 4)); }
  for (let i = 0; i < 170; i++) { const x = 20 + ((i * 59) % 960), band = i % 4, y = 576 + band * 31 + ((t * (14 + (i % 5) * 3) + i * 17) % 22); c.moveTo(x, y); c.lineTo(x + 0.4, y + 5); }
  c.stroke();
}
// ---- Iluminação por cômodo (sensor de presença) ----
export function lighting(ctx, ov, tf, lights, spots, sim, t) {
  const { zoom, cx, cy, W, H, dpr } = tf, f = skyF(), n = f.n, cl = f.cl, oc = ov.getContext('2d');
  oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, ov.width, ov.height);
  oc.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (W / 2 - cx * zoom), dpr * (H / 2 - cy * zoom));
  const tw = Math.max(f.u, f.a * 0.6) * (1 - 0.5 * cl) * (1 - n * 0.6);
  const extA = Math.max(0.62 * n, 0.26 * tw) + 0.22 * cl * (1 - n) + (wx() === 'storm' ? 0.1 : 0);
  oc.fillStyle = css(M3([8, 12, 40], [255, 125, 60], tw), clamp(extA, 0, 0.8)); oc.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  const unlit = 0.1 + 0.45 * n + 0.06 * cl, lit = 0.02 + 0.05 * n, ic = css([9, 12, 40], 1).replace(',1)', ',');
  const room = (r, l) => { oc.clearRect(r.x, r.y, r.w, r.h); oc.fillStyle = ic + mix(lit, unlit, 1 - l) + ')'; oc.fillRect(r.x, r.y, r.w, r.h); };
  room(BLD, lights.corr ?? 0.5); for (const [id, r] of Object.entries(ROOMS)) room(r, lights[id] ?? 0);
  oc.globalCompositeOperation = 'destination-out';
  for (const s of spots) { const g = oc.createRadialGradient(s.x, s.y, 4, s.x, s.y, s.r); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)'); oc.fillStyle = g; oc.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2); }
  oc.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(ov, 0, 0); ctx.restore();
  const WT = [dpr * zoom, 0, 0, dpr * zoom, dpr * (W / 2 - cx * zoom), dpr * (H / 2 - cy * zoom)];
  // brilhos aditivos (noite/entardecer)
  const glowK = Math.max(n, tw * 0.6); if (glowK < 0.05) return;
  ctx.save(); ctx.setTransform(...WT); ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, col, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col.replace('A', a * glowK)); g.addColorStop(1, col.replace('A', 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  for (const [id, r] of Object.entries(ROOMS)) { const l = lights[id] ?? 0; if (l > 0.05) glow(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 0.55, 'rgba(255,196,120,A)', 0.2 * l); }
  for (const a of sim.actors.values()) if (a.present && a.sit && a.anim === 'type') glow(a.x, a.y - 2, 24, 'rgba(90,200,255,A)', 0.35);
  glow(560, 504, 70, 'rgba(190,90,255,A)', 0.5); if ((lights.dir ?? 0) > 0.3) { glow(125, 70, 60, 'rgba(120,80,255,A)', 0.4); glow(140, 70, 40, 'rgba(60,220,255,A)', 0.35); }
  if ((lights.lounge ?? 0) > 0.2) glow(942, 346, 30, 'rgba(60,220,255,A)', 0.4);
  for (const [x, y] of [[200, 748], [420, 748], [590, 748], [230, 874], [420, 874], [590, 874]]) glow(x, y, 55, 'rgba(255,225,150,A)', 0.55);
  for (let row = 0; row < 4; row++) for (let x = 28; x < 970; x += 34) if (((x * 7 + row * 13) % 5) < 2) { ctx.fillStyle = `rgba(255,214,120,${0.5 * glowK})`; ctx.fillRect(x + 2, 576 + row * 31, 24, 18); }
  ctx.restore();
}
