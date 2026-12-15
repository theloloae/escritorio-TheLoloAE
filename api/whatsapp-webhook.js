import { waitUntil } from '@vercel/functions';
import { sb, must } from '../lib/supabase.js';
import { ceoMessage } from '../lib/chat.js';
import { sendWhatsApp, validSignature, extractTexts } from '../lib/whatsapp.js';
export const config = { api: { bodyParser: false } };
const raw = async (req) => { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c).toString('utf8'); };

export default async function handler(req, res) {
  if (req.method === 'GET') {   // verificação do webhook (Meta)
    const { 'hub.mode': m, 'hub.verify_token': t, 'hub.challenge': c } = req.query;
    return m === 'subscribe' && t && t === process.env.WHATSAPP_VERIFY_TOKEN ? res.status(200).send(c) : res.status(403).end();
  }
  if (req.method !== 'POST') return res.status(405).end();
  const body = await raw(req);
  if (!validSignature(body, req.headers['x-hub-signature-256'])) return res.status(401).end();
  let payload; try { payload = JSON.parse(body); } catch { return res.status(400).end(); }
  res.status(200).end('ok');   // responde rápido; processa em segundo plano
  waitUntil((async () => {
    for (const m of extractTexts(payload)) {
      if (m.from.replace(/\D/g, '') !== (process.env.CEO_WHATSAPP_NUMBER || '').replace(/\D/g, '')) continue;  // só a Eloá
      const { error } = await sb().from('processed_wa_messages').insert({ id: m.id });
      if (error) continue;  // duplicado (a Meta reenvia)
      try { const { reply, tasks_created } = await ceoMessage('helena', m.text, 'whatsapp'); await sendWhatsApp(tasks_created ? `${reply}\n✅ ${tasks_created} tarefa(s) criada(s)` : reply); }
      catch (e) { console.error(e); await sendWhatsApp('Tive um problema ao processar sua ordem. Tente de novo em instantes.'); }
    }
  })());
}
