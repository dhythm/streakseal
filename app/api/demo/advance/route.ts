import store from '../../../../lib/store';
import { withRequestUser, handle, readJson } from '../../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return handle(() =>
    withRequestUser(request, async () => {
      const body = await readJson(request);
      return store.advance(body.days);
    }),
  );
}
