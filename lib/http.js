import { timingSafeEqual } from 'node:crypto';
const eq = (a = '', b = '') => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && x.length > 0 && timingSafeEqual(x, y); };
// auth: 'cron' (Bearer CRON_SECRET) | 'ceo' (x-ceo-token) | 'none'
export const handle = (fn, auth = 'ceo') => async (req, res) => {
  try {
    if (auth === 'cron' && !eq(req.headers.authorization, `Bearer ${process.env.CRON_SECRET}`)) return res.status(401).json({ error: 'unauthorized' });
    if (auth === 'ceo' && !eq(req.headers['x-ceo-token'], process.env.CEO_API_TOKEN)) return res.status(401).json({ error: 'unauthorized' });
    const out = await fn(req, res);
    if (!res.headersSent) res.status(200).json(out ?? { ok: true });
  } catch (e) { console.error(e); if (!res.headersSent) res.status(e.status || 500).json({ error: e.message }); }
};
export const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
