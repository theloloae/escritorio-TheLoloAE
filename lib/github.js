import { Octokit } from '@octokit/rest';
import { getSetting } from './supabase.js';
export async function client() {
  const pat = process.env.GITHUB_PAT || (await getSetting('github_pat'));
  if (!pat) throw new Error('GitHub PAT não configurado');
  return new Octokit({ auth: pat });
}
const ensured = new Set();
// Cria a branch de trabalho (dev) a partir da main, se o repositório ainda não tiver (evita 404 no compare)
async function ensureDevBranch(c) {
  const o = await client(), ref = (b) => `heads/${b}`;
  try { await o.git.getRef({ owner: c.owner, repo: c.repo, ref: ref(c.dev_branch) }); }
  catch { const m = await o.git.getRef({ owner: c.owner, repo: c.repo, ref: ref(c.main_branch) }); await o.git.createRef({ owner: c.owner, repo: c.repo, ref: `refs/heads/${c.dev_branch}`, sha: m.data.object.sha }); }
}
export const config = async () => {
  const c = { owner: '', repo: '', main_branch: 'main', dev_branch: 'dev', work_branch: 'dev', merge_threshold: 5, ...(await getSetting('github', {})) };
  const key = `${c.owner}/${c.repo}`;
  if (c.owner && c.repo && c.work_branch === 'dev' && !ensured.has(key)) { ensured.add(key); await ensureDevBranch(c).catch(() => ensured.delete(key)); }
  return c;
};
const ready = (c) => c.owner && c.repo;
export const configured = async () => ready(await config());
const ref = async () => { const c = await config(); if (!ready(c)) throw new Error('repositório ativo não configurado'); return { c, o: await client() }; };

export async function createRepo({ name, description = '', private: priv = true }) {
  const o = await client();
  const { data } = await o.repos.createForAuthenticatedUser({ name, description, private: priv, auto_init: true });
  return { owner: data.owner.login, repo: data.name, url: data.html_url, main_branch: data.default_branch };
}
export async function listTree(branch) {
  const { c, o } = await ref();
  const { data } = await o.git.getTree({ owner: c.owner, repo: c.repo, tree_sha: branch || c.main_branch, recursive: 'true' });
  return data.tree.filter((t) => t.type === 'blob').map((t) => ({ path: t.path, size: t.size }));
}
export async function readFile(path, branch) {
  const { c, o } = await ref();
  try {
    const { data } = await o.repos.getContent({ owner: c.owner, repo: c.repo, path, ref: branch || c.main_branch });
    return Array.isArray(data) ? null : Buffer.from(data.content, 'base64').toString('utf8');
  } catch (e) { if (e.status === 404) return null; throw e; }
}
export async function ensureBranch(branch) {
  const { c, o } = await ref();
  if (branch === c.main_branch) return;
  try { await o.git.getRef({ owner: c.owner, repo: c.repo, ref: `heads/${branch}` }); return; } catch (e) { if (e.status !== 404) throw e; }
  const { data } = await o.git.getRef({ owner: c.owner, repo: c.repo, ref: `heads/${c.main_branch}` });
  await o.git.createRef({ owner: c.owner, repo: c.repo, ref: `refs/heads/${branch}`, sha: data.object.sha });
}
const sha = async (o, c, path, branch) => { try { const { data } = await o.repos.getContent({ owner: c.owner, repo: c.repo, path, ref: branch }); return data.sha; } catch (e) { if (e.status === 404) return undefined; throw e; } };
// Commit real assinado com nome e cargo do funcionário
export async function putFile({ path, content, message, branch, author }) {
  const { c, o } = await ref();
  const { data } = await o.repos.createOrUpdateFileContents({ owner: c.owner, repo: c.repo, path, branch, message,
    content: Buffer.from(content, 'utf8').toString('base64'), sha: await sha(o, c, path, branch), author, committer: author });
  return data.commit.html_url;
}
export async function deleteFile({ path, message, branch, author }) {
  const { c, o } = await ref(); const s = await sha(o, c, path, branch); if (!s) return null;
  const { data } = await o.repos.deleteFile({ owner: c.owner, repo: c.repo, path, branch, message, sha: s, author, committer: author });
  return data.commit.html_url;
}
export async function compare(base, head) {
  const { c, o } = await ref();
  const { data } = await o.repos.compareCommitsWithBasehead({ owner: c.owner, repo: c.repo, basehead: `${base}...${head}` });
  return { ahead: data.ahead_by, files: data.files.map((f) => ({ path: f.filename, patch: f.patch || '' })) };
}
export async function openAndMergePR({ head, base, title, body }) {
  const { c, o } = await ref();
  const { data: pr } = await o.pulls.create({ owner: c.owner, repo: c.repo, head, base, title, body });
  const { data: m } = await o.pulls.merge({ owner: c.owner, repo: c.repo, pull_number: pr.number, merge_method: 'squash' });
  return { url: pr.html_url, merged: m.merged };
}
export async function listRepos() {
  const o = await client();
  const { data } = await o.repos.listForAuthenticatedUser({ per_page: 100, sort: 'pushed' });
  return data.map((r) => ({ owner: r.owner.login, repo: r.name, private: r.private, default_branch: r.default_branch }));
}
export async function listBranches(owner, repo) {
  const o = await client();
  const { data } = await o.repos.listBranches({ owner, repo, per_page: 100 });
  return data.map((b) => b.name);
}
export async function createIssue({ title, body }) {
  const { c, o } = await ref();
  const { data } = await o.issues.create({ owner: c.owner, repo: c.repo, title, body });
  return data.html_url;
}
