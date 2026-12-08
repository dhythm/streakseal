import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

beforeEach(async () => {
  await store.reset();
});
afterAll(closeDatabase);
afterEach(() => vi.useRealTimers());

const input = {
  habitId: 'run',
  days: 1,
  title: 'みんなの目標',
  body: '一緒に続けた日の手紙',
  memberIds: ['miho'],
};
const join = (id: string, userId = 'miho', habitId = 'miho-book') =>
  withActor(userId, () => store.joinGroupCapsule(id, { habitId }));
const view = (id: string, userId: string) =>
  withActor(userId, async () =>
    (await store.capsules()).find((item) => item.id === id),
  );
const messages = (userId: string) =>
  withActor(userId, async () =>
    (await store.notifications()).items
      .filter((item) => item.text.includes('共同カプセル'))
      .map((item) => item.text),
  );

it('全員の参加を待って封印し、待機中の欠けは数えず、開封後だけ全員に本文を返す', async () => {
  const created = await store.createGroupCapsule({
    ...input,
    memberIds: ['miho', 'aoi'],
  });
  const { id } = created;
  expect(created).toMatchObject({
    status: 'forming',
    openDate: null,
    groupDays: 1,
  });
  expect(created).not.toHaveProperty('body');
  expect(await join(id)).toMatchObject({ status: 'forming', openDate: null });
  await expect(join(id)).rejects.toMatchObject({ status: 409 });
  await store.advance(2);
  const backup = await store.exportData();
  expect(JSON.stringify(backup)).not.toContain(input.body);
  await store.importData(backup);
  const today = (await store.state()).today;
  const tomorrow = new Date(Date.parse(today) + 86400000)
    .toISOString()
    .slice(0, 10);
  expect(await join(id, 'aoi', 'aoi-piano')).toMatchObject({
    status: 'sealed',
    openDate: tomorrow,
  });
  for (const user of ['me', 'miho', 'aoi']) {
    expect(await view(id, user)).not.toHaveProperty('body');
    await expect(
      withActor(user, () => store.openCapsule(id)),
    ).rejects.toMatchObject({ status: 409 });
    expect(await messages(user)).toEqual([expect.stringContaining('封印')]);
  }
  await store.checkin('run');
  await withActor('miho', () => store.checkin('miho-book'));
  await withActor('aoi', () => store.checkin('aoi-piano'));
  await withActor('sora', () => store.advance(1));
  expect(await view(id, 'sora')).toBeUndefined();
  await expect(
    withActor('sora', () => store.openCapsule(id)),
  ).rejects.toMatchObject({ status: 403 });
  expect(await view(id, 'miho')).toMatchObject({ status: 'openable' });
  expect(await view(id, 'miho')).not.toHaveProperty('body');
  await withActor('miho', () => store.openCapsule(id));
  for (const user of ['me', 'miho', 'aoi']) {
    expect(await view(id, user)).toMatchObject({
      status: 'opened',
      body: input.body,
    });
    expect(await messages(user)).toEqual([
      expect.stringContaining('開封できます'),
      expect.stringContaining('封印'),
    ]);
  }
});

it('1人の未達で全員が開けなくなり、その習慣のお休み券で救済できる', async () => {
  const { id } = await store.createGroupCapsule(input);
  await join(id);
  const start = (await store.state()).today;
  await store.checkin('run');
  await store.advance(1);
  for (const user of ['miho', 'me']) {
    const item = await view(id, user);
    expect(item).toMatchObject({
      status: 'locked',
      rescuable: false,
      groupMembers: [
        { status: 'active' },
        { name: 'ミホ', habitName: '読書', status: 'broken' },
      ],
    });
    expect(item).not.toHaveProperty('body');
    await expect(
      withActor(user, () => store.openCapsule(id)),
    ).rejects.toMatchObject({ status: 409 });
    expect(await messages(user)).toEqual([
      expect.stringContaining('未達'),
      expect.stringContaining('封印'),
    ]);
  }
  await store.giftFreeze({ toUserId: 'miho' });
  expect(await view(id, 'me')).toMatchObject({ rescuable: true });
  await withActor('miho', () => store.applyFreeze('miho-book', start));
  expect(await view(id, 'miho')).toMatchObject({ status: 'openable' });
});

it('作成・参加時にメンバー、習慣の所有者、期間を検証する', async () => {
  const { user } = await store.signIn({
    provider: 'line',
    name: '追加メンバー',
  });
  for (const memberIds of [
    [],
    ['aoi', 'miho', 'sora', 'kenji', user.id],
    ['missing'],
    ['aoi', 'aoi'],
    ['me'],
  ])
    await expect(
      store.createGroupCapsule({ ...input, memberIds }),
    ).rejects.toMatchObject({ status: 400 });
  await expect(
    store.createGroupCapsule({ ...input, days: 2 }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    store.createGroupCapsule({ ...input, habitId: 'miho-book' }),
  ).rejects.toMatchObject({ status: 403 });
  const { id } = await store.createGroupCapsule(input);
  await expect(join(id, 'aoi', 'aoi-piano')).rejects.toMatchObject({
    status: 403,
  });
  await expect(join(id, 'miho', 'run')).rejects.toMatchObject({ status: 403 });
});

it('実際の日付変更で未達を通知し、復活戦と前倒しを各メンバーの継続に反映する', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const start = Date.parse(`${(await store.state()).today}T12:00:00Z`);
  vi.setSystemTime(start);
  const { id } = await store.createGroupCapsule({ ...input, days: 7 });
  await join(id);
  await store.checkin('run');
  await store.advanceCheckin('run');
  vi.setSystemTime(start + 86400000);
  for (const user of ['me', 'miho']) {
    expect(await messages(user)).toEqual([
      expect.stringContaining('未達'),
      expect.stringContaining('封印'),
    ]);
  }
  await withActor('miho', () => store.checkin('miho-book'));
  await withActor('miho', () => store.revive('miho-book'));
  await store.advance(1);
  expect(await view(id, 'miho')).toMatchObject({
    status: 'sealed',
    groupMembers: [{ status: 'active' }, { status: 'active' }],
  });
});
