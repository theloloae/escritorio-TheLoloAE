import { sb, must } from './supabase.js';
export async function isCeoOnline() {
  const { data } = await sb().from('ceo_presence').select('*').eq('id', 1).maybeSingle();
  return !!(data?.online && data.last_seen && Date.now() - new Date(data.last_seen).getTime() < 90_000);
}
export const heartbeat = (online = true) => must(sb().from('ceo_presence').upsert({ id: 1, online, last_seen: new Date().toISOString() }));
