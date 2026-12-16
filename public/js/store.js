// Estado compartilhado da interface + cliente de API (com fixtures no modo demonstração)
export const S = { emps: [], quota: {}, budget: 180000, leaves: [], proposals: [], topics: [], log: [], unread: {}, ceo: true, meeting: null, demo: false, sb: null, settings: null };
const hs = {};
export const on = (e, f) => (hs[e] ??= []).push(f);
export const emit = (e, d) => (hs[e] || []).forEach((f) => f(d));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const MOOD = { happy: 'Feliz', focused: 'Neutro', attentive: 'Neutro', tired: 'Cansado', frustrated: 'Frustrado' };
export const STATUS = { offline: 'offline', arriving: 'chegando', working: 'trabalhando', reviewing: 'revisando', idle: 'ocioso', coffee: 'no café', lounge: 'no lounge', lounge_studying: 'estudando no lounge', waiting_leftovers: 'aguardando sobras', requesting_leave: 'pediu para sair', meeting: 'em reunião', left: 'foi embora' };
export const first = (e) => String(e?.name || '').split(' ')[0];
export const empById = (id) => S.emps.find((e) => e.id === id);
export const left = (r) => (r ? r.allocated + r.extra_grant + r.borrowed_in - r.lent_out - r.used : 0);

export async function api(path, { method = 'GET', body, query } = {}) {
  if (S.demo) return demoApi(path, method, body, query);
  const h = { 'content-type': 'application/json' };
  if (S.sb) { const { data: { session } } = await S.sb.auth.getSession(); if (session) h.authorization = 'Bearer ' + session.access_token; }
  const r = await fetch('/api/' + path + (query ? '?' + new URLSearchParams(query) : ''), { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'erro ' + r.status); return j;
}

// ---------- modo demonstração ----------
const QUICK = [['task_status', 'Como está sua tarefa?'], ['need_help', 'Precisa de ajuda?'], ['eta', 'Quando termina?']];
const hist = {};
function demoApi(path, method, body, query) {
  const ok = Promise.resolve({ ok: true });
  switch (path) {
    case 'settings': return Promise.resolve(method === 'GET' ? { daily_budget: 180000, github: { owner: 'eloa', repo: 'projeto-demo', main_branch: 'main' }, has_pat: false, whatsapp: { configured: false, number_tail: '' }, webhook_path: '/api/whatsapp-webhook', whiteboard: { repo: 'eloa/projeto-demo', summary: 'Daily: Helena distribuiu 4 tarefas; Viktor revisa o login; Luna entrega o novo layout.', tasks: ['Finalizar login', 'Revisar API de pagamentos', 'Novo layout da home'] } } : { ok: true });
    case 'github': return Promise.resolve(body?.action === 'list_repos' ? [{ owner: 'eloa', repo: 'projeto-demo', default_branch: 'main' }, { owner: 'eloa', repo: 'site-loja', default_branch: 'main' }] : body?.action === 'branches' ? ['main', 'dev'] : { ok: true });
    case 'hr': return method === 'GET' ? Promise.resolve(S.emps) : ok;
    case 'topics': return method === 'GET' ? Promise.resolve(S.topics) : ok;
    case 'decisions': if (method === 'GET') return Promise.resolve({ leaves: S.leaves, proposals: S.proposals }); if (body?.decision === 'explain') return Promise.resolve({ explanation: 'É uma forma de acelerar o site usando cache no navegador. Reduz o tempo de carregamento pela metade. Custa pouco para implementar.' }); return ok;
    case 'meeting': if (body?.action === 'start') { S.meeting = { participants: body.participants, agenda: body.agenda }; return Promise.resolve({ participants: body.participants, topics: [], agenda: body.agenda }); }
      if (body?.action === 'say') { const p = S.meeting?.participants || []; return Promise.resolve({ replies: [{ employee_id: p.includes('helena') ? 'helena' : p[0], text: 'Entendido, Eloá. Vou transformar isso em tarefa e já distribuo hoje.' }], silent: p.filter((x) => x !== 'helena') }); }
      if (body?.action === 'end') { S.meeting = null; return Promise.resolve({ summary: 'Reunião encerrada. 2 tarefas criadas.', tasks: [] }); } return Promise.resolve({ active: !!S.meeting });
    case 'internal-chat': {
      const id = query?.employee_id || body?.employee_id; hist[id] ||= [];
      if (method === 'GET') return Promise.resolve({ quick: QUICK.map(([key, label]) => ({ key, label })), history: hist[id] });
      const label = body.text || QUICK.find((q) => q[0] === body.key)?.[1] || ''; const reply = body.key ? 'Estou no meio da tarefa, sem bloqueios. Termino hoje ainda.' : 'Anotado, Eloá! Já ajusto o plano.';
      hist[id].push({ sender: 'ceo', body: label }, { sender: 'employee', body: reply }); return Promise.resolve({ reply });
    }
    case 'whatsapp-test': return Promise.resolve({ ok: true });
    default: return ok;
  }
}
