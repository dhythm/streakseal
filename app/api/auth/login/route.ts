import { handle, readJson } from '../../../../lib/api-helpers';
import { sessionCookie } from '../../../../lib/auth';
import store from '../../../../lib/store';

export function POST(request: Request) {
  return handle(async () => {
    const { user, token } = await store.signIn(await readJson(request));
    return Response.json(
      { user },
      {
        headers: {
          'Cache-Control': 'no-store',
          'Set-Cookie': sessionCookie(token),
        },
      },
    );
  });
}
