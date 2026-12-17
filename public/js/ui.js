// HUD: barra de tokens, relógio/clima/som/celular, equipe com humor, folhas de autoavaliação, pop-ups e mural
import { S, on, emit, api, esc, MOOD, STATUS, first, empById, left } from './store.js';
import { portrait } from './portrait.js';
import * as audio from './audio.js';
import { env, wx, spMin } from './env.js';
import { openFP } from './fp.js';

const $ = (s) => document.querySelector(s), fmt = (n) => Math.round(n).toLocaleString('pt-BR');
export const toast = (t, err) => { const d = document.createElement('div'); d.textContent = t; if (err) d.className = 'err'; $('#toast').append(d); setTimeout(() => d.remove(), 3200); };
export const openModal = (html) => { const m = $('#modal'); m.innerHTML = `<div class="sheet"><button class="x" aria-label="Fechar">×</button>${html}</div>`; m.classList.add('open'); m.querySelector('.x').onclick = closeModal; return m.firstChild; };
export const closeModal = () => $('#modal').classList.remove('open');
$('#modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal') closeModal(); });

// ---------- barra de tokens ----------
const BUDGET_END = 1070, RESET = 510;   // 17:50 e 08:30 (America/Sao_Paulo)
function drawBar() {
  const rows = Object.values(S.quota), budget = S.settings?.daily_budget || 180000; if (!rows.length) { $('#tok').textContent = `⚡ ${fmt(budget)} / ${fmt(budget)} tokens`; $('#barf').style.width = '100%'; $('#ceoRes').textContent = 'Cota de hoje sendo criada (00:00)'; return; }
  const total = rows.reduce((a, r) => a + r.allocated + r.extra_grant, 0) || S.budget, rem = rows.reduce((a, r) => a + Math.max(0, left(r)), 0);
  const ceo = ['ceo_meeting', 'ceo_direct'].reduce((a, k) => a + Math.max(0, left(S.quota[k])), 0), pct = Math.max(0, Math.min(1, rem / total));
  const f = $('#barf'); f.style.width = pct * 100 + '%'; f.style.background = `hsl(${Math.round(pct * 120)} 70% 50%)`;
  $('#tok').textContent = `⚡ ${fmt(rem)} / ${fmt(total)} tokens`; $('#ceoRes').textContent = `Reserva da Eloá: ${fmt(ceo)}`;
}
function tick() {
  const parts = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date());
  $('#clock').textContent = env.hour != null ? String(env.hour).padStart(2, '0') + ':00:00' : parts;
  const m = spMin(), sh = $('#shift'); sh.className = ''; sh.id = 'shift';
  if (m < 540) { sh.textContent = 'Pré-expediente'; sh.classList.add('off'); } else if (m < 1080) sh.textContent = 'Expediente'; else if (m < 1260) { sh.textContent = 'Hora extra'; sh.classList.add('ot'); } else { sh.textContent = 'Encerrado'; sh.classList.add('off'); }
  const to = m < BUDGET_END ? [BUDGET_END - m, 'até 17:50'] : [(RESET + 1440 - m) % 1440, 'até o reinício 08:30'];
  $('#cd').textContent = `⏳ ${Math.floor(to[0] / 60)}h${String(to[0] % 60).padStart(2, '0')} ${to[1]}`;
  const w = wx(), night = m < 360 || m >= 1110; $('#wx').textContent = { clear: night ? '🌙 Céu limpo' : '☀️ Ensolarado', cloud: '☁️ Nublado', rain: '🌧️ Chuva', storm: '⛈️ Tempestade' }[w] || '☀️';
}
audio.setContext(() => ({ rain: ['rain', 'storm'].includes(wx()), night: spMin() < 360 || spMin() >= 1110 }));

// ---------- equipe ----------
function drawTeam() {
  const t = $('#team'); t.innerHTML = '';
  for (const e of S.emps.filter((x) => x.id !== 'eloa')) {
    const b = document.createElement('button'); b.className = 'tm' + (['left', 'offline'].includes(e.status) ? ' gone' : ''); b.title = `${e.name} — ${MOOD[e.mood] || 'Neutro'}`;
    b.append(portrait(e, 48)); const d = document.createElement('i'); d.className = 'md ' + e.mood; b.append(d); const n = document.createElement('span'); n.className = 'nm'; n.textContent = first(e); b.append(n);
    b.onclick = () => openSheet(e.id); t.append(b);
  }
}
function whyLines(e) {
  const r = S.quota[e.id], L = []; if (r) { const rem = left(r); if (rem <= 0) L.push('Minha cota de tokens zerou hoje.'); if (r.borrowed_in) L.push(`Peguei ${fmt(r.borrowed_in)} tokens emprestados de colegas.`); if (r.lent_out) L.push(`Emprestei ${fmt(r.lent_out)} tokens a colegas.`); if (r.extra_grant) L.push(`Recebi verba extra de ${fmt(r.extra_grant)} tokens da Eloá.`); }
  if (e.status === 'waiting_leftovers') L.push('Estou aguardando as sobras de tokens das 18:00 para continuar.');
  if (e.status === 'requesting_leave') L.push('Pedi para ir embora porque não tenho mais verba.');
  if (!L.length) L.push(e.mood === 'happy' ? 'Tudo certo: cota confortável e tarefa andando bem.' : 'Sem queixas: cota dentro do planejado.');
  return L;
}
export function openSheet(id) {
  const e = empById(id); if (!e) return; const r = S.quota[id], used = r ? r.used / Math.max(1, r.allocated + r.extra_grant + r.borrowed_in - r.lent_out) : 0;
  const sh = openModal(`<div class="sh"><span id="pp"></span><div><h2>${esc(e.name)}</h2><div style="opacity:.8;font-size:13px">${esc(e.role)}</div><div style="font-size:12px;margin-top:3px">${MOOD[e.mood] || 'Neutro'} · ${STATUS[e.status] || e.status}</div></div></div>
  <b style="font-size:13px">Autoavaliação</b><div class="why">${esc(e.mood_reason || '')}<br>${whyLines(e).map(esc).join('<br>')}</div>
  ${r ? `<div style="font-size:12px">Cota do dia: ${fmt(r.used)} usados de ${fmt(r.allocated + r.extra_grant + r.borrowed_in - r.lent_out)}</div><div class="qa"><i style="width:${Math.min(100, used * 100)}%;background:${used > 0.9 ? 'var(--bad)' : used > 0.7 ? 'var(--warn)' : 'var(--ok)'}"></i></div>` : ''}
  <div class="r" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input id="xt" type="number" value="5000" min="500" step="500" style="width:110px"><button class="btn pri" id="xg">💰 Liberar Verba Extra</button><button class="btn" id="xc">💬 Falar</button></div>`);
  sh.querySelector('#pp').append(portrait(e, 72));
  sh.querySelector('#xg').onclick = async () => { try { await api('hr', { method: 'POST', body: { action: 'grant_extra', id, tokens: +sh.querySelector('#xt').value } }); toast('Verba extra liberada!'); S.demo && (S.quota[id].extra_grant += +sh.querySelector('#xt').value); emit('quota'); closeModal(); } catch (er) { toast(er.message, 1); } };
  sh.querySelector('#xc').onclick = () => { closeModal(); openFP('E', id); };
}

// ---------- pedidos de saída (cota zerada) ----------
const seen = new Set();
function drawLeaves() {
  const box = $('#leaves'); box.innerHTML = '';
  for (const l of S.leaves) {
    const e = empById(l.employee_id); if (!e) continue; if (!seen.has(l.id)) { seen.add(l.id); audio.sfx('knock'); }
    const d = document.createElement('div'); d.className = 'pop glass';
    d.innerHTML = `<b>🚪 ${esc(first(e))} zerou a cota</b><p>${esc(e.name)} bateu na porta e pergunta se pode ir embora.${l.note ? ' (' + esc(l.note) + ')' : ''}</p><div class="bs"><button class="btn ok" data-d="accept">Aceitar Saída</button><button class="btn no" data-d="deny">Negar (Ficar até 18:00)</button><button class="btn" data-d="borrow">Mandar Pedir Emprestado aos Colegas</button></div>`;
    d.querySelectorAll('button').forEach((b) => (b.onclick = async () => { b.disabled = true; try { await api('decisions', { method: 'POST', body: { type: 'leave', id: l.id, decision: b.dataset.d } }); S.leaves = S.leaves.filter((x) => x.id !== l.id); drawLeaves(); } catch (er) { toast(er.message, 1); b.disabled = false; } }));
    box.append(d);
  }
}

// ---------- mural ----------
const KIND = { commit: ['', '📝 Commit'], merge: ['ok', '✅ Merge'], security: ['bug', '🛡️ Segurança'], info: ['', 'ℹ️ Info'] };
export function openMural() { openFP('M'); }
export function openMuralOld() {
  const week = Date.now() - 7 * 864e5, score = {}; for (const l of S.log) if (l.employee_id && ['commit', 'merge', 'security'].includes(l.kind) && new Date(l.created_at) > week) score[l.employee_id] = (score[l.employee_id] || 0) + (l.kind === 'security' ? 2 : 1);
  const top = Object.entries(score).sort((a, b) => b[1] - a[1])[0], tw = top && empById(top[0]);
  const notes = S.log.slice(0, 24).map((l, i) => { const bug = l.kind === 'security' || /bug/i.test(l.title); const k = bug ? 'bug' : (KIND[l.kind] || ['', ''])[0]; const e = empById(l.employee_id);
    return `<div class="pi ${k}" style="--r:${((i * 37) % 7) - 3}deg">${bug ? '🐞' : (KIND[l.kind] || ['', '📌'])[1]}<br>${esc(l.title)}<small>${e ? esc(first(e)) : ''}${l.url && l.url !== '#' ? ` · <a href="${esc(l.url)}" target="_blank" rel="noopener">abrir</a>` : ''}</small></div>`; }).join('');
  openModal(`<h2>📌 Mural de Conquistas & Bugs</h2><div class="wall">${tw ? `<div class="pi star">⭐ Funcionário da Semana<br><b style="font-size:16px">${esc(tw.name)}</b><small>${top[1]} pontos de entregas e segurança</small></div>` : ''}${notes || '<div class="pi">Ainda não há post-its. A equipe está começando o dia!</div>'}</div>`);
}

// ---------- som ----------
function initSound() {
  const p = $('#snd'); p.innerHTML = `<label><input type="checkbox" id="mute"> Silenciar</label><label>Volume</label><input type="range" id="vol" min="0" max="1" step=".05"><label>Atmosfera</label><select id="mode">${Object.entries(audio.MODES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><label></label><button class="btn" id="bPush" style="width:100%">🔔 Ativar notificações</button>`;
  p.querySelector('#mute').checked = audio.st.mute; p.querySelector('#vol').value = audio.st.vol; p.querySelector('#mode').value = audio.st.mode;
  p.querySelector('#mute').onchange = (e) => audio.set({ mute: e.target.checked }); p.querySelector('#vol').oninput = (e) => audio.set({ vol: +e.target.value }); p.querySelector('#mode').onchange = (e) => audio.set({ mode: e.target.value });
  p.querySelector('#bPush').onclick = async () => { if (!window.enablePush) return toast('Notificações ficam disponíveis após o login (ou instale o app).', 1); toast((await window.enablePush()) ? 'Notificações ativadas!' : 'Permissão negada', 0); };
  $('#bSnd').onclick = () => { audio.init(); p.classList.toggle('open'); };
  addEventListener('pointerdown', () => audio.init(), { once: true });
}

export function initUI() {
  initSound(); tick(); setInterval(tick, 1000);
  on('quota', drawBar); on('leaves', drawLeaves); on('log', () => {}); on('chime', () => audio.sfx('chat'));
  on('unread', () => { const n = Object.values(S.unread).reduce((a, b) => a + b, 0), b = $('#phBadge'); b.textContent = n; b.style.display = n ? 'block' : 'none'; });
  on('team', drawTeam); on('proposals', () => {});
  $('#bPhone').onclick = () => openFP('E');
  addEventListener('office:mural', openMural); addEventListener('office:notebook', () => openFP('D')); addEventListener('office:ceo-desk', () => openFP('A'));
  addEventListener('office:employee', (ev) => { const id = ev.detail.id; if (id === 'eloa') return openFP('A'); if (S.proposals.some((p) => p.employee_id === id && ['pending', 'explained'].includes(p.status))) openFP('C', id); else openSheet(id); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
  addEventListener('office:pet', petDog); addEventListener('office:arcade', openArcade); addEventListener('office:pool', openPool);
  let sig = ''; setInterval(() => { const s = S.emps.map((e) => e.id + e.mood + e.status).join(); if (s !== sig) { sig = s; drawTeam(); } }, 600);
  S.sync = () => { drawTeam(); drawBar(); drawLeaves(); }; S.sync();
}

// ---------- cachorro da copa ----------
function petDog() {
  let n = ''; try { n = localStorage.getItem('dog.name') || ''; } catch { /* ignore */ }
  if (!n) { n = (window.prompt('Qual o nome do cachorro da copa?', 'Bolinha') || '').trim().slice(0, 16) || 'Bolinha'; try { localStorage.setItem('dog.name', n); } catch { /* ignore */ } }
  let k = 0; try { k = (+localStorage.getItem('dog.pets') || 0) + 1; localStorage.setItem('dog.pets', k); } catch { /* ignore */ }
  toast(`🐶 ${n} abanou o rabo! Carinhos: ${k}`);
}
// ---------- arcade do descanso (pegue as xícaras; recorde salvo no navegador) ----------
export function openArcade() {
  const box = openModal(`<h2>🕹️ Arcade do descanso</h2><p class="tip">Toque nas xícaras de café antes que caiam. 30 segundos.</p><canvas id="ac" width="320" height="240" style="width:100%;max-width:480px;border-radius:12px;background:#120a22;touch-action:none"></canvas><div class="r" style="margin-top:8px"><button class="btn pri" id="ast">Jogar</button></div>`);
  const cv = box.querySelector('#ac'), g = cv.getContext('2d'); let best = 0; try { best = +localStorage.getItem('arcade.best') || 0; } catch { /* ignore */ }
  let items = [], score = 0, left = 30, last = 0, spawn = 0, on = false;
  const draw = () => { g.fillStyle = '#120a22'; g.fillRect(0, 0, 320, 240); for (const i of items) { g.fillStyle = '#ffd86b'; g.beginPath(); g.arc(i.x, i.y, 9, 0, 7); g.fill(); g.fillStyle = '#8a4a2a'; g.fillRect(i.x - 7, i.y + 2, 14, 6); } g.fillStyle = '#fff'; g.font = '12px system-ui'; g.fillText(`Pontos ${score} · Tempo ${Math.max(0, Math.ceil(left))}s · Recorde ${best}`, 8, 16); };
  const end = () => { on = false; if (score > best) { best = score; try { localStorage.setItem('arcade.best', best); } catch { /* ignore */ } } draw(); g.fillStyle = '#fff'; g.font = 'bold 18px system-ui'; g.fillText(`Fim! ${score} pontos`, 100, 130); };
  const loop = (now) => { if (!on) return; if (!box.isConnected) { on = false; return; } const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; left -= dt; spawn -= dt;
    if (spawn <= 0) { spawn = 0.6; items.push({ x: 20 + Math.random() * 280, y: -10, v: 60 + Math.random() * 50 }); }
    items.forEach((i) => (i.y += i.v * dt)); items = items.filter((i) => i.y < 250); draw(); if (left <= 0) return end(); requestAnimationFrame(loop); };
  cv.onpointerdown = (e) => { if (!on) return; const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * (320 / r.width), y = (e.clientY - r.top) * (240 / r.height); const i = items.find((q) => Math.hypot(q.x - x, q.y - y) < 14); if (i) { items = items.filter((q) => q !== i); score++; } };
  box.querySelector('#ast').onclick = () => { score = 0; left = 30; items = []; spawn = 0; on = true; last = performance.now(); requestAnimationFrame(loop); };
  draw(); g.fillStyle = '#fff'; g.fillText('Aperte Jogar', 120, 130);
}

// ---------- área externa: piscina e jogos ----------
export function openPool() {
  const b = openModal(`<h2>🏊 Área externa</h2><p class="tip">Piscina, espreguiçadeiras e jogos. Escolha uma atividade. (Por enquanto a equipe ainda não vai até aqui sozinha.)</p><div class="lst">
    <button class="btn" data-a="nadar">🏊 Nadar um pouco</button><button class="btn" data-a="bocha">🎳 Jogar bocha no gramado</button><button class="btn" data-a="sol">😎 Tomar sol no espreguiçadeira</button><button class="btn" data-a="churras">🍢 Churrasquinho de fim de expediente</button></div>`);
  const msgs = { nadar: 'Você deu 20 braçadas. Refrescante! 💦', bocha: 'Bocha: você fez 2 pontos. A equipe quer revanche!', sol: 'Um momento de sol no deck. Sua reserva de energia agradece ☀️', churras: 'Churrasquinho marcado para as 18:00 (só na hora extra). 🍢' };
  b.querySelectorAll('[data-a]').forEach((x) => (x.onclick = () => {
    const sim = window.Office?.sim, pool = S.emps.filter((e) => e.status && !['offline', 'left', 'meeting', 'lunch'].includes(e.status));
    const e = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    const extra = e ? ` ${e.name.split(' ')[0]} topou entrar com você.` : '';
    if (e && sim) sim.say(e.id, { nadar: '🏊 Bora!', bocha: '🎳 Minha vez!', sol: '😎 Sol bom!', churras: '🍢 Cadê o carvão?' }[x.dataset.a] || '🙂');
    toast(msgs[x.dataset.a] + extra); closeModal(); }));
}
