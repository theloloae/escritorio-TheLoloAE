import test from 'node:test'; import assert from 'node:assert/strict';
import { allocateTokens, ceoReserve, remaining, hourCap, negotiateLoan, scanSecrets, parseJson } from '../lib/pure.js';
import { nowParts, phase, hoursLeft } from '../lib/time.js';
const emps = [...['helena', 'viktor', 'icaro'].map((id) => ({ id, priority: 'alta' })), ...['luna', 'caio'].map((id) => ({ id, priority: 'media' })),
  ...['maya', 'theo', 'nina', 'beto', 'gabi'].map((id) => ({ id, priority: 'baixa' }))];
test('fatias: 15% / 11,5% / 2,4% de 180k e reserva 20%', () => {
  const a = allocateTokens(emps, 180000);
  assert.equal(a.helena, 27000); assert.equal(a.luna, 20700); assert.equal(a.maya, 4320);
  const r = ceoReserve(180000); assert.equal(r.ceo_meeting, 21600); assert.equal(r.ceo_direct, 14400);
  const sum = Object.values(a).reduce((x, y) => x + y, 0) + r.ceo_meeting + r.ceo_direct; assert.equal(sum, 180000);
});
test('cota e teto por hora', () => {
  const row = { allocated: 4320, used: 1000, borrowed_in: 0, lent_out: 0, extra_grant: 0 };
  assert.equal(remaining(row), 3320);
  assert.equal(hourCap(row, 200, 4), Math.floor((4320 - 800) / 4));
});
test('fuso e fases (UTC-3)', () => {
  const t = nowParts(new Date('2026-12-14T12:05:00Z')); assert.deepEqual([t.date, t.minutes], ['2026-12-14', 545]);
  // Escritório 24h: sempre em expediente; a cota se espalha pelas horas restantes do dia (até meia-noite).
  assert.equal(phase(470), 'work'); assert.equal(phase(1079), 'work'); assert.equal(phase(1260), 'work');
  assert.equal(hoursLeft(540), 15);
});
test('empréstimo: Gabi cede; ninguém cede se todos zerados', () => {
  const rows = Object.fromEntries(emps.map((e) => [e.id, { allocated: 4000, used: 3000, borrowed_in: 0, lent_out: 0 }]));
  const es = emps.map((e) => ({ ...e, active: true, status: 'working', traits: e.id === 'gabi' ? { lends_always: true } : {} }));
  rows.gabi.used = 2500;
  assert.equal(negotiateLoan('maya', rows, es, () => 0).lenderId, 'gabi');
  for (const r of Object.values(rows)) r.used = 4000;
  assert.equal(negotiateLoan('maya', rows, es, () => 0), null);
});
test('scan de segredos e JSON', () => {
  assert.ok(scanSecrets('.env', '').length); assert.equal(scanSecrets('.env.example', 'A=').length, 0);
  assert.ok(scanSecrets('a.js', 'const k="AIza' + 'x'.repeat(35) + '"').length);
  assert.equal(scanSecrets('a.js', 'const x = 1').length, 0);
  assert.deepEqual(parseJson('texto {"a":1} fim'), { a: 1 });
});
