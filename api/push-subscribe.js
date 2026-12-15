import { handle, bad } from '../lib/http.js';
import { sb, must } from '../lib/supabase.js';
export default handle(async (req) => {
  const s = req.body?.subscription; if (req.method !== 'POST' || !s?.endpoint) throw bad('subscription inválida');
  await must(sb().from('push_subscriptions').upsert({ endpoint: s.endpoint, subscription: s }));
});
