import store from '../../../../lib/store';
import { handle } from '../../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return handle(() => store.gachaHistory());
}
