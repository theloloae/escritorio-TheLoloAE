import { handle, bad } from '../lib/http.js';
import { heartbeat } from '../lib/presence.js';
import { sb, must } from '../lib/supabase.js';
// POST {online:boolean} a cada ~30s enquanto o site estiver aberto | POST {subscription} registra Web Push
export default handle(async (req) => {
  if (req.method !== 'POST') throw bad('método não permitido', 405);
  const s = req.body?.subscription; if (s) { if (!s.endpoint) throw bad('subscription inválida'); await must(sb().from('push_subscriptions').upsert({ endpoint: s.endpoint, subscription: s })); return; }
  await heartbeat(req.body?.online !== false);
});
