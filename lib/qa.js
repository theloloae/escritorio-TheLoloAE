import { sb, must } from './supabase.js';
import { generate, persona } from './gemini.js';
import { addEvent, setStatus, log } from './board.js';
import * as gh from './github.js';
import { scanSecrets, parseJson } from './pure.js';

const author = (e) => ({ name: `${e.name} (${e.role})`, email: `${e.id}@escritorio-virtual.local` });
const byId = async () => Object.fromEntries((await must(sb().from('employees').select('*'))).map((e) => [e.id, e]));

// 1) Revisão: scan de segredos em código puro (0 tokens) + parecer do Viktor (Helena revisa o que o próprio Viktor escreve)
export async function reviewPending(reviewer, max = 2) {
  const emps = await byId();
  const items = await must(sb().from('work_items').select('*, tasks(title)').eq('status', 'awaiting_qa').order('created_at').limit(20));
  let done = 0;
  for (const it of items) {
    if (done >= max) break;
    if ((it.author_id === 'viktor') !== (reviewer.id === 'helena')) continue;
    const auth = emps[it.author_id]; const title = it.tasks?.title || 'sem título';
    const sec = it.changes.flatMap((c) => scanSecrets(c.path, c.content || '').map((f) => `${c.path}: ${f}`));
    let verdict;
    if (sec.length) verdict = { approved: false, line: sec[0] };
    else {
      const code = it.changes.map((c) => `### ${c.path}\n${(c.content || '(remover)').slice(0, 3500)}`).join('\n');
      try {
        const { text } = await generate({ employee: reviewer, json: true, maxOut: 300,
          system: persona(reviewer, 'Revise o código. JSON: {"approved":boolean,"line":"arquivo:linha exata do ajuste ou vazio"}. Aprove se funciona e é seguro; reprove só por bug real, segredo ou falha de segurança.'),
          user: `Tarefa: ${title}\n${code}` });
        verdict = parseJson(text) || { approved: false, line: 'resposta de revisão inválida' };
      } catch (e) { if (e.quota) return done; throw e; }
    }
    await must(sb().from('work_items').update({ status: verdict.approved ? 'approved' : 'rejected', review_note: verdict.line || null, reviewed_at: new Date().toISOString() }).eq('id', it.id));
    if (verdict.approved) await addEvent('qa_approve', reviewer.id, `Aprovado: ${title.slice(0, 60)}`);
    else {
      await addEvent('qa_reject', reviewer.id, `Reprovado ${title.slice(0, 40)} → ${verdict.line}`.slice(0, 120));
      await log(sec.length ? 'security' : 'bug', reviewer.id, `Interceptado: ${title}`, verdict.line);
      await must(sb().from('tasks').update({ status: 'todo', feedback: verdict.line }).eq('id', it.task_id));
      await setStatus(it.author_id, { mood: 'frustrated', mood_reason: `O QA reprovou meu trabalho: ${verdict.line}`.slice(0, 160) });
    }
    done++; void auth;
  }
  return done;
}

// 2) Commit real via API do GitHub (aprovados), assinado com nome e cargo do autor
export async function commitApproved() {
  if (!(await gh.configured())) return 0;
  const c = await gh.config(); const branch = c.work_branch === 'dev' ? c.dev_branch : c.main_branch;
  const emps = await byId(); let n = 0;
  const items = await must(sb().from('work_items').select('*, tasks(title,no_followup)').eq('status', 'approved').order('created_at').limit(3));
  if (items.length) await gh.ensureBranch(branch);
  for (const it of items) {
    const a = emps[it.author_id]; const title = it.tasks?.title || 'alteração'; const urls = [];
    try {
      for (const ch of it.changes) {
        const message = `${title}\n\nAutor: ${a.name} — ${a.role}`;
        const u = ch.delete ? await gh.deleteFile({ path: ch.path, message, branch, author: author(a) }) : await gh.putFile({ path: ch.path, content: ch.content, message, branch, author: author(a) });
        if (u) urls.push(u);
      }
    } catch (e) { await must(sb().from('work_items').update({ status: 'failed', review_note: e.message.slice(0, 200) }).eq('id', it.id)); await log('info', a.id, `Falha no commit: ${title}`, e.message); continue; }
    await must(sb().from('work_items').update({ status: 'committed', commit_urls: urls }).eq('id', it.id));
    await must(sb().from('tasks').update({ status: 'done', completed_at: new Date().toISOString() }).eq('id', it.task_id));
    await log('commit', a.id, `${a.name.split(' ')[0]}: ${title}`, branch, urls[0]);
    await setStatus(a.id, { mood: 'happy', mood_reason: 'Meu trabalho foi aprovado e commitado!' });
    if (!it.tasks?.no_followup) await followUps(it, title);
    n++;
  }
  return n;
}
// Documentação viva + testes + SEO/acessibilidade depois de cada entrega aprovada
async function followUps(it, title) {
  const files = it.changes.map((c) => c.path).slice(0, 3);
  const mk = (employee_id, t) => ({ employee_id, title: t, source: 'auto', no_followup: true, parent_id: it.task_id, target_files: employee_id === 'theo' ? ['README.md'] : files, priority: -1 });
  const rows = [mk('theo', `Atualizar README.md com: ${title}`), mk('beto', `Teste básico para: ${title}`)];
  if (files.some((f) => /\.(html|css|jsx?|tsx?)$/.test(f))) rows.push(mk('gabi', `Validar SEO/acessibilidade de: ${title}`));
  await must(sb().from('tasks').insert(rows));
}

// 3) Auditoria extra antes de mergear dev → main quando o acúmulo é grande
export async function auditAndMerge(viktor, notify) {
  if (!(await gh.configured())) return null;
  const c = await gh.config(); if (c.work_branch !== 'dev') return null;
  let cmp; try { cmp = await gh.compare(c.main_branch, c.dev_branch); } catch { return null; }
  if (cmp.ahead < c.merge_threshold) return null;
  const findings = cmp.files.flatMap((f) => scanSecrets(f.path, f.patch).map((x) => `${f.path}: ${x}`));
  let notes = findings;
  if (!findings.length) {
    try {
      const { text } = await generate({ employee: viktor, json: true, maxOut: 400,
        system: persona(viktor, 'Auditoria de PR grande para main: segredos/.env, RLS ausente no Supabase, gargalos de performance. JSON: {"ok":boolean,"issues":[string]}'),
        user: cmp.files.map((f) => `### ${f.path}\n${f.patch.slice(0, 1500)}`).join('\n').slice(0, 9000) });
      const j = parseJson(text) || { ok: false, issues: ['auditoria inválida'] }; if (!j.ok) notes = j.issues || ['reprovado'];
    } catch (e) { if (e.quota) return null; throw e; }
  }
  if (notes.length) { await log('security', 'viktor', 'PR para main bloqueado', notes.join(' | ').slice(0, 500)); await addEvent('block', 'viktor', `PR→main bloqueado: ${notes[0]}`.slice(0, 120)); await notify?.(`⚠️ Viktor bloqueou o merge para ${c.main_branch}: ${notes[0]}`); return { merged: false, notes }; }
  const r = await gh.openAndMergePR({ head: c.dev_branch, base: c.main_branch, title: `Merge ${c.dev_branch} → ${c.main_branch} (${cmp.ahead} commits)`, body: 'Auditoria de segurança/performance do Viktor: OK.' });
  await log('merge', 'viktor', `Merge ${c.dev_branch} → ${c.main_branch}`, `${cmp.ahead} commits`, r.url);
  return r;
}
