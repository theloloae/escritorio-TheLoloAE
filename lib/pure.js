import { TIER_PCT, CEO_PCT } from './config.js';
export function allocateTokens(employees, budget) {
  const tiers = {};
  for (const e of employees) (tiers[e.priority] ||= []).push(e);
  const out = {};
  for (const [t, list] of Object.entries(tiers))
    for (const e of list) out[e.id] = Math.floor((budget * (TIER_PCT[t] ?? 0)) / 100 / list.length);
  return out;
}
export const ceoReserve = (b) => ({ ceo_meeting: Math.floor((b * CEO_PCT.meeting) / 100), ceo_direct: Math.floor((b * CEO_PCT.direct) / 100) });
export const total = (r) => r.allocated + (r.extra_grant || 0) + (r.borrowed_in || 0) - (r.lent_out || 0);
export const remaining = (r) => total(r) - r.used;
// teto da hora: o que sobra (antes desta hora) fatiado pelas horas restantes
export const hourCap = (r, usedThisHour, hrsLeft) => Math.max(0, Math.floor((total(r) - (r.used - usedThisHour)) / hrsLeft));
// Negociação local (zero tokens) baseada na personalidade e na folga de cada colega
export function negotiateLoan(borrowerId, rows, emps, rng = Math.random) {
  const cands = [];
  for (const e of emps) {
    const r = rows[e.id];
    if (e.id === borrowerId || !r || !e.active || e.status === 'left') continue;
    const slack = remaining(r) / Math.max(1, total(r));
    const th = e.traits?.lends_always ? 0.15 : e.traits?.lend_threshold ?? (e.proactive ? 0.7 : 0.45);
    const amount = Math.floor(remaining(r) * 0.25);
    if (slack >= th && amount >= 200) cands.push({ lenderId: e.id, amount, slack });
  }
  cands.sort((a, b) => b.slack - a.slack);
  return cands.find(() => rng() < 0.85) || null;
}
const SECRET_RES = [
  /AKIA[0-9A-Z]{16}/, /AIza[0-9A-Za-z_-]{35}/, /ghp_[A-Za-z0-9]{36}/, /github_pat_[A-Za-z0-9_]{40,}/,
  /sk-[A-Za-z0-9]{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/,
  /(api[_-]?key|secret|token|password|service_role)\w*\s*[:=]\s*['"][^'"\s]{12,}['"]/i,
];
export function scanSecrets(path, content = '') {
  const f = [];
  if (/(^|\/)\.env(\.(?!example)[\w.-]+)?$/.test(path)) f.push('arquivo .env não pode ser commitado');
  for (const re of SECRET_RES) if (re.test(content)) f.push(`possível segredo exposto (${re.source.slice(0, 24)}…)`);
  return f;
}
export function parseJson(t) {
  try { return JSON.parse(t); } catch { /* tenta extrair bloco */ }
  const m = String(t).match(/\{[\s\S]*\}/);
  try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
}
