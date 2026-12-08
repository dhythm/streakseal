import store from '../../../../lib/store';
import { handle, readJson, withRequestUser } from '../../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return handle(() =>
    withRequestUser(request, async () =>
      store.giftFreeze(await readJson(request)),
    ),
  );
}
