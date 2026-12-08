import store from '../../../../lib/store';
import { handle, readJson } from '../../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return handle(async () => {
    const body = await readJson(request);
    return store.switchUser(body.userId);
  });
}
