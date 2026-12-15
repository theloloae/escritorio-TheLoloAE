import { handle } from '../../lib/http.js';
import { resetDay } from '../../lib/office.js';
export default handle(() => resetDay(), 'cron');
