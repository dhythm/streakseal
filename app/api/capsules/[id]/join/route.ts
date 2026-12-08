import store from '../../../../../lib/store';
import {
  withRequestUser,
  handle,
  readJson,
} from '../../../../../lib/api-helpers';

export function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(() =>
    withRequestUser(request, async () =>
      store.joinGroupCapsule((await params).id, await readJson(request)),
    ),
  );
}
