// Better Auth への移行時は better-auth の Drizzle アダプタを同じ PGlite DB に接続し、
// app/api/auth/[...all]/route.ts にハンドラをマウントする。セッション解決と signIn / signOut
// を Better Auth の実装に差し替え、withActor / actorId によるドメインへの伝搬は維持する。
import { AsyncLocalStorage } from 'node:async_hooks';

export const SESSION_COOKIE = 'streakseal_session';
const actors = new AsyncLocalStorage<string | null>();

export function withActor<T>(
  actorId: string | null,
  run: () => Promise<T>,
): Promise<T> {
  return actors.run(actorId, run);
}

export function actorId(): string | null | undefined {
  return actors.getStore();
}

export function parseSessionToken(request: Request): string | null {
  const prefix = `${SESSION_COOKIE}=`;
  for (const part of request.headers.get('cookie')?.split(';') ?? []) {
    const cookie = part.trim();
    if (cookie.startsWith(prefix)) return cookie.slice(prefix.length) || null;
  }
  return null;
}

const cookieAttributes = 'HttpOnly; Path=/; SameSite=Lax';
export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; ${cookieAttributes}; Max-Age=2592000`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; ${cookieAttributes}; Max-Age=0`;
}
