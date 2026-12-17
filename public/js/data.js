// Camada de dados: Supabase Realtime (produção) ou modo demonstração (sem credenciais / ?demo=1)
import { S, emit, api } from './store.js';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const BR = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); return +p[0].value * 60 + +p[2].value; };
function demoQuota() {
  const f = Math.max(0, Math.min(1, (BR() - 540) / 530)), A = { alta: 27000, media: 20700, baixa: 4320 }, q = {};
  for (const e of S.emps) { const a = A[e.priority] || 4000; q[e.id] = { employee_id: e.id, allocated: a, extra_grant: 0, borrowed_in: 0, lent_out: 0, used: Math.round(a * Math.min(1, f * (0.7 + (e.sort % 4) * 0.12))) }; }
  if (q.icaro) q.icaro.used = q.icaro.allocated; if (q.beto) q.beto.used = Math.round(q.beto.allocated * 0.4); if (q.beto) q.beto.lent_out = Math.round(q.beto.allocated * 0.15);
  q.ceo_meeting = { employee_id: 'ceo_meeting', allocated: 21600, extra_grant: 0, borrowed_in: 0, lent_out: 0, used: Math.round(21600 * f * 0.3) };
  q.ceo_direct = { employee_id: 'ceo_direct', allocated: 14400, extra_grant: 0, borrowed_in: 0, lent_out: 0, used: Math.round(14400 * f * 0.2) };
  S.quota = q; emit('quota');
}
export const loadQuota = async () => { if (S.demo) { S.taskCounts = { done: 14, doing: 3, in_review: 1, todo: 6 }; S.qa = { ok: 9, bad: 2 }; S.settings = { whatsapp: { configured: false } }; return demoQuota(); } S.sb.from('board_events').select('kind').in('kind', ['qa_approve', 'qa_reject']).gte('created_at', today() + 'T00:00:00-03:00').limit(500).then(({ data }) => { const ok = (data || []).filter((r) => r.kind === 'qa_approve').length; S.qa = { ok, bad: (data || []).length - ok }; });
  S.sb.from('tasks').select('status').limit(1000).then(({ data }) => { const k = {}; for (const r of data || []) k[r.status] = (k[r.status] || 0) + 1; S.taskCounts = k; }); const { data } = await S.sb.from('quota_daily').select('*').eq('date', today()); S.quota = Object.fromEntries((data || []).map((r) => [r.employee_id, r])); emit('quota'); };
const SEED = [
  ['helena', 'Helena Vasconcelos', 'Gerente de Projetos & Tech Lead', 'own', 'alta', 'pro', 'SUV Preto VIP'], ['viktor', 'Viktor Rezende', 'Supervisor de QA & Segurança', 'own', 'alta', 'pro', 'Sedan Esportivo Prata'],
  ['icaro', 'Ícaro Nogueira', 'Analista de RH & Controlador de Verba', 'own', 'alta', 'flash-lite', 'Sedan Híbrido Branco'], ['luna', 'Luna Silveira', 'Designer UI/UX & Front-end', 'own', 'media', 'flash', 'Hatch Azul-Turquesa'],
  ['caio', 'Caio Takahashi', 'Back-end & Arquitetura', 'own', 'media', 'flash', 'Sedan Cinza Grafite'], ['maya', 'Maya Ferraz', 'Dev Front-end & Interatividade', 'big', 'baixa', 'flash-lite', 'Hatch Compacto Amarelo', { late_minutes: 5 }],
  ['theo', 'Theo Mendes', 'Conteúdo & Documentação Viva', 'big', 'baixa', 'flash-lite', 'Fusquinha Azul Claro', { plain_desk: true }], ['nina', 'Nina Duarte', 'Pesquisadora de Tendências & Apoio de QA', 'big', 'baixa', 'flash-lite', 'Hatch Vermelho'],
  ['beto', 'Beto Oliveira', 'Testes Automatizados & Manutenção', 'big', 'baixa', 'flash-lite', 'Sedan Clássico Bege', { coffee_addict: true }], ['gabi', 'Gabi Costa', 'SEO, Acessibilidade & Micro-tarefas', 'big', 'baixa', 'flash-lite', 'Compacto Verde-Menta'],
].map(([id, name, role, room, priority, model, car, traits], i) => ({ id, name, role, room, priority, model, car, traits: traits || {}, active: true, sort: i + 1, status: 'working', mood: 'focused', mood_reason: 'Trabalhando na minha tarefa.', personality: '' }));

export function startDemo(cb) {
  S.demo = true; S.ceo = true;
  S.log = [{ kind: 'commit', employee_id: 'caio', title: 'feat: endpoint de login', detail: 'api/login.js', url: '#', created_at: new Date().toISOString() }, { kind: 'security', employee_id: 'viktor', title: 'Chave exposta bloqueada em PR', detail: 'Chave de API no código', created_at: new Date().toISOString() }, { kind: 'info', employee_id: 'nina', title: 'Bug encontrado: botão sem rótulo', detail: 'Acessibilidade', created_at: new Date().toISOString() }, { kind: 'merge', employee_id: 'helena', title: 'Merge: novo layout da home', created_at: new Date().toISOString() }];
  S.proposals = [{ id: 'p1', employee_id: 'nina', title: 'Cache de imagens com Service Worker', summary: 'Pesquisei uma técnica que reduz o carregamento das páginas pela metade.', url: 'https://web.dev/articles/service-worker-caching-and-http-caching', status: 'pending' }];
  S.topics = [{ id: 't1', employee_id: 'luna', title: 'Trocar paleta do app', body: 'Ideia adiada na semana passada.', status: 'pending' }];
  let list = structuredClone(SEED); list[4].status = 'working'; list.find((e) => e.id === 'maya').status = 'coffee'; list.find((e) => e.id === 'gabi').status = 'lounge'; list.find((e) => e.id === 'beto').status = 'coffee';
  list.find((e) => e.id === 'viktor').mood = 'attentive'; list.find((e) => e.id === 'gabi').mood = 'happy'; list.find((e) => e.id === 'beto').mood = 'tired'; list.find((e) => e.id === 'nina').mood = 'frustrated';
  cb.onEmployees(list, true); cb.onCeo(true); loadQuota(); const qh = setInterval(loadQuota, 20000);
  const set = (id, patch) => { const e = list.find((x) => x.id === id), prev = e.status; Object.assign(e, patch); cb.onEmployee({ ...e }, prev); };
  const moods = ['focused', 'happy', 'tired', 'frustrated', 'attentive'];
  const steps = [() => set('theo', { status: 'coffee', mood: 'happy' }), () => cb.onBoard({ kind: 'qa_approve', employee_id: 'viktor', text: 'Aprovado: login' }), () => set('maya', { status: 'working', mood: 'focused' }),
    () => cb.onProposal(S.proposals), () => set('luna', { status: 'lounge', mood: 'happy' }), () => { S.leaves = [{ id: 'l1', employee_id: 'icaro', status: 'pending', note: 'Cota zerada' }]; emit('leaves'); set('icaro', { status: 'requesting_leave', mood: 'tired' }); }, () => cb.onBoard({ kind: 'qa_reject', employee_id: 'viktor', text: 'Reprovado api.js:42' }),
    () => cb.onMessage({ thread: 'caio', sender: 'employee', body: 'Terminei o endpoint, Eloá!' }), () => set('theo', { status: 'working' }), () => { S.leaves = []; emit('leaves'); set('icaro', { status: 'working' }); }, () => set('luna', { status: 'working', mood: moods[(Math.random() * 5) | 0] }), () => set('gabi', { status: 'working' }), () => set('beto', { status: 'working', mood: 'focused' })];
  let i = 0; const h = setInterval(() => steps[i++ % steps.length](), 7000);
  addEventListener('keydown', (ev) => { if (/input|textarea|select/i.test(ev.target.tagName)) return; if (ev.key === 'p' || ev.key === 'P') { demoCeo = !demoCeo; S.ceo = demoCeo; cb.onCeo(demoCeo); } if (ev.key === 'l' || ev.key === 'L') set('maya', { status: 'left' }); if (ev.key === 'a' || ev.key === 'A') set('maya', { status: 'arriving' }); });
  let demoCeo = true; return () => { clearInterval(h); clearInterval(qh); };
}

export async function startLive(cfg, cb, ui) {
  S.demo = false;
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.45.4');
  const sb = createClient(cfg.supabaseUrl, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  let { data: { session } } = await sb.auth.getSession();
  while (!session) { const { email, password } = await ui.login(); const r = await sb.auth.signInWithPassword({ email, password }); if (r.error) ui.loginError(r.error.message); else session = r.data.session; }
  S.sb = sb; ui.loginDone(); api('settings').then((r) => { S.settings = r; }).catch(() => {});
  const { data: emps, error } = await sb.from('employees').select('*').eq('active', true).order('sort'); if (error) throw error;
  let list = emps; cb.onEmployees(list, true);
  const refreshProps = async () => { const { data } = await sb.from('proposals').select('*').in('status', ['pending', 'explained']); S.proposals = data || []; cb.onProposal(S.proposals); emit('proposals'); };
  const refreshLeaves = async () => { const { data } = await sb.from('leave_requests').select('*').eq('status', 'pending'); S.leaves = data || []; emit('leaves'); };
  refreshLeaves(); loadQuota(); setInterval(loadQuota, 30000);
  sb.from('activity_log').select('*').order('id', { ascending: false }).limit(60).then(({ data }) => { S.log = data || []; emit('log'); });
  sb.from('messages').select('thread').eq('sender', 'employee').eq('read', false).then(({ data }) => { for (const m of data || []) S.unread[m.thread] = (S.unread[m.thread] || 0) + 1; emit('unread'); });
  refreshProps();
  const ch = sb.channel('office-db');
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'employees' }, (p) => {
    if (p.eventType === 'UPDATE') { const prev = list.find((e) => e.id === p.new.id); list = list.map((e) => (e.id === p.new.id ? p.new : e)); if (p.new.active === false) { list = list.filter((e) => e.active !== false); cb.onEmployees(list, false); } else cb.onEmployee(p.new, prev?.status); }
    else { sb.from('employees').select('*').eq('active', true).order('sort').then(({ data }) => { list = data; cb.onEmployees(list, false); }); }
  });
  ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'board_events' }, (p) => cb.onBoard(p.new));
  ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => cb.onMessage(p.new));
  ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_log' }, (p) => { S.log.unshift(p.new); emit('log'); cb.onLog?.(p.new); });
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'leave_requests' }, refreshLeaves);
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'quota_daily' }, () => loadQuota());
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'proposals' }, refreshProps);
  ch.subscribe();
  // presença da Eloá (Supabase Presence + batimento para o backend)
  const pres = sb.channel('office-presence', { config: { presence: { key: 'ceo' } } }); pres.subscribe(async (s) => { if (s === 'SUBSCRIBED') await pres.track({ role: 'ceo', at: Date.now() }); });
  const beat = async (online) => { const { data: { session: s } } = await sb.auth.getSession(); if (!s) return; fetch('/api/presence', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', authorization: `Bearer ${s.access_token}` }, body: JSON.stringify({ online }) }).catch(() => {}); };
  const rot = () => { if (!document.hidden) api('cron', { query: { job: 'tick' } }).catch(() => {}); }; setTimeout(rot, 4000); setInterval(rot, 300000);   // plano gratuito: o site aberto também "bate o ponto" da equipe
  const sync = () => { const on = !document.hidden; cb.onCeo(on); beat(on); };
  sync(); setInterval(() => { if (!document.hidden) beat(true); }, 30000); document.addEventListener('visibilitychange', sync); addEventListener('pagehide', () => beat(false));
}
