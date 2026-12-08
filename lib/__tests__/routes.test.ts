import { afterAll, beforeEach, expect, it } from 'vitest';
import { POST as createHabit } from '../../app/api/habits/route';
import { POST as checkin } from '../../app/api/habits/[id]/checkin/route';
import { POST as graduate } from '../../app/api/habits/[id]/graduate/route';
import { POST as cheer } from '../../app/api/habits/[id]/cheer/route';
import { POST as inherit } from '../../app/api/habits/[id]/inherit/route';
import {
  GET as capsules,
  POST as createCapsule,
} from '../../app/api/capsules/route';
import { GET as backup } from '../../app/api/export/route';
import { POST as gift } from '../../app/api/wallet/gift/route';
import { POST as advance } from '../../app/api/demo/advance/route';
import { POST as reset } from '../../app/api/demo/reset/route';
import { POST as open } from '../../app/api/capsules/[id]/open/route';
import store from '../store';
import { closeDatabase } from '../database';
import { SESSION_COOKIE } from '../auth';
import { POST as login } from '../../app/api/auth/login/route';
import { POST as logout } from '../../app/api/auth/logout/route';
import { GET as me } from '../../app/api/auth/me/route';
import { GET as profile } from '../../app/api/users/[id]/profile/route';

afterAll(closeDatabase);

let cookie: string;
const url = 'http://localhost/api';
const get = () => new Request(url, { headers: { Cookie: cookie } });
async function loginAsMe() {
  const response = await login(
    new Request(url, {
      method: 'POST',
      body: JSON.stringify({ provider: 'google', name: '自分' }),
    }),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    user: expect.objectContaining({ id: 'me' }),
  });
  const header = response.headers.get('set-cookie');
  expect(header).toMatch(
    /^streakseal_session=[\w-]+; HttpOnly; Path=\/; SameSite=Lax; Max-Age=2592000$/,
  );
  cookie = header!.split(';')[0];
}
beforeEach(async () => {
  await store.reset();
  await loginAsMe();
});
const post = (body: string) =>
  new Request(url, { method: 'POST', body, headers: { Cookie: cookie } });

it('譲渡APIはログインと宛先を確認し、自分の更新後の残高を返す', async () => {
  const body = JSON.stringify({ toUserId: 'miho' });
  expect((await gift(new Request(url, { method: 'POST', body }))).status).toBe(
    401,
  );
  expect((await gift(post('{}'))).status).toBe(400);
  const response = await gift(post(body));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ freeze: 1 });
});

it('引き継ぎAPIはログインを必須とし、作成した習慣を返す', async () => {
  const params = { params: Promise.resolve({ id: 'aoi-diary' }) };
  expect(
    (await inherit(new Request(url, { method: 'POST' }), params)).status,
  ).toBe(401);
  const response = await inherit(post(''), params);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    name: '日記',
    currentStreak: 0,
    lineage: { fromHabitId: 'aoi-diary', generation: 1 },
  });
});

it('卒業APIは任意のメッセージを検証し、空の本文でも卒業できる', async () => {
  const params = { params: Promise.resolve({ id: 'run' }) };
  expect((await graduate(post('{"message":42}'), params)).status).toBe(400);
  const response = await graduate(post(''), params);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    graduated: true,
    archived: false,
  });
  expect((await graduate(post('{}'), params)).status).toBe(400);
});

it('応援APIは空ボディと100文字のコメントを受理し、不正な更新は保存しない', async () => {
  const params = { params: Promise.resolve({ id: 'aoi-piano' }) };
  const send = (comment: unknown) =>
    cheer(post(JSON.stringify({ comment })), params);
  expect((await cheer(post(''), params)).status).toBe(200);
  const limit = '応'.repeat(100);
  expect((await send(` ${limit} `)).status).toBe(200);
  expect((await send(`${limit}援`)).status).toBe(400);
  expect((await send(123)).status).toBe(400);
  expect(
    (await store.discover({ q: 'ピアノ' }))[0].latestCheerComment?.comment,
  ).toBe(limit);
});

it('公開プロフィールAPIはセッションがなくても閲覧でき、封印中の本文を返さない', async () => {
  const params = { params: Promise.resolve({ id: 'me' }) };
  const guest = await profile(new Request(url), params);
  expect(guest.status).toBe(200);
  const data = await guest.json();
  expect(data).toMatchObject({ isCurrent: false, followedByMe: false });
  expect(JSON.stringify(data)).not.toContain('最初の一歩を覚えていますか');
  expect(await (await profile(get(), params)).json()).toMatchObject({
    isCurrent: true,
  });
  expect(
    (
      await profile(new Request(url), {
        params: Promise.resolve({ id: 'missing' }),
      })
    ).status,
  ).toBe(404);
});

it('ログアウトでCookieとサーバー側のセッションを失効させる', async () => {
  expect(await (await me(get())).json()).toMatchObject({ user: { id: 'me' } });
  const response = await logout(post(''));
  expect(response.headers.get('set-cookie')).toBe(
    `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`,
  );
  expect(await response.json()).toEqual({ ok: true });
  expect(await (await me(get())).json()).toEqual({ user: null });
  expect((await capsules(get())).status).toBe(401);
  expect((await backup(new Request(url))).status).toBe(401);
});

it('APIでは開封前の本文をバックアップだけに含め、リセット後に追加行が残らない', async () => {
  const habit = await (
    await createHabit(
      post(JSON.stringify({ name: '朝の体操', frequency: 'daily' })),
    )
  ).json();
  const letter = await (
    await createCapsule(
      post(
        JSON.stringify({
          habitId: habit.id,
          title: '明日へ',
          body: '秘密の本文',
          authorType: 'self',
          openAfterDays: 1,
        }),
      ),
    )
  ).json();
  expect(letter).toMatchObject({ status: 'sealed' });
  expect(letter).not.toHaveProperty('body');
  expect(await (await capsules(get())).text()).not.toContain('秘密の本文');
  expect((await (await backup(get())).json()).capsules).toContainEqual(
    expect.objectContaining({ id: letter.id, body: '秘密の本文' }),
  );
  const params = (id: string) => ({ params: Promise.resolve({ id }) });
  expect((await checkin(post('{}'), params(habit.id))).status).toBe(200);
  expect((await advance(post('{"days":1}'))).status).toBe(200);
  expect(await (await capsules(get())).text()).not.toContain('秘密の本文');
  expect(
    await (await open(post('{}'), params(letter.id))).json(),
  ).toMatchObject({ status: 'opened', body: '秘密の本文' });
  expect((await reset(post('{}'))).status).toBe(200);
  await loginAsMe();
  const remaining = await capsules(get());
  expect(remaining.status).toBe(200);
  expect(await remaining.text()).not.toContain(letter.id);
});

it('約束カプセルは宛先に届き、開封日には宛先のセッションだけが開封できる', async () => {
  const sender = cookie;
  const recipientLogin = await login(
    post(JSON.stringify({ provider: 'line', name: 'あおい' })),
  );
  const recipient = recipientLogin.headers.get('set-cookie')!.split(';')[0];
  const title = '続けられた日に';
  const body = '二人だけの手紙';
  const letter = await (
    await createCapsule(
      post(
        JSON.stringify({
          habitId: 'run',
          authorType: 'self',
          recipientId: 'aoi',
          title,
          body,
          openAfterDays: 1,
        }),
      ),
    )
  ).json();
  const params = { params: Promise.resolve({ id: letter.id }) };
  expect(letter).toMatchObject({
    status: 'sealed',
    promise: { fromUserId: 'me', toUserId: 'aoi' },
  });
  expect(letter).not.toHaveProperty('body');
  for (const session of [sender, recipient]) {
    cookie = session;
    expect(await (await capsules(get())).text()).not.toContain(body);
    const exported = await (await backup(get())).text();
    expect(exported).not.toContain(body);
    expect(exported).not.toContain(title);
  }
  expect((await open(post('{}'), params)).status).toBe(409);
  cookie = sender;
  await store.checkin('run');
  await store.advance(1);
  expect((await open(post('{}'), params)).status).toBe(403);
  cookie = recipient;
  expect(await (await capsules(get())).json()).toContainEqual(
    expect.objectContaining({ id: letter.id, title, status: 'openable' }),
  );
  expect(await (await capsules(get())).text()).not.toContain(body);
  expect(await (await open(post('{}'), params)).json()).toMatchObject({
    body,
    status: 'opened',
  });
  expect(await (await capsules(get())).json()).toContainEqual(
    expect.objectContaining({ id: letter.id, body, status: 'opened' }),
  );
});

it.each(['[]', '{', ''])('JSON オブジェクト以外は 400: %j', async (body) => {
  const response = await createHabit(post(body));
  expect(response.status).toBe(400);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({
    error: 'JSONオブジェクトを指定してください。',
  });
});
it('ボディがバイト数上限を超えると 413', async () => {
  const response = await createHabit(
    post(JSON.stringify({ name: '字'.repeat(22000) })),
  );
  expect(response.status).toBe(413);
  expect(await response.json()).toEqual({ error: '入力が長すぎます。' });
});
it.each([
  ['missing', 404, '対象が見つかりません。'],
  ['letter-a', 409, 'このカプセルは開封できません。'],
] as const)('動的ルート %s のエラーを保つ', async (id, status, error) => {
  const response = await open(post('{}'), { params: Promise.resolve({ id }) });
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error });
});
