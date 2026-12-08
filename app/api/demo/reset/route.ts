import store from '../../../../lib/store';
import { withRequestUser, handle, readJson } from '../../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return handle(() =>
    withRequestUser(request, async () => {
      await readJson(request);
      return store.reset();
    }),
  );
}
