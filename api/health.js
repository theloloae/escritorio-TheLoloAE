import { handle } from '../lib/http.js';
import { nowParts, phase } from '../lib/time.js';
export default handle(() => { const t = nowParts(); return { ok: true, local: `${t.date} ${t.hour}:${String(t.minute).padStart(2, '0')}`, phase: phase(t.minutes) }; }, 'none');
