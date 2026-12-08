import { handle } from '../../../../lib/api-helpers';
import { clearedSessionCookie, parseSessionToken } from '../../../../lib/auth';
import store from '../../../../lib/store';

export function POST(request: Request) {
  return handle(async () => {
    const token = parseSessionToken(request);
    if (token) await store.signOut(token);
    return Response.json(
      { ok: true },
      {
        headers: {
          'Cache-Control': 'no-store',
          'Set-Cookie': clearedSessionCookie(),
        },
      },
    );
  });
}
