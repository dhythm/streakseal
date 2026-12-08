import store from '../../../lib/store';
import { withRequestUser, handle } from '../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return handle(() =>
    withRequestUser(request, () => {
      const params = new URL(request.url).searchParams;
      return store.discover({
        q: params.get('q') ?? undefined,
        frequency: params.get('frequency') ?? undefined,
        category: params.get('category') ?? undefined,
      });
    }),
  );
}
