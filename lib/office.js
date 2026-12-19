import { sb, must, bumpDaily, getDaily, getSetting } from './supabase.js';
import { nowParts, phase, hoursLeft, nextHour } from './time.js';
import { SCHEDULE as S, MIN_TOKENS } from './config.js';
import * as B from './budget.js';
import { remaining, hourCap, parseJson } from './pure.js';
import { boardText, addEvent, setStatus, log } from './board.js';
import { generate, persona } from './gemini.js';
import { isCeoOnline } from './presence.js';
import { sendWhatsApp } from './whatsapp.js';
import { sendPush } from './push.js';
import * as gh from './github.js';
import * as QA from './qa.js';
import { refreshTrends, nextUnevaluated, markEvaluated } from './trends.js';

const OPEN = ['todo', 'doing'];
const nextTask = async (id) => (await must(sb().from('tasks').select('*').eq('employee_id', id).in('status', OPEN).order('priority', { ascending: false }).order('created_at').limit(1)))[0];
const openCount = async (id) => (await sb().from('tasks').select('id', { count: 'exact', head: true }).eq('employee_id', id).in('status', [...OPEN, 'in_review'])).count || 0;

// ---------- Resetar o dia (08:30): todas as cotas voltam aos donos, todos em casa ----------
export async function resetDay() {
  const { date } = nowParts();
  await B.ensureDay(date);
  await must(sb().from('employees').update({ status: 'offline', current_file: null, break_until: null, mood: 'focused', mood_reason: 'Novo dia, cota cheia.' }).eq('active', true));
  await must(sb().from('proposals').update({ status: 'refused', decided_at: new Date().toISOString() }).eq('status', 'explained'));
  return { date };
}

// ---------- Daily Stand-up 09:05 ----------
export async function standup() {
  const { date } = nowParts();
  await B.ensureDay(date);
  const [emps, tasks, helena] = await Promise.all([B.activeEmployees(), must(sb().from('tasks').select('employee_id,title').in('status', OPEN).order('priority', { ascending: false })), must(sb().from('employees').select('*').eq('id', 'helena')).then((r) => r[0])]);
  const per = Object.fromEntries(emps.map((e) => [e.id, tasks.filter((t) => t.employee_id === e.id).slice(0, 3).map((t) => t.title)]));
  let plan = per, summary;
  try {
    const { text } = await generate({ employee: helena, json: true, maxOut: 700,
      system: persona(helena, 'Daily 09:05. JSON: {"plan":{"<id>":"entrega do dia em ≤10 palavras"},"summary":"exatamente 4 linhas curtas para WhatsApp"}'),
      user: `${await boardText()}\nTarefas abertas: ${JSON.stringify(per)}` });
    const j = parseJson(text); if (j?.plan) plan = j.plan; summary = j?.summary;
  } catch (e) { if (!e.quota) throw e; }
  summary ||= ['📋 Daily ' + date, `Tarefas abertas: ${tasks.length}`, `Equipe: ${emps.filter((e) => per[e.id]?.length).map((e) => e.name.split(' ')[0]).join(', ') || 'ninguém com tarefa'}`, 'Cota Helena esgotada: resumo automático.'].join('\n');
  await must(sb().from('standups').upsert({ date, plan, summary }));
  await addEvent('decision', 'helena', 'Daily consolidada; quadro da reunião atualizado');
  const wa = await sendWhatsApp(summary);
  return { date, whatsapp: wa };
}

// ---------- Cota zerada ----------
async function handleZero(e, ctx) {
  if (e.proactive) return setStatus(e.id, { status: 'waiting_leftovers', mood: 'tired', mood_reason: 'Zerei a cota; aguardando sobras das 18:00 para concluir minhas entregas.' });
  const { data: ex } = await sb().from('leave_requests').select('id').eq('date', ctx.t.date).eq('employee_id', e.id).maybeSingle();
  if (ex) return;
  if (ctx.ceoOnline) {
    await must(sb().from('leave_requests').insert({ date: ctx.t.date, employee_id: e.id, status: 'pending' }));
    await setStatus(e.id, { status: 'requesting_leave', mood: 'tired', mood_reason: 'Zerei minha cota e pedi para sair mais cedo.' });
    await sendPush(`${e.name.split(' ')[0]} zerou a cota`, 'Quer sair mais cedo. Aceitar, negar ou mandar pedir emprestado?');
  } else {
    await must(sb().from('leave_requests').insert({ date: ctx.t.date, employee_id: e.id, status: 'waiting_lounge' }));
    await setStatus(e.id, { status: 'lounge', mood: 'tired', mood_reason: 'Zerei a cota; aguardo no lounge até as 18:00.' });
  }
}

// ---------- Passo de trabalho comum ----------
async function workStep(e) {
  const task = await nextTask(e.id);
  if (!task) return setStatus(e.id, { status: 'idle', current_file: null });
  const files = [];
  if ((await gh.configured()) && task.target_files?.length) {
    const c = await gh.config();
    for (const p of task.target_files.slice(0, 2)) { const t = await gh.readFile(p, c.work_branch === 'dev' ? c.dev_branch : c.main_branch).catch(() => null); if (t) files.push(`### ${p}\n${t.slice(0, 3000)}`); }
  }
  await must(sb().from('tasks').update({ status: 'doing' }).eq('id', task.id));
  const user = `${await boardText()}\nTAREFA: ${task.title}\nPASSOS: ${JSON.stringify(task.steps)} (atual: ${task.current_step + 1})\n${task.feedback ? `AJUSTE PEDIDO PELO QA: ${task.feedback}\n` : ''}${files.join('\n')}`;
  const sys = persona(e, 'Avance a tarefa. JSON: {"note":"≤12 palavras","changes":[{"path":"","content":"arquivo completo"}],"task_done":boolean,"ask":{"with":"id colega","question":"decisão de arquitetura"}|null,"result":"≤20 palavras se não houver código"}');
  const { text } = await generate({ employee: e, system: sys, user, json: true, maxOut: e.model === 'pro' ? 2500 : 1800 });
  const o = parseJson(text); if (!o) return;
  const ch = (o.changes || []).filter((c) => c?.path && (c.content || c.delete)).slice(0, 4);
  await setStatus(e.id, { status: 'working', current_file: ch[0]?.path || task.target_files?.[0] || null, mood: 'focused', mood_reason: o.note?.slice(0, 120) || 'Trabalhando na minha tarefa.' });
  const upd = { current_step: task.current_step + (o.task_done ? 0 : 1), feedback: null };
  if (o.ask?.with && o.ask?.question) upd.needs_decision = o.ask;
  if (ch.length) { await must(sb().from('work_items').insert({ task_id: task.id, author_id: e.id, changes: ch })); upd.status = 'in_review'; }
  else if (o.task_done) { Object.assign(upd, { status: 'done', result: o.result?.slice(0, 200) || null, completed_at: new Date().toISOString() }); }
  await must(sb().from('tasks').update(upd).eq('id', task.id));
}

// Helena distribui tarefas sem dono (ex.: ordens recebidas por WhatsApp)
async function triage(h, emps) {
  const open = await must(sb().from('tasks').select('id,title').is('employee_id', null).in('status', OPEN).limit(5));
  if (!open.length) return false;
  const { text } = await generate({ employee: h, json: true, maxOut: 300,
    system: persona(h, 'Atribua cada tarefa ao melhor funcionário. JSON: {"<task_id>":"<employee_id>"}'),
    user: `Equipe: ${emps.map((e) => `${e.id}=${e.role}`).join('; ')}\nTarefas: ${JSON.stringify(open)}` });
  const m = parseJson(text) || {}; const valid = new Set(emps.map((e) => e.id));
  for (const t of open) await must(sb().from('tasks').update({ employee_id: valid.has(m[t.id]) ? m[t.id] : 'caio' }).eq('id', t.id));
  return true;
}

// Ideia bombástica: 1–2 buscas reais por turno (código puro) + avaliação barata por um criativo
async function trendRound(ctx, emps) {
  if (!(ctx.t.minute < 10 && [10, 14].includes(ctx.t.hour))) return;
  await refreshTrends();
  if ((await getDaily('proposals', ctx.t.date)) >= 2) return;
  const cand = await nextUnevaluated(); if (!cand) return;
  const pool = emps.filter((e) => e.proposes_ideas && e.status !== 'left'); if (!pool.length) return;
  const e = pool[ctx.t.hour % pool.length];
  const { text } = await generate({ employee: e, json: true, maxOut: 300,
    system: persona(e, 'Julgue se o artigo é uma ideia REALMENTE bombástica e aplicável ao projeto atual. Seja rigoroso. JSON: {"bombastic":boolean,"title":"","pitch":"≤2 frases"}'),
    user: `Projeto: ${(await gh.config()).repo || 'Escritório Virtual'}\n${cand.source}: ${cand.title}\n${cand.summary}` }).catch((err) => { if (err.quota) return { text: '{}' }; throw err; });
  await markEvaluated(cand.url);
  const j = parseJson(text); if (!j?.bombastic) return;
  await must(sb().from('proposals').insert({ employee_id: e.id, title: j.title || cand.title, summary: j.pitch, url: cand.url, source: cand.source }));
  await bumpDaily('proposals', ctx.t.date);
  await setStatus(e.id, { mood: 'happy', mood_reason: 'Tive uma ideia bombástica para a Eloá! 💡' });
  if (ctx.ceoOnline) await sendPush(`💡 ${e.name.split(' ')[0]} tem uma ideia`, (j.title || cand.title).slice(0, 80));  // offline: fica na fila de Propostas Pendentes
}

// Brainstorm no lounge: máx. 2 por dia, 2 falas curtas, registra a decisão no Quadro
async function brainstorm(ctx, emps) {
  if ((await getDaily('brainstorm', ctx.t.date)) >= 2) return;
  const [t] = await must(sb().from('tasks').select('id,title,employee_id,needs_decision').not('needs_decision', 'is', null).in('status', OPEN).limit(1));
  if (!t) return;
  const A = emps.find((e) => e.id === t.employee_id), Bb = emps.find((e) => e.id === t.needs_decision.with);
  const relax = ['coffee', 'lounge', 'lounge_studying', 'waiting_leftovers'];
  if (!A || !Bb || !relax.includes(A.status) || !relax.includes(Bb.status)) return;
  try {
    const q = t.needs_decision.question;
    const a = await generate({ employee: A, maxOut: 200, system: persona(A, 'Conversa de café. Máx. 40 palavras.'), user: `Tarefa: ${t.title}. Dúvida para ${Bb.name}: ${q}. Proponha uma solução.` });
    const b = await generate({ employee: Bb, maxOut: 200, system: persona(Bb, 'Conversa de café. Máx. 40 palavras. Decida.'), user: `${A.name} propôs: ${a.text}\nDúvida: ${q}. Responda com a decisão final.` });
    await must(sb().from('tasks').update({ needs_decision: null, decision_note: b.text.slice(0, 300) }).eq('id', t.id));
    await addEvent('decision', Bb.id, `Brainstorm ${A.name.split(' ')[0]}+${Bb.name.split(' ')[0]}: ${b.text}`.slice(0, 160));
    await bumpDaily('brainstorm', ctx.t.date);
  } catch (e) { if (!e.quota) throw e; }
}

// 18:00: quem não é proativo (ou já entregou) vai embora; sobras viram empréstimo só para quem fica de hora extra
async function startOvertime(ctx, emps, rows) {
  const stay = [], pool = { total: 0 };
  for (const e of emps) {
    if (e.status === 'left') continue;
    const r = rows[e.id]; const keeps = e.proactive && (await openCount(e.id)) > 0;
    if (keeps) { stay.push(e); continue; }
    const left = Math.max(0, remaining(r)); pool.total += left;
    if (left) await must(sb().from('quota_daily').update({ lent_out: r.lent_out + left }).eq('date', ctx.t.date).eq('employee_id', e.id));
    await setStatus(e.id, { status: 'left', current_file: null, mood: 'happy', mood_reason: 'Expediente encerrado.' });
  }
  if (stay.length && pool.total) {
    const share = Math.floor(pool.total / stay.length);
    for (const e of stay) await must(sb().from('quota_daily').update({ borrowed_in: rows[e.id].borrowed_in + share }).eq('date', ctx.t.date).eq('employee_id', e.id));
    await addEvent('decision', 'icaro', `Hora extra: ${pool.total} tokens de sobras divididos entre ${stay.map((e) => e.name.split(' ')[0]).join(', ')}`);
  }
  await log('info', 'icaro', 'Hora extra iniciada', `${stay.length} em hora extra`);
}

// ---------- Tick (a cada 10 min) ----------
export async function tick(now = new Date()) {
  const t = nowParts(now), ph = phase(t.minutes);
  if (ph === 'before') return { phase: ph };
  await B.ensureDay(t.date);
  const emps = await B.activeEmployees(), ctx = { t, ph, ceoOnline: await isCeoOnline() };
  if (ph === 'closed') {
    for (const e of emps) if (e.status !== 'left') await setStatus(e.id, { status: 'left', current_file: null });
    return { phase: ph };
  }
  if (ph === 'arrival') { for (const e of emps) await setStatus(e.id, { status: (e.traits?.late_minutes ? 'offline' : 'arriving'), mood: 'focused' }); return { phase: ph }; }
  let rows = await B.dayRows(t.date);
  if (ph === 'overtime' && !(await getDaily('overtime', t.date))) { await startOvertime(ctx, emps, rows); await bumpDaily('overtime', t.date); rows = await B.dayRows(t.date); }
  const hl = hoursLeft(t.minutes, 1440), report = {};
  // Escritório 24h: ninguém fica 'left'/'offline'/'arriving' parado — volta a trabalhar.
  for (const e of emps) if (['left', 'offline', 'arriving'].includes(e.status)) await setStatus(e.id, { status: 'working', mood: 'focused', mood_reason: 'Plantão 24h — de volta ao trabalho.' });
  const live = (await B.activeEmployees()).filter((e) => e.status !== 'left');
  await Promise.all(live.map(async (e) => {
    try {
      if (e.status === 'offline' && t.minutes < S.open + (e.traits?.late_minutes || 0)) return;
      if (e.status === 'meeting') { if (!(await getSetting('meeting', null))?.participants) await setStatus(e.id, { status: 'working', mood_reason: 'Reunião encerrada.' }); return; }
      if (e.break_until && new Date(e.break_until) > now) return;
      if (ph === 'work' && t.minutes >= 720 && t.minutes < 810 && !(await getDaily('lunch:' + e.id, t.date))) {
        await bumpDaily('lunch:' + e.id, t.date);
        const until = new Date(now.getTime() + (40 + Math.floor(Math.random() * 21)) * 60000).toISOString();
        if (Math.random() < 0.4) { await log('info', e.id, 'Pediu iFood no almoço'); return setStatus(e.id, { status: 'ifood', break_until: until }); }
        await log('info', e.id, 'Saiu para almoçar'); return setStatus(e.id, { status: 'lunch', break_until: until });
      }
      const r = rows[e.id]; if (!r) return;
      if (ph === 'overtime' && !(await openCount(e.id))) return setStatus(e.id, { status: 'left', current_file: null, mood: 'happy', mood_reason: 'Terminei a hora extra e fui embora.' });
      if (remaining(r) < MIN_TOKENS) return await handleZero(e, ctx);
      const used = await B.usedThisHour(e.id);
      if (used >= hourCap(r, used, hl) && used > 0) return setStatus(e.id, { status: e.traits?.coffee_addict ? 'coffee' : 'lounge', break_until: nextHour(now).toISOString() });
      if (e.id === 'viktor' || e.id === 'helena') {
        const did = await QA.reviewPending(e); if (e.id === 'viktor' && ph === 'work') await QA.auditAndMerge(e, (m) => (ctx.ceoOnline ? sendPush('Viktor', m) : sendWhatsApp(m)));
        if (e.id === 'helena' && (await triage(e, emps))) return;
        if (did && e.id === 'viktor') return setStatus(e.id, { status: 'reviewing', mood: 'focused', mood_reason: 'Revisando código na fila do QA.' });
      }
      await workStep(e); report[e.id] = 'ok';
    } catch (err) { if (err.quota) return setStatus(e.id, { status: 'lounge' }); report[e.id] = err.message; console.error(e.id, err); }
  }));
  await QA.commitApproved().catch(console.error);
  const fresh = await B.activeEmployees();
  await brainstorm(ctx, fresh).catch(console.error);
  await trendRound(ctx, fresh).catch(console.error);
  return { phase: ph, report };
}

// ---------- Decisões da CEO (cota zerada) ----------
export async function decideLeave(id, decision) {
  const [lr] = await must(sb().from('leave_requests').select('*').eq('id', id)); if (!lr) throw Object.assign(new Error('pedido não encontrado'), { status: 404 });
  const { negotiateLoan } = await import('./pure.js');
  const e = (await must(sb().from('employees').select('*').eq('id', lr.employee_id)))[0];
  let status = 'accepted', note = null;
  if (decision === 'accept') await setStatus(e.id, { status: 'left', current_file: null, mood: 'happy', mood_reason: 'A Eloá deixou eu sair mais cedo.' });
  else if (decision === 'deny') { status = 'denied'; await setStatus(e.id, { status: 'lounge_studying', mood: 'tired', mood_reason: 'Pedi para sair e a Eloá negou; estudo no lounge até as 18:00.' }); }
  else if (decision === 'borrow') {
    const date = nowParts().date, rows = await B.dayRows(date), emps = await B.activeEmployees(), L = negotiateLoan(e.id, rows, emps);
    if (L) { await B.transfer(date, L.lenderId, e.id, L.amount); status = 'loan_granted'; note = `${L.lenderId} emprestou ${L.amount}`; await setStatus(e.id, { status: 'working', mood: 'happy', mood_reason: `Consegui ${L.amount} tokens emprestados de ${L.lenderId}.` }); await addEvent('decision', e.id, `${note} (empréstimo temporário)`); }
    else { status = 'loan_failed'; note = 'ninguém pôde emprestar'; await setStatus(e.id, { status: 'lounge', mood: 'frustrated', mood_reason: 'Ninguém pôde emprestar tokens; espero no lounge até as 18:00.' }); }
  } else throw Object.assign(new Error('decision inválida'), { status: 400 });
  await must(sb().from('leave_requests').update({ status, note, resolved_at: new Date().toISOString() }).eq('id', id));
  return { status, note };
}
