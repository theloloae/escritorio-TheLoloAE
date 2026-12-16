import { handle, bad } from '../lib/http.js';
import * as gh from '../lib/github.js';
import { setSetting, getSetting } from '../lib/supabase.js';
// Ações da CEO: {action:'create_repo', name, description?, private?} | 'tree' | 'read' {path,branch?}
// (criar repositório é uma ação exclusiva da Eloá: a equipe só cria quando você ordena por aqui)
export default handle(async (req) => {
  const q = req.method === 'GET' ? req.query : req.body || {};
  switch (q.action) {
    case 'create_repo': { const r = await gh.createRepo({ name: q.name, description: q.description, private: q.private !== false });
      await setSetting('github', { ...(await getSetting('github', {})), owner: r.owner, repo: r.repo, main_branch: r.main_branch }); return r; }
    case 'list_repos': return gh.listRepos();
    case 'branches': return gh.listBranches(q.owner, q.repo);
    case 'tree': return gh.listTree(q.branch);
    case 'read': return { content: await gh.readFile(q.path, q.branch) };
    default: throw bad('action inválida');
  }
});
