import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2025-02-01T12:00:00Z'));
  await store.reset();
});
afterEach(() => vi.useRealTimers());
afterAll(closeDatabase);

const create = (visibility = 'public') =>
  store.createHabit({ name: '散歩', frequency: 'daily', visibility });

it('卒業日の記録と本文を開封済みで保存し、公開プロフィールにも残す', async () => {
  const { id } = await create();
  const before = await store.userProfile('me');
  await store.checkin(id);
  await store.advance(2);
  await store.checkin(id);
  expect(await store.graduate(id, { message: 'また歩こう。' })).toMatchObject({
    graduated: true,
    graduatedAt: '2025-02-03',
    archived: false,
  });
  await store.advance(2);
  await store.importData(await store.exportData());
  const opened = (await store.capsules()).filter(
    (item) => item.status === 'opened' && item.kind === 'graduation',
  );
  expect(opened).toMatchObject([
    {
      habitId: id,
      openedDate: '2025-02-03',
      title: '卒業カプセル：散歩',
      body: 'また歩こう。',
      graduationRecord: { checkedPeriods: 2, maxStreak: 1 },
    },
  ]);
  const profile = await withActor(null, () => store.userProfile('me'));
  expect(
    profile.habits.find((habit) => habit.habitId === id)?.graduation,
  ).toMatchObject({ body: 'また歩こう。', checkedPeriods: 2, maxStreak: 1 });
  expect(profile.stats.totalCheckedPeriods).toBe(
    before.stats.totalCheckedPeriods + 2,
  );
});

it('記録がなくても卒業でき、非公開の卒業証書は本人だけに見える', async () => {
  const { id } = await create('private');
  await store.graduate(id, {});
  expect(
    (await store.capsules()).find((item) => item.kind === 'graduation'),
  ).toMatchObject({
    body: '『散歩』を0周期続けて卒業しました。',
    graduationRecord: { checkedPeriods: 0, maxStreak: 0 },
  });
  expect(
    (await store.userProfile('me')).habits.some(
      (habit) => habit.habitId === id,
    ),
  ).toBe(false);
  expect(
    (await withActor('miho', () => store.capsules())).some(
      (item) => item.habitId === id,
    ),
  ).toBe(false);
  const backup = await withActor('miho', () => store.exportData());
  expect(
    backup.capsules.some(
      (item) => item.habitId === id && item.kind === 'graduation',
    ),
  ).toBe(false);
  await store.importData(backup);
  expect(
    (await store.capsules()).some(
      (item) => item.habitId === id && item.kind === 'graduation',
    ),
  ).toBe(true);
});

it('卒業後はチェックイン・券・復活戦・再卒業・アーカイブができない', async () => {
  const { id } = await create();
  await store.graduate(id);
  for (const operation of [
    store.checkin,
    store.applyFreeze,
    store.advanceCheckin,
    store.revive,
    store.graduate,
    (id: string) => store.setHabitArchived(id, true),
  ]) {
    await expect(operation(id)).rejects.toMatchObject({ status: 400 });
  }
  expect(
    (await store.capsules()).filter((item) => item.kind === 'graduation'),
  ).toHaveLength(1);
});

it('他人の習慣とアーカイブ済みの習慣は卒業できない', async () => {
  const { id } = await create();
  await expect(
    withActor('miho', () => store.graduate(id)),
  ).rejects.toMatchObject({ status: 403 });
  await store.setHabitArchived(id, true);
  await expect(store.graduate(id)).rejects.toMatchObject({ status: 400 });
});
