import { vapidKeys } from '../lib/push.js';
import { handle } from '../lib/http.js';
import { nowParts, phase } from '../lib/time.js';
// GET /api/health → estado | GET /api/health?config=1 → valores públicos para o front-end (chave anon, VAPID pública)
export default handle(async (req) => {
  if (req.query?.config) return { supabaseUrl: process.env.SUPABASE_URL || null, anonKey: process.env.SUPABASE_ANON_KEY || null, vapidPublicKey: (await vapidKeys()).pub };
  const t = nowParts(); return { ok: true, local: `${t.date} ${t.hour}:${String(t.minute).padStart(2, '0')}`, phase: phase(t.minutes) };
}, 'none');
