import { MODELS, MIN_TOKENS } from './config.js';
import { sb, must } from './supabase.js';
import { dayRows, recordUsage, remaining } from './budget.js';
import { nowParts } from './time.js';

export class QuotaError extends Error { constructor(m = 'cota esgotada') { super(m); this.quota = true; } }
export const persona = (e, extra = '') =>
  `Você é ${e.name}, ${e.role}. Personalidade: ${e.personality}. Função exata: ${e.function_desc}\n` +
  `REGRAS: execute só a sua função; zero saudações e zero enrolação; responda só com código limpo, diffs ou tópicos curtos; supervisores citam apenas a linha exata do ajuste; português do Brasil. ${extra}`;

// bucket: 'team' (cota do funcionário) | 'ceo_direct' | 'ceo_meeting' (reserva da CEO)
// Cache curta (3s) das linhas de cota do dia: numa mesma rodada (tick com vários funcionários em paralelo,
// ou a conversa de café entre dois), evita repetir a mesma consulta ao Supabase várias vezes seguidas.
let _rowsCache = null;
async function cachedDayRows(date) {
  if (_rowsCache?.date === date && Date.now() - _rowsCache.at < 3000) return _rowsCache.rows;
  const rows = await dayRows(date);
  _rowsCache = { date, at: Date.now(), rows };
  return rows;
}
export async function generate({ employee, system, user, bucket = 'team', maxOut = 800, json = false }) {
  const date = nowParts().date;
  const rows = await cachedDayRows(date);
  const row = rows[bucket === 'team' ? employee.id : bucket];
  if (!row) throw new QuotaError('sem linha de cota para hoje');
  const promptEst = Math.ceil((system.length + user.length) / 3);
  const room = remaining(row) - promptEst;
  if (room < MIN_TOKENS / 3) throw new QuotaError();
  const key = process.env.GEMINI_API_KEY; if (!key) throw new Error('GEMINI_API_KEY ausente');
  const model = MODELS[employee.model] || MODELS.flash;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { maxOutputTokens: Math.max(64, Math.min(maxOut, room)), temperature: 0.4, ...(json ? { responseMimeType: 'application/json' } : {}) },
  };
  // Tenta de novo em 503/429/500 (alta demanda do Google, costuma passar em segundos)
  let r, j;
  for (let attempt = 0; attempt < 2; attempt++) {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    j = await r.json();
    if (r.ok || ![429, 500, 503].includes(r.status)) break;
    await new Promise((res) => setTimeout(res, 3000));
  }
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${j.error?.message || 'erro'}`);
  const tokens = j.usageMetadata?.totalTokenCount ?? promptEst + 200;
  await recordUsage(date, employee.id, bucket, model, tokens);
  return { text: j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '', tokens };
}
