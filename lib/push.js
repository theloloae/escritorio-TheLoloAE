import webpush from 'web-push';
import { sb, must } from './supabase.js';
export async function sendPush(title, body, data = {}) {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: sub } = process.env;
  if (!pub || !priv) return 0;
  webpush.setVapidDetails(sub || 'mailto:admin@example.com', pub, priv);
  const subs = await must(sb().from('push_subscriptions').select('*'));
  let n = 0;
  await Promise.all(subs.map(async (s) => {
    try { await webpush.sendNotification(s.subscription, JSON.stringify({ title, body, data })); n++; }
    catch (e) { if ([404, 410].includes(e.statusCode)) await sb().from('push_subscriptions').delete().eq('endpoint', s.endpoint); }
  }));
  return n;
}
