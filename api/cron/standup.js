import { handle } from '../../lib/http.js';
import { standup } from '../../lib/office.js';
export default handle(() => standup(), 'cron');
