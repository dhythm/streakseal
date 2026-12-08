import store from '../../../lib/store';
import { handle, readJson } from '../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return handle(async () => {
    const body = await readJson(request, { limit: 2 * 1024 * 1024 });
    return store.importData(body);
  });
}
