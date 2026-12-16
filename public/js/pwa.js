// Registro do service worker + inscrição em notificações push (VAPID)
import { S, api } from './store.js';
const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
export async function initPWA(vapid) {
  if (!('serviceWorker' in navigator) || location.hostname === 'localhost' && !location.search.includes('sw')) return;
  try { const reg = await navigator.serviceWorker.register('/sw.js'); if (!vapid || !('PushManager' in window) || S.demo) return;
    window.enablePush = async () => { if (await Notification.requestPermission() !== 'granted') return false;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(vapid) })); await api('push-subscribe', { method: 'POST', body: { subscription: sub.toJSON() } }); return true; };
    if (Notification.permission === 'granted') window.enablePush().catch(() => {});
  } catch (e) { console.warn('PWA:', e.message); }
}
