import { createClient } from '@supabase/supabase-js';
let _c;
export const sb = () => (_c ||= createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }));
export async function must(q) { const { data, error } = await q; if (error) throw new Error(error.message); return data; }
export async function getSetting(key, def = null) {
  const { data } = await sb().from('settings').select('value').eq('key', key).maybeSingle();
  return data?.value ?? def;
}
export const setSetting = (key, value) => must(sb().from('settings').upsert({ key, value }));
export async function bumpDaily(name, date) {
  const key = `daily:${name}:${date}`; const n = (await getSetting(key, 0)) + 1; await setSetting(key, n); return n;
}
export const getDaily = (name, date) => getSetting(`daily:${name}:${date}`, 0);
