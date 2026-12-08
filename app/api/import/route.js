import store from '../../../lib/store.js';
import { handle, readJson } from '../../../lib/api-helpers.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request) {
  return handle(async () => {
    const body = await readJson(request, { limit: 2 * 1024 * 1024 });
    return store.importData(body);
  });
}
