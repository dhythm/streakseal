import { afterAll, beforeEach, expect, it } from 'vitest';
import { POST as createHabit } from '../../app/api/habits/route';
import { POST as checkin } from '../../app/api/habits/[id]/checkin/route';
import {
  GET as capsules,
  POST as createCapsule,
} from '../../app/api/capsules/route';
import { GET as backup } from '../../app/api/export/route';
import { POST as advance } from '../../app/api/demo/advance/route';
import { POST as reset } from '../../app/api/demo/reset/route';
import { POST as open } from '../../app/api/capsules/[id]/open/route';
import store from '../store';
import { closeDatabase } from '../database';

afterAll(closeDatabase);

beforeEach(async () => {
  await store.reset();
});
const post = (body: string) =>
  new Request('http://localhost/api', { method: 'POST', body });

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
  expect(await (await capsules()).text()).not.toContain('秘密の本文');
  expect((await (await backup()).json()).capsules).toContainEqual(
    expect.objectContaining({ id: letter.id, body: '秘密の本文' }),
  );
  const params = (id: string) => ({ params: Promise.resolve({ id }) });
  expect((await checkin(post('{}'), params(habit.id))).status).toBe(200);
  expect((await advance(post('{"days":1}'))).status).toBe(200);
  expect(await (await capsules()).text()).not.toContain('秘密の本文');
  expect(
    await (await open(post('{}'), params(letter.id))).json(),
  ).toMatchObject({ status: 'opened', body: '秘密の本文' });
  expect((await reset(post('{}'))).status).toBe(200);
  expect(await (await capsules()).text()).not.toContain(letter.id);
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
