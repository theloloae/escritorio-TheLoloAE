import { createHmac, timingSafeEqual } from 'node:crypto';
const E = () => process.env;
export const waConfigured = () => !!(E().WHATSAPP_TOKEN && E().WHATSAPP_PHONE_ID && E().CEO_WHATSAPP_NUMBER);
// Texto livre só chega dentro da janela de 24h após a última mensagem da Eloá (regra da Meta).
export async function sendWhatsApp(text) {
  if (!waConfigured()) return { sent: false, reason: 'WhatsApp não configurado' };
  const r = await fetch(`https://graph.facebook.com/v21.0/${E().WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${E().WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: E().CEO_WHATSAPP_NUMBER.replace(/\D/g, ''), type: 'text', text: { body: text.slice(0, 4000) } }) });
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
