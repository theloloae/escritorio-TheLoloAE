import { TZ, SCHEDULE as S } from './config.js';
export function nowParts(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, minute: +p.minute, minutes: +p.hour * 60 + +p.minute };
}
export function phase(m) {
  if (m < S.arrival) return 'before';
  if (m < S.open) return 'arrival';
  if (m < S.close) return 'work';
  if (m < S.hardEnd) return 'overtime';
  return 'closed';
}
export const hoursLeft = (m, end = S.budgetEnd) => Math.max(1, Math.ceil((end - m) / 60));
// America/Sao_Paulo tem offset inteiro (sem DST desde 2019): piso da hora UTC == piso da hora local.
export const floorHour = (d = new Date()) => new Date(Math.floor(d.getTime() / 3600000) * 3600000);
export const nextHour = (d = new Date()) => new Date(floorHour(d).getTime() + 3600000);
