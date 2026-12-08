import store from '../../../../lib/store.js';
import { handle } from '../../../../lib/api-helpers.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return handle(() => store.gachaHistory());
}
