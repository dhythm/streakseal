import store from '../../../../lib/store';
import { withRequestUser, handle } from '../../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return handle(() =>
    withRequestUser(request, () => {
      const unit = new URL(request.url).searchParams.get('unit') ?? 'month';
      if (unit !== 'month' && unit !== 'week')
        throw Object.assign(
          new Error('期間は week または month を指定してください。'),
          { status: 400 },
        );
      return store.compare(unit);
    }),
  );
}
