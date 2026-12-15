import { handle, bad } from '../lib/http.js';
import { sb, must } from '../lib/supabase.js';
import { decideLeave } from '../lib/office.js';
import { generate, persona } from '../lib/gemini.js';
import { addEvent, setStatus } from '../lib/board.js';
// GET → pedidos de saída pendentes + propostas pendentes
// POST {type:'leave', id, decision:'accept'|'deny'|'borrow'}
// POST {type:'proposal', id, decision:'explain'|'authorize'|'postpone'|'refuse'}
export default handle(async (req) => {
  if (req.method === 'GET') return {
    leaves: await must(sb().from('leave_requests').select('*').in('status', ['pending'])),
    proposals: await must(sb().from('proposals').select('*').in('status', ['pending', 'explained']).order('created_at')) };
  if (req.method !== 'POST') throw bad('método não permitido', 405);
  const { type, id, decision } = req.body || {};
  if (type === 'leave') return decideLeave(id, decision);
  if (type !== 'proposal') throw bad('type inválido');
  const [p] = await must(sb().from('proposals').select('*').eq('id', id)); if (!p) throw bad('proposta não encontrada', 404);
  const [e] = await must(sb().from('employees').select('*').eq('id', p.employee_id));
  const now = new Date().toISOString();
  if (decision === 'explain') {   // ≤3 frases, custo na reserva de 8% da CEO
    const { text } = await generate({ employee: e, bucket: 'ceo_direct', maxOut: 250, system: persona(e, 'Explique a ideia de forma didática em NO MÁXIMO 3 frases simples.'), user: `${p.title}\n${p.summary}\n${p.url}` });
    await must(sb().from('proposals').update({ status: 'explained', explanation: text }).eq('id', id)); return { explanation: text };
  }
  if (decision === 'authorize') {
    await must(sb().from('tasks').insert({ employee_id: p.employee_id, title: `Ideia aprovada: ${p.title}`.slice(0, 200), steps: [p.summary || ''], source: 'proposal', priority: 20 }));
    await setStatus(p.employee_id, { mood: 'happy', mood_reason: 'A Eloá autorizou minha ideia!' }); await addEvent('directive', p.employee_id, `Eloá autorizou: ${p.title}`.slice(0, 120));
  } else if (decision === 'postpone') {   // bloqueia execução autônoma; só volta numa reunião
    await must(sb().from('pending_topics').insert({ employee_id: p.employee_id, title: p.title, body: p.summary, url: p.url, origin_proposal: id }));
  } else if (decision !== 'refuse') throw bad('decision inválida');
  await must(sb().from('proposals').update({ status: { authorize: 'authorized', postpone: 'postponed', refuse: 'refused' }[decision], decided_at: now }).eq('id', id));
  return { ok: true };
});
