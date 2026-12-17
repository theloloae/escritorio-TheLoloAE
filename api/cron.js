import { handle, bad } from '../lib/http.js';
import { tick, standup, resetDay } from '../lib/office.js';
// Plano gratuito da Vercel: 12 funções no máximo e cron só diário → uma única função de rotina.
// GET/POST /api/cron?job=tick|standup|reset  (Authorization: Bearer CRON_SECRET, ou login da Eloá)
const JOBS = { tick, standup, reset: resetDay };
export default handle(async (req) => { const j = JOBS[req.query.job]; if (!j) throw bad('job inválido'); return j(); }, 'cron');
