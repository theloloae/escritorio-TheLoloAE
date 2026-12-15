import { handle, bad } from '../lib/http.js';
import { sb, must } from '../lib/supabase.js';
import { quickList, ceoQuick, ceoMessage } from '../lib/chat.js';
// GET ?employee_id=  → histórico + atalhos | POST {employee_id, key} (pronta) ou {employee_id, text} (personalizada)
export default handle(async (req) => {
  if (req.method === 'GET') {
    const id = req.query.employee_id; if (!id) throw bad('employee_id obrigatório');
    const history = await must(sb().from('messages').select('*').eq('thread', id).order('id', { ascending: false }).limit(50));
    await sb().from('messages').update({ read: true }).eq('thread', id).eq('sender', 'employee').eq('read', false);
    return { quick: quickList(id), history: history.reverse() };
  }
  if (req.method !== 'POST') throw bad('método não permitido', 405);
  const { employee_id, key, text } = req.body || {};
  if (!employee_id) throw bad('employee_id obrigatório');
  if (key) return ceoQuick(employee_id, key);
  if (text?.trim()) return ceoMessage(employee_id, text.trim().slice(0, 1500));
  throw bad('envie key ou text');
});
