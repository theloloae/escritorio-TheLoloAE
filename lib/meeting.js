import { sb, must, getSetting, setSetting } from './supabase.js';
import { generate, persona } from './gemini.js';
import { addEvent, setStatus, log } from './board.js';
import { parseJson } from './pure.js';
import * as gh from './github.js';

const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ');
const emps = (ids) => must(sb().from('employees').select('*').eq('active', true).in('id', ids));
export const current = async () => { const m = await getSetting('meeting', null); return m?.participants ? m : null; };

export async function startMeeting({ participants = [], topicIds = [], agenda = '' }) {
  const list = await emps(participants); if (!list.length) throw Object.assign(new Error('escolha ao menos um participante'), { status: 400 });
  const topics = topicIds.length ? await must(sb().from('pending_topics').select('*').in('id', topicIds)) : [];
  for (const e of list) await setStatus(e.id, { status: 'meeting', current_file: null, mood: 'attentive', mood_reason: 'Em reunião com a Eloá.' });
  const m = { participants: list.map((e) => e.id), topics, agenda: agenda || topics.map((t) => t.title).join('; '), log: [], tasks: [], started: new Date().toISOString() };
  await setSetting('meeting', m); await addEvent('decision', 'helena', `Reunião iniciada: ${m.agenda || 'sem pauta'}`.slice(0, 140));
  return { participants: m.participants, topics, agenda: m.agenda };
}
// Só a Helena (se presente) e quem tem relação com o assunto respondem; os demais apenas acenam (0 tokens)
export async function say(text) {
  const m = await current(); if (!m) throw Object.assign(new Error('nenhuma reunião em andamento'), { status: 400 });
  const list = await emps(m.participants), words = new Set(norm(text).split(/\s+/).filter((w) => w.length > 3));
  const score = (e) => norm(`${e.role} ${e.function_desc}`).split(/\s+/).filter((w) => words.has(w)).length;
  const helena = list.find((e) => e.id === 'helena');
  const rs = [...(helena ? [helena] : []), ...list.filter((e) => e.id !== 'helena').map((e) => [e, score(e)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([e]) => e)];
  if (!rs.length && list.length) rs.push(list[0]);
  const replies = [], ctx = m.log.slice(-4).map((l) => `${l.who}: ${l.text}`).join('\n');
  m.log.push({ who: 'Eloá', text });
  for (const e of rs) {
    try {
      const { text: out } = await generate({ employee: e, bucket: 'ceo_meeting', json: true, maxOut: 260,
        system: persona(e, 'Reunião com a CEO Eloá. Responda em até 40 palavras, só sobre a sua área. JSON: {"reply":string,"proposal":string|null (tarefa concreta que você sugere, ou null)}'),
        user: `Pauta: ${m.agenda}\n${ctx}\nEloá: ${text}` });
      const j = parseJson(out) || { reply: out.slice(0, 200) };
      replies.push({ id: e.id, text: j.reply || '👍', proposal: j.proposal || null }); m.log.push({ who: e.name.split(' ')[0], text: j.reply }); if (j.proposal) m.tasks.push({ by: e.id, title: j.proposal });
    } catch (err) { replies.push({ id: e.id, text: err.quota ? 'Minha cota de reunião acabou por hoje.' : 'A IA está sobrecarregada agora, tente de novo em instantes.', proposal: null }); }
  }
  await setSetting('meeting', m);
  return { replies, silent: list.filter((e) => !rs.includes(e)).map((e) => e.id) };
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), ms))]);
// Sempre libera a equipe e fecha a reunião, mesmo se algum passo falhar
async function finish(list, lead, summary, made) {
  for (const e of list) await setStatus(e.id, { status: 'working', mood: 'happy', mood_reason: 'Saí da reunião com o plano claro.' }).catch(() => {});
  const gc = await getSetting('github', {}).catch(() => ({}));
  await setSetting('whiteboard', { repo: gc?.owner && gc?.repo ? `${gc.owner}/${gc.repo}` : null, summary, tasks: made.map((t) => t.title), at: new Date().toISOString() }).catch(() => {});
  await addEvent('decision', lead.id, `Reunião encerrada: ${made.length} tarefa(s) criada(s)`).catch(() => {});
  await setSetting('meeting', { active: false });
  return { summary, tasks: made };
}
export async function endMeeting(closing = '') {
  const m = await current(); if (!m) throw Object.assign(new Error('nenhuma reunião em andamento'), { status: 400 });
  const list = await emps(m.participants), lead = list.find((e) => e.id === 'helena') || list[0];
  let tasks = [], summary = m.agenda;
  try {
    const { text } = await generate({ employee: lead, bucket: 'ceo_meeting', json: true, maxOut: 700,
      system: persona(lead, 'Transforme as decisões APROVADAS da reunião em tarefas. JSON: {"summary":"≤3 linhas","tasks":[{"title":"","assignee":"id do participante","steps":["…"],"files":[]}]}'),
      user: `Participantes: ${list.map((e) => `${e.id}=${e.role}`).join('; ')}\nPauta: ${m.agenda}\nConversa:\n${m.log.map((l) => `${l.who}: ${l.text}`).join('\n')}\nSugestões: ${JSON.stringify(m.tasks)}\nFala final da Eloá: ${closing}` });
    const j = parseJson(text) || {}; tasks = Array.isArray(j.tasks) ? j.tasks : []; summary = j.summary || summary;
  } catch (e) { tasks = []; summary = `${summary} (resumo automático indisponível: ${e.message.slice(0, 80)})`; }
  // Sem tarefas da IA: cria uma tarefa por especialista a partir da pauta e da fala final da CEO
  if (!tasks.length) {
    const base = [m.agenda, closing].filter(Boolean).join(' — ').slice(0, 200) || 'Executar a pauta da reunião';
    const sugg = m.tasks.map((t) => ({ title: t.title, assignee: t.by, steps: [] }));
    tasks = sugg.length ? sugg : list.filter((e) => e.id !== 'helena').map((e) => ({ title: `${base} (${e.role})`, assignee: e.id, steps: closing ? [closing.slice(0, 300)] : [] }));
  }
  const ids = new Set(list.map((e) => e.id)), made = [];
  for (const t of tasks.slice(0, 8)) {
    const assignee = ids.has(t.assignee) ? t.assignee : lead.id;
    const row = { employee_id: assignee, title: String(t.title).slice(0, 200), steps: (t.steps || []).slice(0, 8), target_files: (t.files || []).slice(0, 3), source: 'meeting', priority: 15 };
    let issue = null; try { issue = await withTimeout(gh.configured().then((ok) => ok && gh.createIssue({ title: row.title, body: `Decidido em reunião.\n\n${(row.steps || []).map((s) => `- ${s}`).join('\n')}` })), 6000); } catch { /* issue é opcional */ }
    try { await must(sb().from('tasks').insert(row)); made.push({ ...row, issue }); } catch (e) { console.error('tarefa não salva', e.message); }
  }
  if (m.topics?.length) await must(sb().from('pending_topics').update({ status: 'deleted' }).in('id', m.topics.map((t) => t.id))).catch(() => {});
  return finish(list, lead, summary, made);
}
