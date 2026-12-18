// Modos em primeira pessoa: A) PC da Diretoria · B) Sala de reunião · C) Ideia · D) Caderneta · E) Celular
import { S, on, emit, api, esc, MOOD, STATUS, first, empById } from './store.js';
import { portrait } from './portrait.js';

const $ = (s, r = document) => r.querySelector(s), el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
let cur = null, offs = [];
const toast = (t, e) => import('./ui.js').then((m) => m.toast(t, e));
const err = (e) => toast(e.message || String(e), 1);
const staff = () => S.emps.filter((e) => e.id !== 'eloa');

export function closeFP() {
  const fp = $('#fp'); fp.classList.remove('show'); document.body.classList.remove('fp'); offs.forEach((f) => f()); offs = []; cur = null;
  setTimeout(() => { if (!cur) { fp.classList.remove('open'); fp.innerHTML = ''; } }, 460);
}
export function openFP(mode, arg) {
  if (cur === 'B' && mode !== 'B' && S.meeting) return toast('Encerre a reunião antes de sair da mesa.', 1);
  const fp = $('#fp'); offs.forEach((f) => f()); offs = []; cur = mode; fp.className = 'open fp' + mode; fp.innerHTML = '<div class="scene"></div>';
  const btn = el('<button class="btn close">' + (mode === 'D' ? 'Fechar Caderno' : mode === 'E' ? 'Guardar Celular' : mode === 'M' ? 'Voltar ao escritório' : mode === 'B' ? '' : '✕ Sair') + '</button>'); if (mode !== 'B') { btn.onclick = closeFP; fp.append(btn); }
  const root = $('.scene', fp); ({ A: modeA, B: modeB, C: modeC, D: modeD, E: modeE, M: modeM })[mode](root, arg);
  document.body.classList.add('fp'); requestAnimationFrame(() => requestAnimationFrame(() => fp.classList.add('show')));
}
const act = (b, fn) => (b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { err(e); } b.disabled = false; });

// ===================== A — PC da Diretoria =====================
function modeA(root, tab = 'gh') {
  root.innerHTML = '<div class="mon"><i class="cam"></i><div class="scr"><div class="ico"><span>📁<br>Projetos</span><span>🌐<br>Sites</span><span>🗑️<br>Lixeira</span></div><div class="win"><div class="tb"><span>🏢 Mulareks — Diretoria</span><b>—</b><b>▢</b><b class="x" id="wx">✕</b></div><div class="tabs"></div><div class="pane"></div></div><div class="taskbar"><span class="st">⊞ Iniciar</span><span class="app">🏢 Mulareks</span><span class="app dim" id="wpb" style="cursor:pointer">🖼️ Plano de fundo</span><span class="tray" id="trc"></span></div></div></div><div class="desk"><i class="lamp"></i><div class="kb"></div><div class="ms"></div><div class="cup">☕</div></div>';
  $('#wx', root).onclick = closeFP;
  const WALLS = ['w1', 'w2', 'w3'], sc = $('.scr', root); let wi = 0; try { wi = Math.max(0, WALLS.indexOf(localStorage.getItem('pc.wall'))); } catch { /* ignore */ }
  sc.classList.add(WALLS[wi]); $('#wpb', root).onclick = () => { sc.classList.remove(...WALLS); wi = (wi + 1) % WALLS.length; sc.classList.add(WALLS[wi]); try { localStorage.setItem('pc.wall', WALLS[wi]); } catch { /* ignore */ } }; const clk = () => { const t = $('#trc', root); if (t) t.textContent = '🔊 📶  ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) + '  ' + new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); }; clk(); const ci = setInterval(clk, 20000); offs.push(() => clearInterval(ci));
  const T = { gh: ['🐙 GitHub', tGH], wa: ['💬 WhatsApp', tWA], mt: ['🗓️ Reunião', tMT], mo: ['📡 Monitoramento', tMO], hr: ['👥 RH / Organograma', tHR], nv: ['🌐 Navegador', tNV] }, tabs = $('.tabs', root), pane = $('.pane', root);
  const go = async (k) => { offs.forEach((f) => f()); offs = []; tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === k)); pane.innerHTML = '<p class="tip">Carregando…</p>'; try { S.settings = k === 'hr' || k === 'mo' ? S.settings : await api('settings'); } catch (e) { err(e); } pane.innerHTML = ''; await T[k][1](pane); };
  for (const [k, [n]] of Object.entries(T)) { const b = el(`<button data-k="${k}">${n}</button>`); b.onclick = () => go(k); tabs.append(b); }
  go(tab);
}
async function tGH(p) {
  const s = S.settings, g = s.github || {};
  p.innerHTML = `<h3>Token do GitHub</h3><div class="g"><div class="r"><input id="pat" type="password" placeholder="${s.has_pat ? '••••••• (já configurado — cole outro para trocar)' : 'Cole o Personal Access Token (repo)'}" autocomplete="off"><button class="btn pri" id="sp">Salvar token</button></div><div class="tip">Guardado só no servidor; nunca volta para esta tela. Também pode ficar na variável GITHUB_PAT.</div></div>
  <h3>Repositório de trabalho</h3><div class="g"><div class="tip">Atual: <code>${esc(g.owner || '—')}/${esc(g.repo || '—')}</code> · branch <code>${esc(g.main_branch || 'main')}</code></div><div class="r"><button class="btn" id="lr">Carregar meus repositórios</button><select id="rp" disabled><option>—</option></select><select id="br" disabled><option>—</option></select><button class="btn pri" id="sr" disabled>Usar este</button></div>
  <div class="r"><input id="nn" type="text" placeholder="Nome do novo repositório"><button class="btn" id="cr">Criar repositório (privado)</button></div></div>
  <h3>Diretriz para a equipe</h3><div class="g"><textarea id="dir" rows="3" placeholder="Ex.: Priorizar o login e a segurança esta semana."></textarea><div class="r"><button class="btn pri" id="sd">Enviar diretriz ao mural</button></div></div>`;
  act($('#sp', p), async () => { const v = $('#pat', p).value.trim(); if (!v) throw new Error('Cole o token primeiro'); await api('settings', { method: 'PUT', body: { github_pat: v } }); $('#pat', p).value = ''; toast('Token salvo no servidor'); });
  let repos = []; act($('#lr', p), async () => { repos = await api('github', { method: 'POST', body: { action: 'list_repos' } }); const rp = $('#rp', p); rp.innerHTML = repos.map((r, i) => `<option value="${i}">${esc(r.owner)}/${esc(r.repo)}</option>`).join(''); rp.disabled = false; await loadBr(); });
  const loadBr = async () => { const r = repos[+$('#rp', p).value]; if (!r) return; const bs = await api('github', { method: 'POST', body: { action: 'branches', owner: r.owner, repo: r.repo } }); const br = $('#br', p); br.innerHTML = bs.map((b) => `<option ${b === r.default_branch ? 'selected' : ''}>${esc(b)}</option>`).join(''); br.disabled = false; $('#sr', p).disabled = false; };
  $('#rp', p).onchange = () => loadBr().catch(err);
  act($('#sr', p), async () => { const r = repos[+$('#rp', p).value]; await api('settings', { method: 'PUT', body: { github: { owner: r.owner, repo: r.repo, main_branch: $('#br', p).value } } }); toast('Repositório definido'); modeA($('#fp .scene'), 'gh'); });
  act($('#cr', p), async () => { const n = $('#nn', p).value.trim(); if (!n) throw new Error('Informe o nome'); await api('github', { method: 'POST', body: { action: 'create_repo', name: n } }); toast('Repositório criado e selecionado'); modeA($('#fp .scene'), 'gh'); });
  act($('#sd', p), async () => { const v = $('#dir', p).value.trim(); if (!v) throw new Error('Escreva a diretriz'); await api('settings', { method: 'PUT', body: { directive: v } }); $('#dir', p).value = ''; toast('Diretriz enviada'); });
}
async function tWA(p) {
  const w = S.settings.whatsapp || {}, url = location.origin + (S.settings.webhook_path || '/api/whatsapp-webhook'), ck = (b) => (b ? '✅' : '❌');
  p.innerHTML = `<h3>Conexão WhatsApp Cloud API</h3><div class="g"><div class="it"><span>Token e Phone ID (variáveis da Vercel)</span><span>${ck(w.has_token)} token · ${ck(w.has_phone_id)} phone id · ${ck(w.has_verify_token)} verify token</span></div><div class="it"><span>Status geral</span><b>${w.configured ? '✅ Pronto para enviar' : '⚠️ Falta configurar'}</b></div>
  <div class="tip">No painel da Meta (WhatsApp → Configuração), use como <b>URL do webhook</b>:<br><code>${esc(url)}</code><br>e como <b>Verify token</b> o mesmo valor da variável <code>WHATSAPP_VERIFY_TOKEN</code>. Assine o campo <code>messages</code>.</div></div>
  <h3>Seu número (com DDI)</h3><div class="g"><div class="r"><input id="num" type="text" inputmode="numeric" placeholder="5511999998888" value="${esc(w.number_tail ? '' : '')}"><button class="btn pri" id="sn">Salvar número</button><button class="btn" id="tw">Enviar mensagem de teste</button></div><div class="tip">${w.number_tail ? 'Número atual termina em ' + esc(w.number_tail) + '.' : 'Nenhum número salvo ainda.'} Mensagens livres só chegam dentro de 24 h depois da sua última mensagem para o número da empresa — mande um "oi" antes de testar.</div></div>`;
  act($('#sn', p), async () => { await api('settings', { method: 'PUT', body: { ceo_whatsapp: $('#num', p).value } }); toast('Número salvo'); });
  act($('#tw', p), async () => { await api('settings', { method: 'POST', body: { action: 'whatsapp_test' } }); toast('Teste enviado — confira o WhatsApp'); });
}
async function tMT(p) {
  const topics = await api('topics').catch(() => []); S.topics = topics;
  p.innerHTML = `<h3>Convocar reunião</h3><div class="g"><div class="r" id="pl">${staff().map((e) => `<label class="chk"><input type="checkbox" value="${e.id}" ${['helena'].includes(e.id) ? 'checked' : ''}>${esc(first(e))}</label>`).join('')}</div><textarea id="ag" rows="2" placeholder="Pauta / assunto principal (opcional)"></textarea></div>
  <h3>Assuntos pendentes</h3><div class="lst" id="tp">${topics.length ? '' : '<div class="tip">Nenhum assunto adiado.</div>'}</div>
  <div class="r" style="margin-top:12px"><button class="btn pri" id="go">🗓️ Convocar agora</button><input id="at" type="time" style="flex:0 0 120px"><button class="btn" id="sc">Agendar</button></div><div class="tip" style="margin-top:6px">Agendamento vale enquanto esta aba estiver aberta.</div>`;
  const list = $('#tp', p); for (const t of topics) { const e = empById(t.employee_id), d = el(`<div class="it"><span>${t.status === 'agenda' ? '📌 ' : ''}<b>${esc(t.title)}</b> <small>${e ? '· ' + esc(first(e)) : ''}</small></span><span><button class="btn" data-a="p">${t.status === 'agenda' ? 'Tirar da pauta' : 'Pôr na pauta'}</button> <button class="btn no" data-a="d">🗑️</button></span></div>`);
    d.querySelector('[data-a=p]').onclick = async () => { try { await api('topics', { method: 'PATCH', body: { id: t.id, status: t.status === 'agenda' ? 'pending' : 'agenda' } }); tMT(p.replaceChildren() || p); } catch (e2) { err(e2); } };
    d.querySelector('[data-a=d]').onclick = async () => { try { await api('topics', { method: 'DELETE', query: { id: t.id } }); d.remove(); } catch (e2) { err(e2); } }; list.append(d); }
  const args = () => ({ participants: [...p.querySelectorAll('#pl input:checked')].map((i) => i.value), topicIds: topics.filter((t) => t.status === 'agenda').map((t) => t.id), agenda: $('#ag', p).value.trim() });
  act($('#go', p), async () => { const a = args(); if (!a.participants.length) throw new Error('Escolha quem participa'); await convoke(a); });
  act($('#sc', p), async () => { const t = $('#at', p).value, a = args(); if (!t || !a.participants.length) throw new Error('Informe horário e participantes'); sched = { t, a, day: new Date().toDateString() }; toast('Agendada para ' + t); });
}
let sched = null; setInterval(() => { if (!sched || S.meeting) return; const n = new Date(), hm = n.toTimeString().slice(0, 5); if (hm >= sched.t && sched.day === n.toDateString()) { const a = sched.a; sched = null; toast('⏰ Hora da reunião!'); convoke(a).catch(err); } }, 15000);

async function convoke(a) {
  const r = await api('meeting', { method: 'POST', body: { action: 'start', ...a } }); S.meeting = { participants: r.participants || a.participants, agenda: a.agenda, topics: r.topics || [] };
  const O = window.Office; if (S.demo) for (const id of S.meeting.participants) O.setEmp(id, { status: 'meeting' }); O.setEmp('eloa', { status: 'meeting' });
  closeFP(); toast('Reunião convocada — a equipe está indo para a sala');
  const t0 = Date.now(), h = setInterval(() => { const ac = O.sim.actors.get('eloa'); if ((ac?.sit && !ac.path.length && ac.claim?.startsWith('meet')) || Date.now() - t0 > 30000) { clearInterval(h); if (S.meeting) openFP('B'); } }, 400);
}
async function tMO(p) {
  const draw = () => { if (cur !== 'A' || !p.isConnected) return; const rows = staff().map((e) => `<div class="emprow"><span class="av" data-id="${e.id}"></span><div><b>${esc(e.name)}</b> <small>· ${STATUS[e.status] || e.status} · ${MOOD[e.mood] || ''}</small><br><small style="opacity:.7">${esc(e.current_file || e.role)}</small></div><button class="btn" data-id="${e.id}">Ordem</button></div>`).join('');
    const sel = $('#ord', p)?.value; p.innerHTML = `<h3>Equipe ao vivo</h3>${rows}<h3>Ordem direta</h3><div class="g"><div class="r"><select id="ord">${staff().map((e) => `<option value="${e.id}">${esc(first(e))}</option>`).join('')}</select><input id="ot" type="text" placeholder="Ex.: Pare o que está fazendo e corrija o login"><button class="btn pri" id="os">Enviar</button></div></div>`;
    p.querySelectorAll('.av').forEach((a) => a.append(portrait(empById(a.dataset.id), 40))); if (sel) $('#ord', p).value = sel;
    p.querySelectorAll('button[data-id]').forEach((b) => (b.onclick = () => ($('#ord', p).value = b.dataset.id)));
    act($('#os', p), async () => { const t = $('#ot', p).value.trim(); if (!t) throw new Error('Escreva a ordem'); await api('internal-chat', { method: 'POST', body: { employee_id: $('#ord', p).value, text: t } }); toast('Ordem enviada'); $('#ot', p).value = ''; }); };
  draw(); const id = setInterval(() => { if (!$('#ot', p)?.value) draw(); }, 2500); offs.push(() => clearInterval(id));
}
function tHR(p) {
  const draw = () => { p.innerHTML = `<div class="r" style="margin-bottom:10px"><h3 style="margin:0;flex:1">Organograma</h3><button class="btn pri" id="nw">+ Contratar</button></div>` + staff().map((e) => `<div class="emprow"><span class="av" data-id="${e.id}"></span><div><b>${esc(e.name)}</b><br><small>${esc(e.role)} · ${e.model} · prioridade ${e.priority}</small></div><span><button class="btn" data-e="${e.id}">Editar</button> <button class="btn no" data-f="${e.id}">Demitir</button></span></div>`).join('');
    p.querySelectorAll('.av').forEach((a) => a.append(portrait(empById(a.dataset.id), 40))); $('#nw', p).onclick = () => form(); p.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => form(empById(b.dataset.e))));
    p.querySelectorAll('[data-f]').forEach((b) => (b.onclick = async () => { const e = empById(b.dataset.f); if (!confirm(`Demitir ${e.name}? Helena redistribui as tarefas dela.`)) return; try { await api('hr', { method: 'DELETE', query: { id: e.id } }); S.emps = S.emps.filter((x) => x.id !== e.id); toast(e.name + ' desligado(a)'); draw(); } catch (er) { err(er); } })); };
  const C = (v, d) => (/^#/.test(v || '') ? v : d);
  const form = (e = {}) => { const sp = e.sprite || {}, tr = e.traits || {}; p.innerHTML = `<h3>${e.id ? 'Editar ' + esc(e.name) : 'Contratar funcionário'}</h3><div class="g"><input id="n" type="text" placeholder="Nome" value="${esc(e.name || '')}"><input id="c" type="text" placeholder="Cargo" value="${esc(e.role || '')}">
    <div class="r"><select id="m">${['pro', 'flash', 'flash-lite'].map((m) => `<option ${e.model === m ? 'selected' : ''}>${m}</option>`).join('')}</select><select id="pr">${['alta', 'media', 'baixa'].map((m) => `<option ${e.priority === m ? 'selected' : ''}>${m}</option>`).join('')}</select><select id="rm"><option value="big" ${e.room === 'big' ? 'selected' : ''}>Sala grande</option><option value="own" ${e.room === 'own' ? 'selected' : ''}>Sala própria</option></select></div>
    <textarea id="pe" rows="2" placeholder="Personalidade">${esc(e.personality || '')}</textarea><textarea id="fu" rows="2" placeholder="Função exata (o que faz e o que NÃO faz)">${esc(e.function_desc || '')}</textarea>
    <div class="r"><label class="chk">Pele <input id="sk" type="color" value="${C(sp.skin, '#f1c27d')}"></label><label class="chk">Cabelo <input id="ha" type="color" value="${C(sp.hair, '#3b2a20')}"></label><label class="chk">Roupa <input id="ou" type="color" value="${C(sp.outfit, '#6a5acd')}"></label></div>
    <div class="r"><label class="chk"><input id="pa" type="checkbox" ${e.proactive ? 'checked' : ''}>Proativo (hora extra)</label><label class="chk"><input id="pi" type="checkbox" ${e.proposes_ideas ? 'checked' : ''}>Propõe ideias</label></div>
    <div class="r"><label class="chk">Atraso (min) <input id="lm" type="number" min="0" max="60" style="width:70px" value="${tr.late_minutes || 0}"></label><label class="chk">Supervisor <select id="sv"><option value="">—</option>${staff().filter((x) => x.id !== e.id).map((x) => `<option value="${x.id}" ${tr.supervised_by === x.id ? 'selected' : ''}>${esc(first(x))}</option>`).join('')}</select></label></div>
    <div class="r"><button class="btn pri" id="ok">Salvar</button><button class="btn" id="cn">Cancelar</button></div></div>`;
    $('#cn', p).onclick = draw; act($('#ok', p), async () => { const b = { name: $('#n', p).value.trim(), role: $('#c', p).value.trim(), model: $('#m', p).value, priority: $('#pr', p).value, room: $('#rm', p).value, personality: $('#pe', p).value, function_desc: $('#fu', p).value || $('#c', p).value, proactive: $('#pa', p).checked, proposes_ideas: $('#pi', p).checked, sprite: { skin: $('#sk', p).value, hair: $('#ha', p).value, outfit: $('#ou', p).value }, traits: { ...tr, late_minutes: +$('#lm', p).value || 0, supervised_by: $('#sv', p).value || undefined } };
      if (!b.name || !b.role) throw new Error('Nome e cargo são obrigatórios'); if (e.id) await api('hr', { method: 'PATCH', body: { id: e.id, ...b } }); else await api('hr', { method: 'POST', body: b }); toast('Salvo!');
      if (S.demo) { if (e.id) Object.assign(e, b); else S.emps.push({ id: b.name.toLowerCase().replace(/\W/g, ''), active: true, status: 'working', mood: 'focused', ...b }); }
      draw(); }); };
  draw();
}

// ===================== B — Sala de reunião =====================
function modeB(root) {
  const m = S.meeting; if (!m) return closeFP(); const ids = m.participants.filter((i) => i !== 'eloa'), wb = S.settings?.whiteboard;
  root.innerHTML = `<div class="wb"><h3>📋 Daily · ${esc(wb?.repo || 'sem repositório')}</h3><p>${esc(wb?.summary || 'Sem resumo da Daily hoje.')}</p>${(wb?.tasks || []).length ? '<ul>' + wb.tasks.map((t) => `<li>${esc(t)}</li>`).join('') + '</ul>' : ''}${m.agenda ? `<p class="rp">Pauta: ${esc(m.agenda)}</p>` : ''}</div><div class="ppl"></div>
  <div class="tbl"><div class="log" id="lg"></div><div class="r"><input id="tx" type="text" placeholder="Fale com a equipe… (só a Helena e os especialistas envolvidos respondem)"><button class="btn pri" id="sy">Falar</button></div><div class="r"><input id="cl" type="text" placeholder="Fala de encerramento (opcional)"><button class="btn no" id="en">Encerrar Reunião</button></div></div>`;
  renderMM(root);
  const ppl = $('.ppl', root); const cells = {}; for (const id of ids) { const e = empById(id); if (!e) continue; const d = el(`<div class="pp"><div class="sp"></div></div>`); d.append(portrait(e, 76, 'attentive')); d.append(el(`<div>${esc(first(e))}</div>`)); ppl.append(d); cells[id] = d; }
  const hand = setInterval(() => { const k = Object.values(cells); if (!k.length) return; const c = k[(Math.random() * k.length) | 0]; if (!c.classList.contains('talk')) { c.classList.add('hand'); setTimeout(() => c.classList.remove('hand'), 1800); } }, 2600); offs.push(() => clearInterval(hand));
  const log = (t, w) => { const d = el(`<div>${w ? `<b>${esc(w)}:</b> ` : '🧑‍💼 '}${esc(t)}</div>`); $('#lg', root).append(d); d.scrollIntoView(); };
  const talk = (id, t) => { const c = cells[id]; if (!c) return; $('.sp', c).textContent = t; c.classList.add('talk'); setTimeout(() => c.classList.remove('talk'), 6000); };
  act($('#sy', root), async () => { const t = $('#tx', root).value.trim(); if (!t) return; $('#tx', root).value = ''; log(t); const r = await api('meeting', { method: 'POST', body: { action: 'say', text: t } }); for (const x of r.replies || []) { const e = empById(x.employee_id); log(x.text, e && first(e)); talk(x.employee_id, x.text); } });
  $('#tx', root).onkeydown = (e) => { if (e.key === 'Enter') $('#sy', root).click(); };
  act($('#en', root), async () => {
    let r = {}; const lim = new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), 45000));
    try { r = await Promise.race([api('meeting', { method: 'POST', body: { action: 'end', closing: $('#cl', root).value.trim() } }), lim]); } catch (e) { toast('Encerrei a reunião localmente; o resumo pode não ter sido gerado: ' + e.message, 1); }
    const O = window.Office; if (S.demo) for (const id of m.participants) O.setEmp(id, { status: 'working' }); O.setEmp('eloa', { status: 'working' }); S.meeting = null; S.settings = null; closeFP(); if (r.summary) toast('Reunião encerrada: ' + String(r.summary).slice(0, 90)); });
  log('Reunião aberta. Você está na cabeceira da mesa.');
}

// ===================== C — Ideia =====================
function modeC(root, id) {
  const p = S.proposals.find((x) => x.employee_id === id && ['pending', 'explained'].includes(x.status)), e = empById(id); if (!p || !e) return closeFP();
  root.innerHTML = `<div class="card"><div class="sh"><span id="pp"></span><div><b>${esc(e.name)}</b><br><small style="opacity:.8">bateu na sua mesa com uma ideia 💡</small></div></div><h3>${esc(p.title)}</h3><p>${esc(p.summary || '')}</p>${p.url ? `<p>🔗 <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.url)}</a></p>` : ''}<div class="why" id="ex" style="${p.explanation ? '' : 'display:none'}">${esc(p.explanation || '')}</div><div class="r" style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn" data-d="explain">Me explica melhor</button><button class="btn ok" data-d="authorize">Autorizar Ideia</button><button class="btn" data-d="postpone">Adiar</button><button class="btn no" data-d="refuse">Recusar</button></div></div>`;
  $('#pp', root).append(portrait(e, 64, 'happy'));
  root.querySelectorAll('[data-d]').forEach((b) => act(b, async () => { const d = b.dataset.d, r = await api('decisions', { method: 'POST', body: { type: 'proposal', id: p.id, decision: d } });
    if (d === 'explain') { p.explanation = r.explanation; p.status = 'explained'; const x = $('#ex', root); x.textContent = r.explanation; x.style.display = ''; return; }
    p.status = d; S.proposals = S.proposals.filter((q) => q.id !== p.id); window.Office.cb.onProposal(S.proposals); toast({ authorize: 'Ideia autorizada — virou tarefa!', postpone: 'Adiada: vai para os assuntos da próxima reunião', refuse: 'Ideia recusada' }[d]); closeFP(); }));
}

// ===================== D — Caderneta =====================
async function modeD(root) {
  root.innerHTML = '<div class="nb"><h3>📓 Caderneta de tarefas</h3><p>Carregando…</p></div>';
  let rows = []; try { rows = S.demo ? [{ title: 'Finalizar login', employee_id: 'caio', status: 'doing', steps: ['Rota /login', 'Hash de senha', 'Testes'], current_step: 1 }, { title: 'Novo layout da home', employee_id: 'luna', status: 'in_review', steps: ['Wireframe', 'Componentes'], current_step: 2 }, { title: 'Corrigir rótulos de acessibilidade', employee_id: 'gabi', status: 'todo', steps: [], current_step: 0 }, { title: 'README do projeto', employee_id: 'theo', status: 'done', steps: [], current_step: 0 }] : (await S.sb.from('tasks').select('*').order('created_at', { ascending: false }).limit(60)).data || []; } catch (e) { err(e); }
  const by = (st) => rows.filter((t) => st.includes(t.status)), who = (t) => (empById(t.employee_id) ? ` <small>(${esc(first(empById(t.employee_id)))})</small>` : '');
  const doing = by(['doing', 'in_review']).map((t) => `<h4>${esc(t.title)}${who(t)} ${t.status === 'in_review' ? '· em revisão' : ''}</h4><ol>${(t.steps || []).map((s, i) => `<li class="${i < t.current_step ? 'dn' : i === t.current_step ? 'cur' : ''}">${esc(typeof s === 'string' ? s : s.title || '')}</li>`).join('')}</ol>`).join('');
  $('.nb', root).innerHTML = `<h3>📓 Caderneta de tarefas</h3><h4>✅ Concluídas</h4>${by(['done']).map((t) => `<p class="dn">${esc(t.title)}${who(t)}</p>`).join('') || '<p>—</p>'}<h4>⚙️ Em andamento</h4>${doing || '<p>—</p>'}<h4>🕒 Pendentes</h4>${by(['todo']).map((t) => `<p>• ${esc(t.title)}${who(t)}</p>`).join('') || '<p>—</p>'}`;
}

// ===================== E — Celular =====================
async function modeE(root, id) {
  root.innerHTML = '<div class="ph"><header></header><div class="body"></div><div class="qk" hidden></div><footer hidden><input id="mt" type="text" placeholder="Mensagem"><button class="btn pri" id="ms">➤</button></footer></div>';
  const hd = $('header', root), body = $('.body', root), qk = $('.qk', root), ft = $('footer', root);
  const list = () => { hd.textContent = '💬 Equipe'; body.innerHTML = ''; qk.hidden = ft.hidden = true;
    for (const e of staff()) { const d = el(`<div class="ct"><span></span><div><b>${esc(e.name)}</b><small>${esc(e.role)} · ${STATUS[e.status] || e.status}</small></div><span class="badge" style="position:static;display:${S.unread[e.id] ? 'block' : 'none'}">${S.unread[e.id] || ''}</span></div>`); d.firstChild.replaceWith(portrait(e, 44)); d.onclick = () => chat(e.id); body.append(d); } };
  const bub = (t, me) => { const b = el(`<div class="bb ${me ? 'me' : 'he'}">${esc(t)}</div>`); body.append(b); b.scrollIntoView(); return b; };
  const chat = async (eid) => { const e = empById(eid); hd.innerHTML = ''; const back = el('<button class="btn">‹</button>'); back.onclick = list; hd.append(back, portrait(e, 34), el(`<span>${esc(e.name)}</span>`)); body.innerHTML = ''; qk.hidden = ft.hidden = false; S.unread[eid] = 0; emit('unread');
    let h = { quick: [], history: [] }; try { h = await api('internal-chat', { query: { employee_id: eid } }); } catch (er) { err(er); }
    h.history.forEach((m) => bub(m.body, m.sender === 'ceo')); qk.innerHTML = ''; for (const q of h.quick) { const b = el(`<button>${esc(q.label)}</button>`); b.onclick = () => send({ key: q.key }, q.label); qk.append(b); }
    const send = async (payload, label) => { bub(label, true); const w = bub('digitando…'); try { const r = await api('internal-chat', { method: 'POST', body: { employee_id: eid, ...payload } }); w.textContent = r.reply || r.text || 'Anotado!'; } catch (er) { w.textContent = '⚠️ ' + er.message; } w.scrollIntoView(); };
    $('#ms', root).onclick = () => { const i = $('#mt', root), t = i.value.trim(); if (t) { i.value = ''; send({ text: t }, t); } }; $('#mt', root).onkeydown = (ev) => { if (ev.key === 'Enter') $('#ms', root).click(); }; };
  id ? chat(id) : list(); const h = () => { if (cur === 'E' && !hd.querySelector('button')) list(); }; on('unread', h);
}

// ===================== M — Mural de Conquistas (quadro de cortiça) =====================
function modeM(root) {
  const week = Date.now() - 7 * 864e5, score = {}; for (const l of S.log) if (l.employee_id && ['commit', 'merge', 'security'].includes(l.kind) && new Date(l.created_at) > week) score[l.employee_id] = (score[l.employee_id] || 0) + (l.kind === 'security' ? 2 : 1);
  const rank = Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 3), win = rank[0] && empById(rank[0][0]);
  const KIND = { commit: ['y', '📝 Commit'], merge: ['g', '🚀 Entrega'], security: ['r', '🛡️ Segurança'], info: ['b', '💡 Nota'] };
  const notes = S.log.slice(0, 18).map((l, i) => { const bug = l.kind === 'security' || /bug/i.test(l.title), k = bug ? ['r', '🐞 Bug / segurança'] : KIND[l.kind] || ['y', '📌'], e = empById(l.employee_id);
    return `<div class="pn ${k[0]}" style="--r:${((i * 53) % 9) - 4}deg"><i class="pin"></i><small>${k[1]}</small><b>${esc(l.title)}</b><em>${e ? esc(first(e)) : ''}${l.url && l.url !== '#' ? ` · <a href="${esc(l.url)}" target="_blank" rel="noopener">abrir</a>` : ''}</em></div>`; }).join('');
  root.innerHTML = `<div class="cork"><div class="mh">Mural Mulareks</div><div class="mrow">${win ? `<div class="pol"><i class="tape"></i><span id="wp"></span><b>${esc(win.name)}</b><small>⭐ Funcionário(a) da Semana ⭐</small><em>${rank[0][1]} pontos em entregas e segurança</em></div>` : ''}
  ${rank.length > 1 ? `<div class="pn b" style="--r:3deg;min-width:190px"><i class="pin"></i><small>🏆 Placar da semana</small>${rank.map((r, i) => `<b>${['🥇', '🥈', '🥉'][i]} ${esc(first(empById(r[0])) || r[0])} — ${r[1]} pts</b>`).join('')}</div>` : ''}</div>
  <div class="mn">${notes || '<div class="pn y"><i class="pin"></i><b>Ainda sem post-its. A equipe está começando o dia!</b></div>'}</div></div>`;
  if (win) $('#wp', root).append(portrait(win, 120, 'happy'));
}

// ---------- Navegador simulado (conteúdo do mundo da Mulareks) ----------
// RNG com seed no dia de hoje: mesmo conteúdo o dia inteiro, novo a cada virada de dia — sem precisar de servidor.
function seeded(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = (h ^ str.charCodeAt(i)) * 16777619 | 0; return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
function pickN(rng, arr, n) { const a = [...arr]; const out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rng() * a.length), 1)[0]); return out; }
function tplFill(t, rng) { const names = staff().map(first); return t.replace('{E}', names[Math.floor(rng() * names.length)] || 'alguém da equipe').replace('{N}', String(2 + Math.floor(rng() * 28))); }
const NEWS_POOL = ['Mulareks lança painel de métricas ao vivo|Startup de criação de sites chega a {N} entregas no trimestre', 'Concorrente Pixelwave capta R$ {N} mi|Rival aposta em sites com IA e corta preço em {N}%', 'Bolsa fecha em alta puxada por tecnologia|Índice sobe {N}% com otimismo em startups de software', '{E} vira destaque interno do mês|Equipe elogia produtividade na daily de hoje', 'Setor de hospedagem web cresce {N}%|Demanda por sites rápidos aumenta no trimestre', 'Prêmio "Escritório do Ano" tem a Mulareks entre os cotados|Resultado sai na próxima semana', 'Cliente famoso fecha contrato com a Mulareks|Detalhes ainda em sigilo, dizem fontes', 'Pixelwave sofre instabilidade e perde clientes|Usuários reclamam de lentidão nas redes sociais', 'Mercado de sites: freelancers pressionados|Pesquisa aponta queda de {N}% em orçamentos pequenos'];
const VID_POOL = ['Como montamos um site em 1 dia 🛠️|code', 'Reagindo ao código do {E} 😂|code', 'O cachorro da copa rouba o show 🐶|dog', 'Bastidores da reunião de hoje 🗓️|people', 'Top 5 bugs mais engraçados da semana 🐛|code', 'A daily em 60 segundos ⏱️|chart', '{E} explica a cota de tokens em 1 minuto 💡|chart', 'Tour pela cobertura: conheça o escritório 🏢|people'];
function drawScene(ctx, w, h, style, t) {
  ctx.fillStyle = '#0c0f16'; ctx.fillRect(0, 0, w, h);
  if (style === 'code') { ctx.font = (h * 0.11) + 'px monospace'; const cols = ['#35e0ff', '#ff6f91', '#9be67a', '#e6c84a'];
    for (let i = 0; i < 6; i++) { const y = ((t * 14 + i * (h / 6)) % (h + 20)) - 10; ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(w * 0.08, y, w * (0.25 + 0.5 * ((i * 37) % 10) / 10), h * 0.05); }
  } else if (style === 'dog') { ctx.fillStyle = '#6b4a2c'; ctx.fillRect(0, h * 0.55, w, h * 0.45);
    const bx = w * 0.5 + Math.sin(t * 3) * w * 0.12; ctx.fillStyle = '#caa06a'; ctx.beginPath(); ctx.ellipse(bx, h * 0.5, w * 0.1, h * 0.16, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a3220'; ctx.beginPath(); ctx.ellipse(bx - w * 0.08, h * 0.38, w * 0.035, h * 0.1, -0.4, 0, 7); ctx.fill();
  } else if (style === 'chart') { ctx.strokeStyle = '#5fd68a'; ctx.lineWidth = Math.max(2, h * 0.03); ctx.beginPath();
    for (let x = 0; x <= w; x += w / 24) { const y = h * 0.7 - Math.sin(x * 0.04 + t * 2) * h * 0.18 - (x / w) * h * 0.2; x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
  } else { for (let i = 0; i < 4; i++) { const bx = w * (0.2 + i * 0.2), by = h * 0.55 + Math.sin(t * 2 + i) * h * 0.04; ctx.fillStyle = ['#e6a06a', '#caa06a', '#f1c27d', '#8d6246'][i]; ctx.beginPath(); ctx.ellipse(bx, by, w * 0.07, h * 0.12, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#3b2a20'; ctx.beginPath(); ctx.ellipse(bx, by - h * 0.14, w * 0.045, h * 0.05, 0, 0, 7); ctx.fill(); } }
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, w, h * 0.08); ctx.fillRect(0, h * 0.92, w, h * 0.08);
}
async function tNV(p) {
  const day = new Date().toISOString().slice(0, 10), rng = seeded('nv' + day);
  const news = pickN(rng, NEWS_POOL, 4).map((x) => x.split('|').map((s) => tplFill(s, rng)));
  const stocks = ['MLRK3 · Mulareks', 'PXWV4 · Pixelwave', 'NETX · Índice de tecnologia', 'WEB11 · ETF de hospedagem'].map((s) => { const v = (rng() * 7 - 2.5).toFixed(1); return [s, (v >= 0 ? '+' : '') + v.replace('.', ',') + '%']; });
  const vids = pickN(rng, VID_POOL, 4).map((x) => { const [t, style] = x.split('|'); return { title: tplFill(t, rng), style, views: (1 + Math.floor(rng() * 48)) + ',' + Math.floor(rng() * 9) + ' mil', dur: (1 + Math.floor(rng() * 8)) + ':' + String(Math.floor(rng() * 60)).padStart(2, '0') }; });
  const grid = vids.map((v, i) => `<div class="vcard" data-i="${i}" style="cursor:pointer;margin-bottom:8px"><canvas width="160" height="90" style="width:100%;border-radius:6px;display:block"></canvas><b style="font-size:12px">${esc(v.title)}</b><br><small>Mulareks TV · ${v.views} visualizações</small></div>`).join('');
  p.innerHTML = `<h3>🌐 Notícias</h3><div class="lst">${news.map(([t, d]) => `<div class="it"><span><b>${esc(t)}</b><br><small>${esc(d)}</small></span></div>`).join('')}</div><h3 style="margin-top:12px">📈 Bolsa</h3><div class="lst">${stocks.map(([s, v]) => `<div class="it"><span>${esc(s)}</span><b style="color:${v.startsWith('-') ? '#ff6b7d' : '#5fd68a'}">${v}</b></div>`).join('')}</div><h3 style="margin-top:12px">▶ Mulareks TV</h3><div id="vg" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${grid}</div><div id="vp" style="display:none"></div><h3 style="margin-top:12px">🧭 Rede social</h3><div class="tip">Ainda em construção: o feed interno da equipe entra na próxima rodada.</div>`;
  const cards = [...p.querySelectorAll('.vcard')];
  cards.forEach((c, i) => { const cv = c.querySelector('canvas'); drawScene(cv.getContext('2d'), 160, 90, vids[i].style, i); });
  cards.forEach((c, i) => (c.onclick = () => openPlayer(i)));
  const openPlayer = (i) => { const v = vids[i], vg = $('#vg', p), vp = $('#vp', p);
    vg.style.display = 'none'; vp.style.display = 'block';
    vp.innerHTML = `<button class="btn" id="vb">‹ Voltar aos vídeos</button><canvas id="vc" width="320" height="180" style="width:100%;border-radius:8px;display:block;margin-top:6px"></canvas>
      <div style="display:flex;align-items:center;gap:8px;margin-top:6px"><button class="btn" id="vpp">⏸</button><div style="flex:1;height:5px;background:#30344a;border-radius:3px;overflow:hidden"><div id="vbar" style="height:100%;width:0%;background:#35e0ff"></div></div><small id="vtime">0:00 / ${v.dur}</small></div>
      <b style="display:block;margin-top:8px">${esc(v.title)}</b><small>Mulareks TV · ${v.views} visualizações</small>`;
    const cv2 = $('#vc', vp).getContext('2d'); const [m, sec] = v.dur.split(':').map(Number), total = m * 60 + sec;
    let playing = true, t0 = performance.now(), elapsed = 0;
    const tick = (now) => { if (!vp.isConnected || vp.style.display === 'none') return;
      if (playing) { elapsed = Math.min(total, elapsed + (now - t0) / 1000); t0 = now; } else t0 = now;
      drawScene(cv2, 320, 180, v.style, elapsed); const pct = Math.min(100, (elapsed / total) * 100);
      const bar = $('#vbar', vp), tm = $('#vtime', vp); if (bar) bar.style.width = pct + '%'; if (tm) tm.textContent = `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')} / ${v.dur}`;
      if (elapsed >= total) elapsed = 0;
      requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    $('#vpp', vp).onclick = () => { playing = !playing; $('#vpp', vp).textContent = playing ? '⏸' : '▶'; };
    $('#vb', vp).onclick = () => { vp.style.display = 'none'; vp.innerHTML = ''; vg.style.display = 'grid'; };
  };
}
// ---------- Mapa mental no quadro branco (salvo no navegador) ----------
function renderMM(root) {
  const wb = $('.wb', root); if (!wb) return; const box = el('<div class="mmap"></div>'); wb.append(box);
  const load = () => { try { return JSON.parse(localStorage.getItem('mindmap')) || []; } catch { return []; } }, save = (a) => { try { localStorage.setItem('mindmap', JSON.stringify(a)); } catch { /* ignore */ } };
  const draw = () => { const nodes = load(), kids = (pid) => nodes.filter((n) => (n.p || '') === pid);
    const rec = (pid) => kids(pid).map((n) => `<li><b>${esc(n.t)}</b>${n.o ? ` <em>· ${esc(first(empById(n.o)) || n.o)}</em>` : ''} <button class="mmx" data-d="${esc(n.id)}">×</button><ul>${rec(n.id)}</ul></li>`).join('');
    box.innerHTML = `<h4 style="margin:6px 0 2px;font-size:13px;color:#2b4a8a">🧠 Mapa mental</h4><ul class="mmr">${rec('') || '<li><i>Comece pelo tema central.</i></li>'}</ul><div class="mmf"><input class="mmt" placeholder="Ex.: Login, Pagamentos"><select class="mmo"><option value="">(sem pessoa)</option>${staff().map((e) => `<option value="${e.id}">${esc(first(e))}</option>`).join('')}</select><select class="mmp"><option value="">Tema central</option>${nodes.map((n) => `<option value="${esc(n.id)}">${esc(n.t)}</option>`).join('')}</select><button class="mma btn">+ Adicionar</button></div>`;
    box.querySelector('.mma').onclick = () => { const t = box.querySelector('.mmt').value.trim(); if (!t) return; const a = load(); a.push({ id: Date.now().toString(36), t, o: box.querySelector('.mmo').value, p: box.querySelector('.mmp').value }); save(a); draw(); };
    box.querySelectorAll('.mmx').forEach((b) => (b.onclick = () => { const a = load(); const drop = (id) => { a.filter((n) => n.p === id).forEach((n) => drop(n.id)); const i = a.findIndex((n) => n.id === id); if (i >= 0) a.splice(i, 1); }; drop(b.dataset.d); save(a); draw(); })); };
  draw();
}
