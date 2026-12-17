import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSetting } from './supabase.js';
const E = () => process.env;
export const ceoNumber = async () => String((await getSetting('ceo_whatsapp')) || E().CEO_WHATSAPP_NUMBER || '').replace(/\D/g, '');
export async function waStatus() {
  const number = await ceoNumber();
  return { configured: !!(E().WHATSAPP_TOKEN && E().WHATSAPP_PHONE_ID && number), has_token: !!E().WHATSAPP_TOKEN, has_phone_id: !!E().WHATSAPP_PHONE_ID, has_verify_token: !!E().WHATSAPP_VERIFY_TOKEN, number_tail: number ? `***${number.slice(-4)}` : null };
}
// Texto livre só chega dentro da janela de 24h após a última mensagem da Eloá (regra da Meta).
async function sendMeta(text) {
  const to = await ceoNumber();
  if (!(E().WHATSAPP_TOKEN && E().WHATSAPP_PHONE_ID && to)) return { sent: false, reason: 'WhatsApp não configurado' };
  const r = await fetch(`https://graph.facebook.com/v21.0/${E().WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${E().WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text.slice(0, 4000) } }) });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { sent: true } : { sent: false, reason: j.error?.message || `HTTP ${r.status}` };
}
export function validSignature(raw, header) {
  const s = E().WHATSAPP_APP_SECRET; if (!s) return true;
  const exp = 'sha256=' + createHmac('sha256', s).update(raw).digest('hex');
  return !!header && header.length === exp.length && timingSafeEqual(Buffer.from(header), Buffer.from(exp));
}
export function extractTexts(payload) {
  const out = [];
  for (const en of payload?.entry || []) for (const ch of en.changes || [])
    for (const m of ch.value?.messages || []) if (m.type === 'text') out.push({ id: m.id, from: m.from, text: m.text.body });
  return out;
}

// Provedor 1 (preferido agora): Evolution API, conectada por QR code. Variáveis: EVOLUTION_URL, EVOLUTION_API_KEY, EVOLUTION_INSTANCE
// Provedor 2: WhatsApp Cloud API (Meta), usada só se a Evolution não estiver configurada.
export async function sendWhatsApp(text) {
  const env = process.env;
  if (env.EVOLUTION_URL && env.EVOLUTION_API_KEY && env.EVOLUTION_INSTANCE) {
    const to = await ceoNumber(); if (!to) return { skipped: 'sem número da Eloá' };
    const r = await fetch(`${env.EVOLUTION_URL.replace(/\/$/, '')}/message/sendText/${encodeURIComponent(env.EVOLUTION_INSTANCE)}`, { method: 'POST', headers: { apikey: env.EVOLUTION_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ number: to, text }) });
    if (!r.ok) throw new Error('Evolution API respondeu ' + r.status);
    return { provider: 'evolution' };
  }
  return sendMeta(text);
}
