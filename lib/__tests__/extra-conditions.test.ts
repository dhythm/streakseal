import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

afterAll(closeDatabase);
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2025-01-31T12:00:00Z'));
  await store.reset();
});
afterEach(() => vi.useRealTimers());

const letter = {
  habitId: 'run',
  authorType: 'self',
  title: '手紙',
  body: '秘密',
  openAfterDays: 1,
};
const cheers = { type: 'cheers', target: 3 };
const followers = { type: 'followers', target: 1 };
const view = async (id: string) =>
  (await store.capsules()).find((item) => item.id === id);

it('継続しても応援が不足すれば封印され、対象習慣への応援で著者に一度だけ通知する', async () => {
  const { id } = await store.createCapsule({
    ...letter,
    extraConditions: [cheers],
  });
  await store.checkin('run');
  await store.advance(2);
  const sealed = await view(id);
  expect(sealed).toMatchObject({
    status: 'sealed',
    remainingDays: 0,
    remainingPeriods: 0,
    conditions: [{ ...cheers, current: 2, met: false }],
  });
  expect(sealed).not.toHaveProperty('body');
  await expect(store.openCapsule(id)).rejects.toMatchObject({ status: 409 });
  await withActor('aoi', () => store.cheer('run'));
  await withActor('aoi', () => store.cheer('run'));
  expect(
    (await store.notifications()).items.filter(
      (item) => item.type === 'openable' && item.text.includes(letter.title),
    ),
  ).toHaveLength(1);
  expect((await withActor('aoi', store.notifications)).items).toEqual([]);
  expect(await store.openCapsule(id)).toMatchObject({
    status: 'opened',
    body: '秘密',
  });
});

it('記念日の約束カプセルは両条件を満たした時だけ宛先に通知する', async () => {
  const { id } = await store.createCapsule({
    habitId: 'run',
    authorType: 'self',
    title: '約束',
    body: '秘密',
    recipientId: 'sora',
    openOnDate: '2025-02-01',
    extraConditions: [cheers, followers],
  });
  await withActor('aoi', () => store.cheer('run'));
  await store.checkin('run');
  await store.advance(1);
  const incoming = await withActor('sora', () => view(id));
  expect(incoming).toMatchObject({
    status: 'sealed',
    title: '届いたカプセル',
    conditions: [
      { ...cheers, current: 3, met: true },
      { ...followers, current: 0, met: false },
    ],
  });
  expect(incoming).not.toHaveProperty('body');
  await expect(
    withActor('sora', () => store.openCapsule(id)),
  ).rejects.toMatchObject({ status: 409 });
  expect((await withActor('sora', store.notifications)).items).toEqual([]);
  await withActor('miho', () => store.follow('me'));
  expect((await withActor('sora', store.notifications)).items).toMatchObject([
    { type: 'promise' },
  ]);
  expect(await withActor('sora', () => store.openCapsule(id))).toMatchObject({
    status: 'opened',
    body: '秘密',
  });
});

it('継続が途切れた場合は追加条件より locked が優先される', async () => {
  const { id } = await store.createCapsule({
    ...letter,
    extraConditions: [followers],
  });
  await store.advance(1);
  expect(await view(id)).toMatchObject({ status: 'locked' });
  await withActor('miho', () => store.follow('me'));
  expect(await view(id)).toMatchObject({ status: 'locked' });
});

it('不正な条件の種類・件数・目標値は400', async () => {
  for (const extraConditions of [
    null,
    cheers,
    [null],
    [cheers, cheers],
    [cheers, followers, cheers],
    [{ type: 'other', target: 1 }],
    ...[0, 51, 1.5, '1'].map((target) => [{ type: 'cheers', target }]),
  ]) {
    await expect(
      store.createCapsule({ ...letter, extraConditions }),
    ).rejects.toMatchObject({ status: 400 });
  }
});
