import store from '../../../../lib/store.js';
import { handle, readJson } from '../../../../lib/api-helpers.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request) {
  return handle(async () => {
    await readJson(request);
    return store.reset();
  });
}
