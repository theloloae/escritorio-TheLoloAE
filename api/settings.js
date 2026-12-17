import { handle, bad } from '../lib/http.js';
import { getSetting, setSetting } from '../lib/supabase.js';
import { ensureDay, getBudget } from '../lib/budget.js';
import { nowParts } from '../lib/time.js';
import { config } from '../lib/github.js';
import { waStatus, sendWhatsApp } from '../lib/whatsapp.js';
import { addEvent } from '../lib/board.js';
// GET → configuração (nunca devolve segredos) | PUT {daily_budget?, github?, github_pat?, ceo_whatsapp?, directive?}
export default handle(async (req) => {
  if (req.method === 'GET') return { daily_budget: await getBudget(), github: await config(), has_pat: !!(process.env.GITHUB_PAT || (await getSetting('github_pat'))), whatsapp: await waStatus(), webhook_path: '/api/whatsapp-webhook', whiteboard: await getSetting('whiteboard', null) };
  if (req.method === 'POST' && req.body?.action === 'whatsapp_test') return sendWhatsApp(req.body.text || '✅ Helena aqui: teste de conexão do escritório funcionando!');
  if (req.method !== 'PUT') throw bad('método não permitido', 405);
  const { daily_budget, github, github_pat, ceo_whatsapp, directive } = req.body || {};
  if (daily_budget !== undefined) { if (!(daily_budget >= 10000)) throw bad('orçamento mínimo: 10000'); await setSetting('daily_budget', Math.floor(daily_budget)); await ensureDay(nowParts().date); }
  if (github) await setSetting('github', { ...(await getSetting('github', {})), ...github });
  if (github_pat) await setSetting('github_pat', github_pat);
  if (ceo_whatsapp !== undefined) await setSetting('ceo_whatsapp', String(ceo_whatsapp).replace(/\D/g, ''));
  if (directive?.trim()) await addEvent('directive', null, `Diretriz da Eloá: ${directive.trim().slice(0, 160)}`);
});
