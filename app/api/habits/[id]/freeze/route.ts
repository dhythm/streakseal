import store from '../../../../../lib/store';
import {
  withRequestUser,
  handle,
  readJson,
} from '../../../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(() =>
    withRequestUser(request, async () => {
      const { id } = await params;
      const body = await readJson(request, { allowEmpty: true });
      return store.applyFreeze(id, body.periodKey);
    }),
  );
}
