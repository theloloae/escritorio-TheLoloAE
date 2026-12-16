import { handle } from '../lib/http.js';
// Valores públicos (chave anon) para o front-end se conectar ao Supabase Realtime
export default handle(() => ({ supabaseUrl: process.env.SUPABASE_URL || null, anonKey: process.env.SUPABASE_ANON_KEY || null, vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null }), 'none');
