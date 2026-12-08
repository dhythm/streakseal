import store from '../../../lib/store';
import { withRequestUser, handle } from '../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return handle(() =>
    withRequestUser(request, () =>
      store.report(new URL(request.url).searchParams.get('range') ?? 'week'),
    ),
  );
}
