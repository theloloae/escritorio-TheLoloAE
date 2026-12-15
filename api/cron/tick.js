import { handle } from '../../lib/http.js';
import { tick } from '../../lib/office.js';
export default handle(() => tick(), 'cron');
