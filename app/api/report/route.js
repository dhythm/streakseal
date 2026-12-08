import store from '../../../lib/store.js';
import { handle } from '../../../lib/api-helpers.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request) {
  return handle(() => store.report(new URL(request.url).searchParams.get('range') ?? 'week'));
}
