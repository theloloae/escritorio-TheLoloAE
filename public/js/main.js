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
// Mensagens de funcionários só aparecem quando eles chegam à sua mesa
const pend = {};
sim.onArrive = (id) => {
  const n = pend[id]; if (!n) return; delete pend[id];
  S.unread[id] = (S.unread[id] || 0) + n; sEmit('unread'); sEmit('chime');
  const who = sim.emps.find((e) => e.id === id)?.name || 'Funcionário';
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') { try { new Notification('Mulareks', { body: who + ' chegou à sua mesa com uma mensagem' }); } catch {} }
};
let W = 0, H = 0, dpr = 1, scene = { items: [], wall: [], hits: [] }, list = [], proposals = new Set(), hover = null;
let wallMode = ['raised', 'cut', 'down'].includes(q.get('walls')) ? q.get('walls') : 'cut', follow = q.get('follow') === '1';
const minZ = () => Math.min(W / WORLD.w, H / WORLD.h);
const cam = { x: 500, y: 330, z: 1, tz: 1, tx: 500, ty: 330 };
const lights = {};
sim.ceoOnline = true;

let lite = q.has('lite'), ema = 0.016, nf = 0;
function resize() { dpr = Math.min(lite ? 1 : 2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; for (const c of [cv, ov]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } if (!resize.done) { cam.z = cam.tz = clamp(Math.min(W / 1010, H / 640), Math.min(W / WORLD.w, H / WORLD.h), 3); cam.x = 500; cam.y = 300; if (q.get('zoom')) cam.z = cam.tz = +q.get('zoom'); resize.done = 1; } }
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
  onMessage(m) { if (m.sender === 'ceo') return sim.phone(m.thread); pend[m.thread] = (pend[m.thread] || 0) + 1; sim.summon(m.thread); },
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
  const rows = Object.values(S.quota || {}), total = rows.reduce((a, r) => a + r.allocated + r.extra_grant, 0), used = rows.reduce((a, r) => a + r.used, 0), tk = S.taskCounts || {}, qa = S.qa || { ok: 0, bad: 0 }, day = new Date().toDateString(), wa = S.settings?.whatsapp, crm = S.crm || {};
  const cnt = (k) => (S.log || []).filter((l) => l.kind === k && new Date(l.created_at).toDateString() === day).length;
  const w = d.spr.cv.width, h = d.spr.cv.height, x0 = d.x - w / 2 + 2, y0 = d.y - 3 - h + 2, iw = w - 4, ih = h - 4, F = 'system-ui,Segoe UI,Arial,sans-serif';
  c.save(); c.beginPath(); c.roundRect(x0, y0, iw, ih, 3); c.clip();
  const g = c.createLinearGradient(0, y0, 0, y0 + ih); g.addColorStop(0, '#1a2f57'); g.addColorStop(1, '#0a1226'); c.fillStyle = g; c.fillRect(x0, y0, iw, ih);
  const txt = (s2, x, y, col, size, wt = 800, al = 'left') => { c.font = `${wt} ${size}px ${F}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillText(s2, x, y); };
  const dot = 0.5 + 0.5 * Math.sin(t * 3); c.fillStyle = `rgba(95,214,138,${0.35 + 0.65 * dot})`; c.beginPath(); c.arc(x0 + iw - 5, y0 + 5, 1.8, 0, 7); c.fill();
  const cols = (items, top) => { const cw = iw / items.length; items.forEach(([lab, val, col], i) => { const cx = x0 + cw * i + cw / 2; txt(String(val), cx, top + 14, col, 12.5, 800, 'center'); txt(lab, cx, top + 21, '#a9bde0', 4.4, 700, 'center'); }); };
  const title = (s2, col) => txt(s2, x0 + 4, y0 + 8, col, 6.4, 800);
  if (d.tv === 'sites') { title('SITES · MULAREKS', '#35e0ff'); cols([['ENTREGUES', tk.done ?? 0, '#8fe3a0'], ['EM CRIAÇÃO', (tk.doing ?? 0) + (tk.in_review ?? 0), '#ffe14a'], ['NA FILA', tk.todo ?? 0, '#ff9fb1']], y0 + 9); }
  else if (d.tv === 'wa') { title('CLIENTES', '#7dffa8'); txt(wa?.configured ? '● WHATSAPP ON' : '○ WHATSAPP OFF', x0 + iw - 5, y0 + 8, wa?.configured ? '#5fd68a' : '#ffb35a', 5.2, 800, 'right'); cols([['LEADS NOVOS', crm.leads ?? 0, '#7dffa8'], ['ORÇAMENTOS', crm.quotes ?? 0, '#ffe14a'], ['APROVADOS', crm.won ?? 0, '#d9a6ff']], y0 + 9); }
  else { const p = total ? used / total : 0, col = p > 0.85 ? '#ff6b7d' : p > 0.6 ? '#ffe14a' : '#5fd68a', qp = qa.ok + qa.bad ? Math.round((100 * qa.ok) / (qa.ok + qa.bad)) + '%' : '—'; title('EQUIPE · HOJE', '#d9a6ff'); cols([['TOKENS', Math.round(p * 100) + '%', col], ['COMMITS', cnt('commit'), '#35e0ff'], ['QA OK', qp, '#ff9fd8']], y0 + 9); c.fillStyle = '#233a5c'; c.fillRect(x0 + 5, y0 + ih - 4, iw - 10, 2); c.fillStyle = col; c.fillRect(x0 + 5, y0 + ih - 4, (iw - 10) * Math.min(1, p), 2); }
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
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs; ema = ema * 0.95 + dt * 0.05; if (!lite && ++nf > 90 && ema > 0.042) { lite = true; resize(); } const t = nowMs / 1000;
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
  if (!lite) { // efeitos visuais leves: reflexo da água na piscina + brilho pulsante no fliperama
    ctx.save(); ctx.beginPath(); ctx.rect(684, 816, 220, 64); ctx.clip();
    for (let i = 0; i < 5; i++) { const ph = (t * 14 + i * 46) % 260 - 20; ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(684 + ph, 820 + i * 11, 34, 2); }
    ctx.restore();
    const g = 0.55 + Math.sin(t * 3) * 0.25; ctx.save(); ctx.globalAlpha = g; ctx.fillStyle = '#35e0ff'; ctx.beginPath(); ctx.arc(945, 364, 9, 0, 7); ctx.fill(); ctx.restore();
  }
  sunRays(ctx, t); if (wallMode !== 'down') windowRain(ctx, t, wallH({ k: 'window', back: true }, wallMode));
  ctx.restore();
  lighting(ctx, ov, { zoom: cam.z * 1, cx: cam.x, cy: cam.y, W, H, dpr }, lights, spots, sim, t);
  // 2ª passagem em coordenadas do mundo: balões, nomes, hover (sem escurecer)
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
  for (const a of sim.actors.values()) {
    if (!a.present) continue; const top = a.y - (a.sit ? 24 : 26);
    if (cam.z > 0.8) { const fs = Math.max(4.5, 11.5 / cam.z), nm = a.id === 'eloa' ? 'Eloá · CEO' : a.emp.name.split(' ')[0]; ctx.font = `700 ${fs}px system-ui,Segoe UI,sans-serif`; const w = ctx.measureText(nm).width + fs * 1.1, hh = fs * 1.5; ctx.fillStyle = 'rgba(28,16,50,.86)'; ctx.beginPath(); ctx.roundRect(a.x - w / 2, a.y + 3, w, hh, hh / 2); ctx.fill(); ctx.fillStyle = a.id === 'eloa' ? '#ffd86b' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(nm, a.x, a.y + 3 + hh / 2 + fs * 0.05); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; }
    if (proposals.has(a.id)) { ctx.font = '10px serif'; ctx.fillText('💡', a.x + 5, top - 4 + Math.sin(t * 3) * 1.5); }
    if (a.bubble) { const kk = clamp(11 / (6 * cam.z), 1, 2.4); ctx.save(); ctx.translate(a.x, top); ctx.scale(kk, kk); ctx.font = 'bold 6px system-ui,sans-serif'; const tx = a.bubble.text, w = ctx.measureText(tx).width + 8, bx = -w / 2, by = -12; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(bx, by, w, 11, 5); ctx.fill(); ctx.beginPath(); ctx.moveTo(-2, by + 11); ctx.lineTo(2, by + 11); ctx.lineTo(0, by + 14); ctx.fill(); ctx.fillStyle = '#22162f'; ctx.fillText(tx, bx + 4, by + 8); ctx.restore(); }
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
  const sp = window.Office?.sim?.pet; if (sp && Math.hypot(p.x - sp.x, p.y - sp.y + 4) < 14) return { kind: 'pet' };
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
    tip.innerHTML = a ? `<b>${a.emp.name}</b>${a.emp.role}<br><i>${a.emp.status} · ${a.emp.mood}</i><br>${a.emp.mood_reason || ''}` : ({
      notebook: '<b>📓 Caderneta de tarefas</b>clique para abrir', mural: '<b>📌 Mural de Conquistas & Bugs</b>clique para abrir',
      pool: '<b>🏊 Área da piscina</b>clique para relaxar', arcade: '<b>🕹️ Fliperama</b>clique para jogar',
      pet: '<b>🐶 ' + (localStorage.getItem('dog.name') || 'Cachorro do escritório') + '</b>clique para interagir',
      'ceo-desk': '<b>💻 Computador da Diretoria</b>clique para abrir',
    })[hover.kind] || '<b>🏢 Objeto do escritório</b>'; } else tip.style.display = 'none';
});
const up = (e) => { const was = ptrs.size; ptrs.delete(e.pointerId); pinch = 0; cv.classList.remove('drag');
  if (was === 1 && moved < 6) { const h = pick(e.clientX, e.clientY); if (h) emit(h.kind === 'actor' ? 'office:employee' : h.kind === 'notebook' ? 'office:notebook' : h.kind === 'mural' ? 'office:mural' : h.kind === 'pet' ? 'office:pet' : h.kind === 'arcade' ? 'office:arcade' : h.kind === 'pool' ? 'office:pool' : 'office:ceo-desk', { id: h.a?.id || h.id }); } };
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
