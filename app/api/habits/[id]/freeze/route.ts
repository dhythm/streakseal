import store from '../../../../../lib/store';
import { handle, readJson } from '../../../../../lib/api-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const { id } = await params;
    const body = await readJson(request, { allowEmpty: true });
    return store.applyFreeze(id, body.periodKey);
  });
}
