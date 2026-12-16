import { handle, bad } from '../lib/http.js';
import { startMeeting, say, endMeeting, current } from '../lib/meeting.js';
// GET → reunião atual | POST {action:'start', participants:[ids], topicIds?, agenda?} | {action:'say', text} | {action:'end', closing?}
export default handle(async (req) => {
  if (req.method === 'GET') return (await current()) || { active: false };
  if (req.method !== 'POST') throw bad('método não permitido', 405);
  const b = req.body || {};
  if (b.action === 'start') return startMeeting(b);
  if (b.action === 'say') { if (!b.text?.trim()) throw bad('text obrigatório'); return say(b.text.trim().slice(0, 1500)); }
  if (b.action === 'end') return endMeeting(String(b.closing || '').slice(0, 1500));
  throw bad('action inválida');
});
