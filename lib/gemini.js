import { MODELS, MIN_TOKENS } from './config.js';
import { sb, must } from './supabase.js';
import { dayRows, recordUsage, remaining } from './budget.js';
import { nowParts } from './time.js';

export class QuotaError extends Error { constructor(m = 'cota esgotada') { super(m); this.quota = true; } }
export const persona = (e, extra = '') =>
  `Você é ${e.name}, ${e.role}. Personalidade: ${e.personality}. Função exata: ${e.function_desc}\n` +
  `REGRAS: execute só a sua função; zero saudações e zero enrolação; responda só com código limpo, diffs ou tópicos curtos; supervisores citam apenas a linha exata do ajuste; português do Brasil. ${extra}`;

// bucket: 'team' (cota do funcionário) | 'ceo_direct' | 'ceo_meeting' (reserva da CEO)
export async function generate({ employee, system, user, bucket = 'team', maxOut = 800, json = false }) {
  const date = nowParts().date;
  const rows = await dayRows(date);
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
    generationConfig: { maxOutputTokens: Math.min(maxOut, room), temperature: 0.4, ...(json ? { responseMimeType: 'application/json' } : {}),
      thinkingConfig: { thinkingBudget: employee.model === 'pro' ? 128 : 0 } },
  };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${j.error?.message || 'erro'}`);
  const tokens = j.usageMetadata?.totalTokenCount ?? promptEst + 200;
  await recordUsage(date, employee.id, bucket, model, tokens);
  return { text: j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '', tokens };
}
