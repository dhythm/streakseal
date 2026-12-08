import store from '../../../../../lib/store.js';
import { handle, readJson } from '../../../../../lib/api-helpers.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request, { params }) {
  return handle(async () => {
    const { id } = await params;
    await readJson(request);
    return store.setHabitArchived(id, false);
  });
}
