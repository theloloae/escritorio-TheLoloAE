import { sb, must } from './supabase.js';
import { generate, persona } from './gemini.js';
import { dayRows, remaining } from './budget.js';
import { addEvent, setStatus } from './board.js';
import { nowParts } from './time.js';
import { parseJson } from './pure.js';

const BASE = [['task_status', 'Como está a tarefa atual?'], ['quota_left', 'Quanto sobrou da sua cota?'], ['coffee', 'Pode fazer uma pausa pro café ☕'], ['prioritize', 'Priorize essa entrega agora']];
const EXTRA = { viktor: [['pending_reviews', 'Quantas revisões na fila?']], helena: [['standup', 'Resumo da Daily de hoje']], icaro: [['quota_report', 'Relatório de cotas da equipe']] };
export const quickList = (id) => [...BASE, ...(EXTRA[id] || [])].map(([key, label]) => ({ key, label }));

export async function quickReply(e, key) {
  const date = nowParts().date; const rows = await dayRows(date);
  switch (key) {
    case 'task_status': {
      const [t] = await must(sb().from('tasks').select('title,steps,current_step,status').eq('employee_id', e.id).in('status', ['todo', 'doing', 'in_review']).order('priority', { ascending: false }).limit(1));
      return t ? `${t.title} — ${t.status === 'in_review' ? 'aguardando QA' : `passo ${t.current_step + 1}/${Math.max(1, t.steps.length)}`}${e.current_file ? ` (${e.current_file})` : ''}` : 'Sem tarefas abertas agora.';
    }
    case 'quota_left': { const r = rows[e.id]; return r ? `${remaining(r).toLocaleString('pt-BR')} tokens restantes (${Math.round((remaining(r) / Math.max(1, r.allocated + r.borrowed_in + r.extra_grant)) * 100)}%).` : 'Sem cota hoje.'; }
    case 'coffee': await setStatus(e.id, { status: 'coffee', break_until: new Date(Date.now() + 15 * 60000).toISOString() }); return 'Indo tomar um café ☕ (15 min).';
    case 'prioritize': {
      const [t] = await must(sb().from('tasks').select('id,title,priority').eq('employee_id', e.id).in('status', ['todo', 'doing']).order('priority', { ascending: false }).limit(1));
      if (!t) return 'Não tenho tarefa na fila para priorizar.';
      const [m] = await must(sb().from('tasks').select('priority').order('priority', { ascending: false }).limit(1));
      await must(sb().from('tasks').update({ priority: (m?.priority || 0) + 1 }).eq('id', t.id)); await addEvent('directive', e.id, `Eloá priorizou: ${t.title}`);
      return `Priorizado: ${t.title}`;
    }
    case 'pending_reviews': { const { count } = await sb().from('work_items').select('id', { count: 'exact', head: true }).eq('status', 'awaiting_qa'); return `${count || 0} item(ns) aguardando revisão.`; }
    case 'standup': { const { data } = await sb().from('standups').select('summary').eq('date', date).maybeSingle(); return data?.summary || 'A Daily de hoje ainda não aconteceu.'; }
    case 'quota_report': return Object.entries(rows).filter(([k]) => !k.startsWith('ceo')).map(([k, r]) => `${k}: ${remaining(r)}`).join(' | ');
    default: return 'Não entendi esse atalho.';
  }
}
const save = (thread, sender, body, channel, kind) => must(sb().from('messages').insert({ thread, sender, body, channel, kind, read: sender === 'ceo' }));

// Mensagem livre da Eloá: usa o modelo do funcionário, consome a reserva de 8% e vira tarefa na caderneta.
export async function ceoMessage(employeeId, text, channel = 'internal') {
  const [e] = await must(sb().from('employees').select('*').eq('id', employeeId).eq('active', true));
  if (!e) throw Object.assign(new Error('funcionário não encontrado'), { status: 404 });
  await save(employeeId, 'ceo', text, channel, 'custom');
  const canAssign = employeeId === 'helena';
  const sys = persona(e, 'A CEO Eloá falou com você. Responda em até 2 frases curtas, na sua personalidade. Se for ordem de trabalho, crie tarefas. ' +
    `Responda JSON: {"reply":string,"tasks":[{"title":string,"steps":[string],"files":[string]${canAssign ? ',"assignee":"id do funcionário"' : ''}}]}`);
  let reply, tasks = [];
  try {
    const { text: out } = await generate({ employee: e, system: sys, user: text, bucket: 'ceo_direct', maxOut: 500, json: true });
    const j = parseJson(out) || { reply: out.slice(0, 300) }; reply = j.reply || '👍'; tasks = Array.isArray(j.tasks) ? j.tasks : [];
  } catch (err) { if (!err.quota) throw err; reply = 'Minha cota (reserva da CEO) acabou por hoje. Retomo amanhã!'; }
  if (tasks.length) {
    const ok = canAssign ? new Set((await must(sb().from('employees').select('id').eq('active', true))).map((x) => x.id)) : new Set([employeeId]);
    await must(sb().from('tasks').insert(tasks.slice(0, 5).map((t) => ({
      employee_id: ok.has(t.assignee) ? t.assignee : employeeId, title: String(t.title).slice(0, 200), steps: (t.steps || []).slice(0, 8),
      target_files: (t.files || []).slice(0, 3), source: 'ceo', priority: 10 }))));
    await addEvent('directive', employeeId, `Ordem da Eloá: ${tasks.map((t) => t.title).join('; ').slice(0, 120)}`);
  }
  await save(employeeId, 'employee', reply, channel, 'custom');
  await setStatus(employeeId, { mood: 'attentive', mood_reason: 'Recebi uma solicitação direta da Eloá.' });
  return { reply, tasks_created: tasks.length };
}
export async function ceoQuick(employeeId, key) {
  const [e] = await must(sb().from('employees').select('*').eq('id', employeeId));
  if (!e) throw Object.assign(new Error('funcionário não encontrado'), { status: 404 });
  const label = quickList(employeeId).find((q) => q.key === key)?.label || key;
  const reply = await quickReply(e, key);
  await save(employeeId, 'ceo', label, 'internal', 'quick'); await save(employeeId, 'employee', reply, 'internal', 'quick');
  return { reply };
}
