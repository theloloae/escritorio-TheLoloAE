import { handle, bad } from '../lib/http.js';
import { sb, must } from '../lib/supabase.js';
import { ensureDay, dayRows } from '../lib/budget.js';
import { nowParts } from '../lib/time.js';
const FIELDS = ['name', 'role', 'room', 'priority', 'model', 'personality', 'function_desc', 'car', 'proactive', 'proposes_ideas', 'traits', 'sprite'];
const pick = (o) => Object.fromEntries(FIELDS.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
// GET lista | POST contrata | PATCH {id,...} edita | POST {action:'grant_extra', id, tokens} | DELETE ?id= demite
export default handle(async (req) => {
  const date = nowParts().date;
  if (req.method === 'GET') return must(sb().from('employees').select('*').eq('active', true).order('sort'));
  if (req.method === 'POST' && req.body?.action === 'grant_extra') {   // verba extra liberada pela CEO (fora da cota do dia)
    const { id, tokens } = req.body; if (!(tokens > 0)) throw bad('tokens inválido');
    const r = (await dayRows(date))[id]; if (!r) throw bad('sem cota hoje para este funcionário', 404);
    await must(sb().from('quota_daily').update({ extra_grant: r.extra_grant + Math.floor(tokens) }).eq('date', date).eq('employee_id', id)); return;
  }
  if (req.method === 'POST') {
    const b = req.body || {}; if (!b.name || !b.role || !b.priority || !b.model) throw bad('name, role, priority e model são obrigatórios');
    const id = String(b.id || b.name).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 20);
    const [max] = await must(sb().from('employees').select('sort').order('sort', { ascending: false }).limit(1));
    await must(sb().from('employees').insert({ id, room: 'big', personality: '', function_desc: b.role, ...pick(b), sort: (max?.sort || 0) + 1 }));
    await ensureDay(date); return { id };   // rebalanceia as cotas do dia
  }
  if (req.method === 'PATCH') { await must(sb().from('employees').update(pick(req.body)).eq('id', req.body.id)); await ensureDay(date); return; }
  if (req.method === 'DELETE') {
    await must(sb().from('employees').update({ active: false, status: 'left' }).eq('id', req.query.id));
    await must(sb().from('tasks').update({ employee_id: null }).eq('employee_id', req.query.id).in('status', ['todo', 'doing']));  // Helena redistribui
    await ensureDay(date); return;
  }
  throw bad('método não permitido', 405);
});
