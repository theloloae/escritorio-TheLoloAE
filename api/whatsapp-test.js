import { handle, bad } from '../lib/http.js';
import { sendWhatsApp } from '../lib/whatsapp.js';
// POST {text?} → a Helena envia uma mensagem de teste para o WhatsApp da Eloá
export default handle(async (req) => { if (req.method !== 'POST') throw bad('método não permitido', 405); return sendWhatsApp(req.body?.text || '✅ Helena aqui: teste de conexão do escritório funcionando!'); });
