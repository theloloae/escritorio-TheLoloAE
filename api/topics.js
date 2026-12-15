import { handle, bad } from '../lib/http.js';
import { sb, must } from '../lib/supabase.js';
// GET ?employees=a,b → assuntos pendentes | PATCH {id, status:'agenda'|'pending'} | DELETE ?id= (exclui definitivamente)
export default handle(async (req) => {
  if (req.method === 'GET') {
    let q = sb().from('pending_topics').select('*').neq('status', 'deleted').order('created_at');
    if (req.query.employees) q = q.in('employee_id', req.query.employees.split(','));
    return must(q);
  }
  if (req.method === 'PATCH') { const { id, status } = req.body || {}; if (!['agenda', 'pending'].includes(status)) throw bad('status inválido'); await must(sb().from('pending_topics').update({ status }).eq('id', id)); return; }
  if (req.method === 'DELETE') { await must(sb().from('pending_topics').delete().eq('id', req.query.id)); return; }
  throw bad('método não permitido', 405);
});
