import { sb, must, getSetting } from './supabase.js';
import { DEFAULT_BUDGET } from './config.js';
import { allocateTokens, ceoReserve, remaining } from './pure.js';
import { floorHour } from './time.js';

export const getBudget = async () => Number((await getSetting('daily_budget')) ?? DEFAULT_BUDGET);
export const activeEmployees = () => must(sb().from('employees').select('*').eq('active', true).order('sort'));

// Cria (ou rebalanceia, se o elenco/orçamento mudou) as linhas de cota do dia. Idempotente.
export async function ensureDay(date) {
  const [emps, budget, existing] = await Promise.all([activeEmployees(), getBudget(), must(sb().from('quota_daily').select('employee_id').eq('date', date))]);
  const alloc = { ...allocateTokens(emps, budget), ...ceoReserve(budget) };
  const have = new Set(existing.map((r) => r.employee_id));
  const fresh = Object.entries(alloc).filter(([id]) => !have.has(id)).map(([employee_id, allocated]) => ({ date, employee_id, allocated }));
  if (fresh.length) await must(sb().from('quota_daily').insert(fresh));
  await Promise.all(Object.entries(alloc).filter(([id]) => have.has(id)).map(([id, a]) => sb().from('quota_daily').update({ allocated: a }).eq('date', date).eq('employee_id', id)));
}
export async function dayRows(date) {
  const rows = await must(sb().from('quota_daily').select('*').eq('date', date));
  return Object.fromEntries(rows.map((r) => [r.employee_id, r]));
}
export async function usedThisHour(employeeId) {
  const rows = await must(sb().from('token_usage').select('tokens').eq('employee_id', employeeId).gte('created_at', floorHour().toISOString()));
  return rows.reduce((s, r) => s + r.tokens, 0);
}
export const recordUsage = async (date, employeeId, bucket, model, tokens) => {
  // As duas escritas são independentes (tabela de histórico x saldo da cota): rodam em paralelo.
  await Promise.all([
    must(sb().from('token_usage').insert({ employee_id: employeeId, bucket, model, tokens })),
    must(sb().rpc('add_usage', { p_date: date, p_emp: bucket === 'team' ? employeeId : bucket, p_tokens: tokens })),
  ]);
};
export const transfer = (date, from, to, amount) => must(sb().rpc('transfer_tokens', { p_date: date, p_from: from, p_to: to, p_amount: amount }));
export { remaining };
