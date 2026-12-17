import { blit, clamp } from './draw.js';
import { epx } from './smooth.js';
import { WORLD, ROOMS, WALLS, wallH, drawWall, renderStatic, buildItems, drawElev } from './world.js';
import { Sim } from './sim.js';
import { env, initWeather, drawSky, drawRain, sunRays, windowRain, lighting, spMin, wx } from './env.js';
import { startDemo, startLive } from './data.js';
import { S, emit as sEmit } from './store.js';
import { initUI } from './ui.js';
import { openFP } from './fp.js';
import { initPWA } from './pwa.js';

const $ = (s) => document.querySelector(s), cv = $('#cv'), ctx = cv.getContext('2d'), tip = $('#tip'), q = new URLSearchParams(location.search);
const ov = document.createElement('canvas'), sim = new Sim(), staticCv = renderStatic(), staticHi = epx(staticCv, 1);
let W = 0, H = 0, dpr = 1, scene = { items: [], wall: [], hits: [] }, list = [], proposals = new Set(), hover = null;
let wallMode = ['raised', 'cut', 'down'].includes(q.get('walls')) ? q.get('walls') : 'cut', follow = q.get('follow') === '1';
const minZ = () => Math.min(W / WORLD.w, H / WORLD.h);
const cam = { x: 500, y: 330, z: 1, tz: 1, tx: 500, ty: 330 };
const lights = {};
sim.ceoOnline = true;

let lite = q.has('lite'), ema = 0.016, nf = 0;
function resize() { dpr = Math.min(lite ? 0.75 : 2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; for (const c of [cv, ov]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } if (!resize.done) { cam.z = cam.tz = clamp(Math.min(W / 1010, H / 640), Math.min(W / WORLD.w, H / WORLD.h), 3); cam.x = 500; cam.y = 300; if (q.get('zoom')) cam.z = cam.tz = +q.get('zoom'); resize.done = 1; } }
addEventListener('resize', resize); resize();
const clampCam = () => { const hw = W / 2 / cam.z, hh = H / 2 / cam.z; cam.x = hw * 2 >= WORLD.w ? WORLD.x + WORLD.w / 2 : clamp(cam.x, WORLD.x + hw, WORLD.x + WORLD.w - hw); cam.y = hh * 2 >= WORLD.h ? WORLD.y + WORLD.h / 2 : clamp(cam.y, WORLD.y + hh, WORLD.y + WORLD.h - hh); };
const toWorld = (sx, sy) => ({ x: (sx - W / 2) / cam.z + cam.x, y: (sy - H / 2) / cam.z + cam.y });

// ---------- dados ----------
const state = { emps: [] };
function rebuild() { const L = sim.setEmployees(state.emps); scene = buildItems(sim.emps.filter((e) => e.id !== 'eloa'), L); }
const BAL = { qa_approve: ['✅ Aprovado!', 'viktor'], qa_reject: ['❌ Reprovado!', 'viktor'], block: ['🛡️ PR bloqueado!', 'viktor'] };
const cb = {
  onEmployees(list, snap) { state.emps = list; S.emps = list; rebuild(); for (const e of sim.emps) sim.applyEmployee(e, undefined, snap); },
  onEmployee(e, prev) { const i = state.emps.findIndex((x) => x.id === e.id); if (i < 0) { state.emps.push(e); rebuild(); S.emps = state.emps; } else state.emps[i] = { ...state.emps[i], ...e }; const cur = sim.emps.find((x) => x.id === e.id); if (cur) Object.assign(cur, e); sim.applyEmployee(cur || e, prev, false); },
  onCeo(on) { sim.ceoOnline = on; const e = sim.emps.find((x) => x.id === 'eloa'); if (!e) return; const prev = e.status; e.status = on ? 'working' : 'left'; sim.applyEmployee(e, prev, !sim.actors.get('eloa')?.present && prev === undefined); },
  onBoard(ev) {
    const b = BAL[ev.kind]; if (b) return sim.say(b[1], b[0]);
    const m = /Brainstorm (\w+)\+(\w+)/.exec(ev.text || ''); if (m) { const ids = sim.emps.filter((e) => [m[1], m[2]].includes(e.name.split(' ')[0])).map((e) => e.id); sim.talkTogether(ids); return; }
    if (ev.kind === 'directive' && ev.employee_id) sim.say(ev.employee_id, '📥 Nova ordem!'); else if (ev.employee_id) sim.say(ev.employee_id, '💬 ' + (ev.text || '').slice(0, 26));
  },
  onMessage(m) { if (m.sender === 'ceo') sim.phone(m.thread); else { S.unread[m.thread] = (S.unread[m.thread] || 0) + 1; sEmit('unread'); sEmit('chime'); } },
  onLog(l) { if (l.kind === 'security' && l.employee_id) sim.say(l.employee_id, '🛡️ Auditoria de segurança'); },
  onProposal(rows) { proposals = new Set(rows.filter((r) => r.status === 'pending').map((r) => r.employee_id)); sim.ideas = proposals; },
};
(async () => {
  const gate = $('#gate'), msg = $('#gmsg'), em = $('#em'), pw = $('#pw'), go = $('#go'), form = $('#loginForm');
  const finish = () => { gate.style.display = 'none'; S.sync?.(); };
  initWeather();
  if (q.has('demo')) { startDemo(cb); return finish(); }
  let cfg = null; try { cfg = await (await fetch('/api/health?config=1')).json(); } catch { /* sem backend */ }
  if (!cfg?.supabaseUrl || !cfg?.anonKey) { msg.textContent = 'Sem Supabase configurado — modo demonstração.'; startDemo(cb); setTimeout(finish, 900); return; }
  const ui = {
    login: () => new Promise((res) => { msg.textContent = 'Entre com a conta da Eloá'; for (const x of [em, pw, go]) x.hidden = false; form.onsubmit = (e) => { e.preventDefault(); res({ email: em.value, password: pw.value }); }; }),
    loginError: (t) => { msg.textContent = t; msg.className = 'err'; }, loginDone: () => finish(),
  };
  try { await startLive(cfg, cb, ui); initPWA(cfg.vapidPublicKey); } catch (e) { console.error(e); msg.textContent = 'Falha ao conectar: ' + e.message; msg.className = 'err'; startDemo(cb); setTimeout(finish, 2500); }
})();

// ---------- telões com métricas reais da Mulareks ----------
const kfmt = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(Math.round(n)));
function tvText(c, d, t) {
  const rows = Object.values(S.quota || {}), total = rows.reduce((a, r) => a + r.allocated + r.extra_grant, 0), used = rows.reduce((a, r) => a + r.used, 0), tk = S.taskCounts || {}, qa = S.qa || { ok: 0, bad: 0 }, day = new Date().toDateString();
  const cnt = (k) => (S.log || []).filter((l) => l.kind === k && new Date(l.created_at).toDateString() === day).length;
  const w = d.spr.cv.width, h = d.spr.cv.height, x0 = d.x - w / 2 + 2, y0 = d.y - 3 - h + 2, iw = w - 4, ih = h - 4, F = 'system-ui,Segoe UI,Arial,sans-serif';
  c.save(); c.beginPath(); c.roundRect(x0, y0, iw, ih, 2.5); c.clip();
  const g = c.createLinearGradient(0, y0, 0, y0 + ih); g.addColorStop(0, '#16284a'); g.addColorStop(1, '#0b1428'); c.fillStyle = g; c.fillRect(x0, y0, iw, ih);
  const txt = (s2, x, y, col, size, wt = 700, al = 'left') => { c.font = `${wt} ${size}px ${F}`; c.fillStyle = col; c.textAlign = al; c.fillText(s2, x, y); };
  const dot = 0.5 + 0.5 * Math.sin(t * 3); c.fillStyle = `rgba(95,214,138,${0.4 + 0.6 * dot})`; c.beginPath(); c.arc(x0 + iw - 4, y0 + 4, 1.3, 0, 7); c.fill();
  const cell = (label, val, col, cx2, cy2, cw) => { txt(label, cx2 + cw / 2, cy2 + 4, '#9db4d8', 3.4, 600, 'center'); txt(String(val), cx2 + cw / 2, cy2 + 13.5, col, 10.5, 800, 'center'); };
  if (d.tv === 'tasks') { txt('TAREFAS', x0 + 3, y0 + 6.5, '#35e0ff', 4.6, 800); const cw = iw / 3; cell('FILA', tk.todo ?? 0, '#ff9fb1', x0, y0 + 9, cw); cell('FAZENDO', (tk.doing ?? 0) + (tk.in_review ?? 0), '#ffe14a', x0 + cw, y0 + 9, cw); cell('FEITAS', tk.done ?? 0, '#8fe3a0', x0 + 2 * cw, y0 + 9, cw); }
  else if (d.tv === 'tok') { const p = total ? used / total : 0, col = p > 0.85 ? '#ff6b7d' : p > 0.6 ? '#ffe14a' : '#5fd68a'; txt('TOKENS HOJE', x0 + 3, y0 + 6.5, '#35e0ff', 4.6, 800); txt(Math.round(p * 100) + '%', x0 + iw / 2, y0 + 22, col, 15, 800, 'center'); c.fillStyle = '#233a5c'; c.fillRect(x0 + 4, y0 + ih - 7, iw - 8, 3); c.fillStyle = col; c.fillRect(x0 + 4, y0 + ih - 7, (iw - 8) * Math.min(1, p), 3); txt(`${kfmt(used)} de ${kfmt(total)}`, x0 + iw / 2, y0 + ih - 9, '#cdd8ee', 3.6, 600, 'center'); }
  else { txt('MULAREKS · AO VIVO', x0 + 3, y0 + 6.5, '#d9a6ff', 4.6, 800); const cw = iw / 2, top = y0 + 9, rh = (ih - 10) / 2, pct = qa.ok + qa.bad ? Math.round((100 * qa.ok) / (qa.ok + qa.bad)) + '%' : '—';
    cell('ENTREGAS (merges)', cnt('merge'), '#8fe3a0', x0, top, cw); cell('COMMITS HOJE', cnt('commit'), '#35e0ff', x0 + cw, top, cw); cell('TAREFAS FEITAS', tk.done ?? 0, '#ffe14a', x0, top + rh, cw); cell('QA APROVADO', pct, '#ff9fd8', x0 + cw, top + rh, cw); }
  const gl = c.createLinearGradient(x0, y0, x0 + iw, y0 + ih); gl.addColorStop(0, 'rgba(255,255,255,.12)'); gl.addColorStop(0.35, 'rgba(255,255,255,0)'); c.fillStyle = gl; c.fillRect(x0, y0, iw, ih); c.restore();
}

// ---------- luzes ----------
function updateLights(dt) {
  const { occ, corr, any } = sim.occupancy(), after = spMin() >= 1080, k = Math.min(1, dt * 2.2), spots = [];
  const tg = { corr: after ? (corr ? 0.5 : 0) : any ? 0.85 : 0 };
  for (const id of Object.keys(ROOMS)) { let t = occ[id] ? 1 : 0; if (id === 'dir') t = sim.ceoOnline || occ.dir ? 1 : 0; if (after && ['big', 'copa', 'meet', 'store', 'wc', 'hall'].includes(id)) t = 0; if (id === 'lounge' && after) t = 0.3; tg[id] = t; }
  for (const [id, t] of Object.entries(tg)) lights[id] = (lights[id] ?? t) + (t - (lights[id] ?? t)) * k;
  if (after) for (const a of sim.actors.values()) if (a.present && a.spot && ['big', 'meet', 'copa'].some((r) => ROOMS[r] && a.x > ROOMS[r].x && a.x < ROOMS[r].x + ROOMS[r].w && a.y > ROOMS[r].y && a.y < ROOMS[r].y + ROOMS[r].h)) spots.push({ x: a.x, y: a.y - 8, r: 52 });
  return spots;
}

// ---------- desenho ----------
let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs; ema = ema * 0.95 + dt * 0.05; if (!lite && ++nf > 90 && ema > 0.03) { lite = true; resize(); } const t = nowMs / 1000;
  if (!sim.L) return requestAnimationFrame(frame);
  sim.update(dt, t, spMin() >= 1080);
  const spots = updateLights(dt);
  const ea = sim.actors.get('eloa'); if (follow && ea?.present) { cam.tx = ea.x; cam.ty = ea.y - 10; cam.x += (cam.tx - cam.x) * Math.min(1, dt * 3); cam.y += (cam.ty - cam.y) * Math.min(1, dt * 3); }
  cam.z += (cam.tz - cam.z) * Math.min(1, dt * 8); clampCam();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawSky(ctx, W, H);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "low";
  ctx.drawImage(lite ? staticCv : staticHi, WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  list.length = 0;
  for (const sg of WALLS) { const h = wallH(sg, wallMode); list.push({ y: sg.horiz ? sg.y1 : Math.max(sg.y1, sg.y2), fn: (c) => drawWall(c, sg, h) }); }
  for (const it of scene.items) list.push({ y: it.sy ?? it.y, fn: (c) => { blit(c, it.spr, it.x, it.y); if (it.elevator !== undefined) drawElev(c, it.x, it.y, sim.elev[it.elevator].open); } });
  if (wallMode !== 'down') for (const d of scene.wall) list.push({ y: d.y + 0.6, fn: (c) => { if (d.neon) { c.fillStyle = '#2a1650'; c.fillRect(d.x - 38, d.y - 20, 76, 14); c.fillStyle = '#d9a6ff'; c.font = 'bold 8px monospace'; c.textAlign = 'center'; c.fillText(d.neon, d.x, d.y - 10); c.textAlign = 'left'; c.strokeStyle = '#b45cff'; c.strokeRect(d.x - 38.5, d.y - 20.5, 77, 14); } else { blit(c, d.spr, d.x, d.y - 3); if (d.tv) tvText(c, d, t); } } });
  sim.collect(list, t); list.sort((a, b) => a.y - b.y); for (const it of list) it.fn(ctx);
  sunRays(ctx, t); if (wallMode !== 'down') windowRain(ctx, t, wallH({ k: 'window', back: true }, wallMode));
  ctx.restore();
  lighting(ctx, ov, { zoom: cam.z * 1, cx: cam.x, cy: cam.y, W, H, dpr }, lights, spots, sim, t);
  // 2ª passagem em coordenadas do mundo: balões, nomes, hover (sem escurecer)
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
  for (const a of sim.actors.values()) {
    if (!a.present) continue; const top = a.y - (a.sit ? 24 : 26);
    if (cam.z > 1.5 && a.id !== 'eloa') { ctx.font = 'bold 5px monospace'; const n = a.emp.name.split(' ')[0], w = ctx.measureText(n).width + 4; ctx.fillStyle = 'rgba(20,12,40,.7)'; ctx.fillRect(a.x - w / 2, a.y + 3, w, 7); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(n, a.x, a.y + 8.5); ctx.textAlign = 'left'; }
    if (a.id === 'eloa' && cam.z > 1.2) { ctx.font = 'bold 5px monospace'; ctx.fillStyle = '#d9a6ff'; ctx.textAlign = 'center'; ctx.fillText('CEO ELOÁ', a.x, a.y + 8.5); ctx.textAlign = 'left'; }
    if (proposals.has(a.id)) { ctx.font = '10px serif'; ctx.fillText('💡', a.x + 5, top - 4 + Math.sin(t * 3) * 1.5); }
    if (a.bubble) { ctx.font = 'bold 6px monospace'; const tx = a.bubble.text, w = ctx.measureText(tx).width + 8, bx = a.x - w / 2, by = top - 12; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(bx, by, w, 11, 3); ctx.fill(); ctx.beginPath(); ctx.moveTo(a.x - 2, by + 11); ctx.lineTo(a.x + 2, by + 11); ctx.lineTo(a.x, by + 14); ctx.fill(); ctx.fillStyle = '#22162f'; ctx.fillText(tx, bx + 4, by + 8); }
  }
  if (hover) { ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 1; ctx.beginPath(); if (hover.kind === 'actor') ctx.ellipse(hover.a.x, hover.a.y, 9, 4, 0, 0, 7); else ctx.arc(hover.x, hover.y, hover.r, 0, 7); ctx.stroke(); }
  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawRain(ctx, W, H, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- interação ----------
function pick(sx, sy) {
  const p = toWorld(sx, sy); let best = null, bd = 1e9;
  for (const a of sim.actors.values()) if (a.present) { const d = Math.hypot(p.x - a.x, p.y - (a.y - 10)); if (d < 11 && d < bd) { bd = d; best = { kind: 'actor', a }; } }
  if (best) return best;
  for (const h of scene.hits) if (Math.hypot(p.x - h.x, p.y - h.y) < h.r + 2) return h;
  const eloa = sim.L?.seats.eloa; if (eloa && Math.abs(p.x - eloa.desk.x) < 26 && Math.abs(p.y - eloa.desk.y) < 12) return { kind: 'ceo-desk', x: eloa.desk.x, y: eloa.desk.y, r: 24 };
  return null;
}
const emit = (name, detail) => dispatchEvent(new CustomEvent(name, { detail }));
let ptrs = new Map(), moved = 0, pinch = 0;
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; cv.classList.add('drag'); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
cv.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (p) { const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 1) { follow = false; syncUI(); cam.x -= dx / cam.z; cam.y -= dy / cam.z; }
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.tz = clamp(cam.tz * (d / pinch), minZ(), 5); pinch = d; } return; }
  hover = pick(e.clientX, e.clientY); cv.classList.toggle('hand', !!hover);
  if (hover) { const a = hover.a; tip.style.display = 'block'; tip.style.left = Math.min(e.clientX + 14, W - 250) + 'px'; tip.style.top = e.clientY + 14 + 'px';
    tip.innerHTML = a ? `<b>${a.emp.name}</b>${a.emp.role}<br><i>${a.emp.status} · ${a.emp.mood}</i><br>${a.emp.mood_reason || ''}` : hover.kind === 'notebook' ? '<b>📓 Caderneta de tarefas</b>clique para abrir' : hover.kind === 'mural' ? '<b>📌 Mural de Conquistas & Bugs</b>clique para abrir' : '<b>💻 Computador da Diretoria</b>clique para abrir'; } else tip.style.display = 'none';
});
const up = (e) => { const was = ptrs.size; ptrs.delete(e.pointerId); pinch = 0; cv.classList.remove('drag');
  if (was === 1 && moved < 6) { const h = pick(e.clientX, e.clientY); if (h) emit(h.kind === 'actor' ? 'office:employee' : h.kind === 'notebook' ? 'office:notebook' : h.kind === 'mural' ? 'office:mural' : 'office:ceo-desk', { id: h.a?.id || h.id }); } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', (e) => { e.preventDefault(); const before = toWorld(e.clientX, e.clientY); cam.tz = clamp(cam.tz * Math.exp(-e.deltaY * 0.0015), minZ(), 5); cam.z = cam.tz; const after = toWorld(e.clientX, e.clientY); cam.x += before.x - after.x; cam.y += before.y - after.y; }, { passive: false });
function syncUI() { $('#bFollow').classList.toggle('on', follow); $('#bFollow').textContent = follow ? '🎥 Seguindo Eloá' : '🎥 Seguir Eloá'; document.querySelectorAll('#walls button').forEach((b) => b.classList.toggle('on', b.dataset.m === wallMode)); }
$('#bFollow').onclick = () => { follow = !follow; syncUI(); };
document.querySelectorAll('#walls button').forEach((b) => (b.onclick = () => { wallMode = b.dataset.m; syncUI(); }));
$('#bIn').onclick = () => (cam.tz = clamp(cam.tz * 1.35, minZ(), 5)); $('#bOut').onclick = () => (cam.tz = clamp(cam.tz / 1.35, minZ(), 5));
$('#bExt').onclick = () => { follow = false; syncUI(); cam.tz = minZ(); cam.x = 500; cam.y = 480; };
syncUI();
const setEmp = (id, patch) => { const e = sim.emps.find((x) => x.id === id); if (!e) return; const prev = e.status; Object.assign(e, patch); const se = state.emps.find((x) => x.id === id); if (se) Object.assign(se, patch); sim.applyEmployee(e, prev, false); };
S.emps = state.emps; initUI();
window.Office = { S, openFP, cb, setEmp, sim, env, cam, setWalls: (m) => { wallMode = m; syncUI(); }, setFollow: (f) => { follow = f; syncUI(); }, state };
