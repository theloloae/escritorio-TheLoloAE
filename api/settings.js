import { handle, bad } from '../lib/http.js';
import { getSetting, setSetting } from '../lib/supabase.js';
import { ensureDay, getBudget } from '../lib/budget.js';
import { nowParts } from '../lib/time.js';
import { config } from '../lib/github.js';
import { waConfigured } from '../lib/whatsapp.js';
// GET → configuração (nunca devolve o PAT) | PUT {daily_budget?, github?:{owner,repo,main_branch,dev_branch,work_branch,merge_threshold}, github_pat?}
export default handle(async (req) => {
  if (req.method === 'GET') return { daily_budget: await getBudget(), github: await config(), has_pat: !!(process.env.GITHUB_PAT || (await getSetting('github_pat'))), whatsapp_configured: waConfigured(), webhook_path: '/api/whatsapp-webhook' };
  if (req.method !== 'PUT') throw bad('método não permitido', 405);
  const { daily_budget, github, github_pat } = req.body || {};
  if (daily_budget !== undefined) { if (!(daily_budget >= 10000)) throw bad('orçamento mínimo: 10000'); await setSetting('daily_budget', Math.floor(daily_budget)); await ensureDay(nowParts().date); }
  if (github) await setSetting('github', { ...(await getSetting('github', {})), ...github });
  if (github_pat) await setSetting('github_pat', github_pat);
});
