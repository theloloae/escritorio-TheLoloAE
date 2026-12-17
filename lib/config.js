export const TZ = 'America/Sao_Paulo';
// minutos desde 00:00 (hora local)
export const SCHEDULE = { arrival: 480, open: 480, standup: 485, budgetEnd: 1070, close: 1080, hardEnd: 1260 };
export const TIER_PCT = { alta: 45, media: 23, baixa: 12 };   // fatias do orçamento total (80%)
export const CEO_PCT = { meeting: 12, direct: 8 };            // reserva intocável (20%)
export const MIN_TOKENS = 300;                                 // abaixo disso = cota zerada
export const MODELS = {
  pro: process.env.GEMINI_MODEL_PRO || 'gemini-3.8-flash',
  flash: process.env.GEMINI_MODEL_FLASH || 'gemini-3.5-flash-lite',
  'flash-lite': process.env.GEMINI_MODEL_FLASH_LITE || 'gemini-3.5-flash-lite',
};
export const DEFAULT_BUDGET = Number(process.env.DAILY_TOKEN_BUDGET || 180000);
