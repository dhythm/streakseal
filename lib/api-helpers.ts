import { object } from './validation';
import { parseSessionToken, withActor } from './auth';
import store from './store';

export async function withRequestUser<T>(request: Request, operation: () => T) {
  const token = parseSessionToken(request);
  const userId = token ? await store.sessionUser(token) : null;
  return withActor(userId, async () => operation());
}

export async function readJson(
  request: Request,
  { allowEmpty = false, limit = 65536 } = {},
): Promise<Record<string, unknown>> {
  const chunks = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > limit)
        throw Object.assign(new Error('入力が長すぎます。'), { status: 413 });
      chunks.push(chunk);
    }
  }
  if (allowEmpty && !size) return {};
  let value: unknown;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    value = undefined;
  }
  if (object(value)) return value;
  throw Object.assign(new Error('JSONオブジェクトを指定してください。'), {
    status: 400,
  });
}

export async function handle(operation: () => unknown) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const result = await operation();
    return result instanceof Response
      ? result
      : Response.json(result, { headers });
  } catch (err) {
    if (object(err) && typeof err.status === 'number' && err.status) {
      return Response.json(
        { error: err.message },
        { status: err.status, headers },
      );
    }
    return Response.json(
      { error: 'サーバーエラーです。' },
      { status: 500, headers },
    );
  }
}
