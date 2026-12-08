import store from '../../../lib/store.js';
import { handle, readJson } from '../../../lib/api-helpers.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return handle(() => store.supportRequests());
}

export function POST(request) {
  return handle(async () => {
    const body = await readJson(request);
    return store.createSupportRequest(body);
  });
}
