import webpush from 'web-push';
import { sb, must, getSetting, setSetting } from './supabase.js';

// Chaves VAPID: usa as variáveis de ambiente se existirem; senão gera uma vez e guarda em settings.
let _keys = null;
export async function vapidKeys() {
  if (_keys) return _keys;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return (_keys = { pub: process.env.VAPID_PUBLIC_KEY, priv: process.env.VAPID_PRIVATE_KEY, sub: process.env.VAPID_SUBJECT });
  let k = await getSetting('vapid', null);
  if (!k?.pub || !k?.priv) { k = webpush.generateVAPIDKeys(); await setSetting('vapid', k); }
  return (_keys = { pub: k.publicKey || k.pub, priv: k.privateKey || k.priv, sub: process.env.VAPID_SUBJECT });
}
export async function sendPush(title, body, data = {}) {
  const { pub, priv, sub } = await vapidKeys();
  webpush.setVapidDetails(sub || 'mailto:admin@example.com', pub, priv);
  const subs = await must(sb().from('push_subscriptions').select('*'));
  let n = 0;
  await Promise.all(subs.map(async (s) => {
    try { await webpush.sendNotification(s.subscription, JSON.stringify({ title, body, data })); n++; }
    catch (e) { if ([404, 410].includes(e.statusCode)) await sb().from('push_subscriptions').delete().eq('endpoint', s.endpoint); }
  }));
  return n;
}
