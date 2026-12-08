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
  { params }: { params: Promise<{ token: string }> },
) {
  return handle(() =>
    withRequestUser(request, async () => {
      const { token } = await params;
      const body = await readJson(request);
      return store.respondSupportRequest(token, body);
    }),
  );
}
