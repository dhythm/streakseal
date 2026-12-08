import store from '../../../lib/store';
import { withRequestUser, handle, readJson } from '../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return handle(() => withRequestUser(request, () => store.capsules()));
}

export function POST(request: Request) {
  return handle(() =>
    withRequestUser(request, async () => {
      const body = await readJson(request);
      return body.kind === 'group'
        ? store.createGroupCapsule(body)
        : store.createCapsule(body);
    }),
  );
}
