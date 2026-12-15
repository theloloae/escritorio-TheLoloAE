import { sb, must } from './supabase.js';
// Quadro compartilhado (~100 tokens): 1 linha/funcionário + últimas 5 falas/decisões relevantes.
export async function boardText() {
  const [emps, evs] = await Promise.all([
    must(sb().from('employees').select('id,name,status,current_file').eq('active', true).order('sort')),
    must(sb().from('board_events').select('employee_id,text').order('id', { ascending: false }).limit(5)),
  ]);
  const l1 = emps.map((e) => `${e.name.split(' ')[0]}:${e.status}${e.current_file ? '@' + e.current_file.slice(-24) : ''}`).join(' ');
  const l2 = evs.reverse().map((e) => `-${e.employee_id ? e.employee_id + ': ' : ''}${e.text.slice(0, 90)}`).join('\n');
  return `[QUADRO]\n${l1}\n${l2}`;
}
export const addEvent = (kind, employee_id, text) => must(sb().from('board_events').insert({ kind, employee_id, text }));
export const setStatus = (id, p) => must(sb().from('employees').update(p).eq('id', id));  // {status,current_file,mood,mood_reason,break_until}
export const log = (kind, employee_id, title, detail = null, url = null) => must(sb().from('activity_log').insert({ kind, employee_id, title, detail, url }));
