import { handle, bad } from '../lib/http.js';
import { heartbeat } from '../lib/presence.js';
// POST {online:boolean} a cada ~30s enquanto o site estiver aberto (e online:false ao fechar)
export default handle(async (req) => { if (req.method !== 'POST') throw bad('método não permitido', 405); await heartbeat(req.body?.online !== false); });
