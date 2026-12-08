import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { closeDatabase } from '../database';
import store from '../store';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2025-01-31T12:00:00Z'));
  await store.reset();
});
afterEach(() => vi.useRealTimers());
afterAll(closeDatabase);

const create = () => store.createHabit({ name: '読書', frequency: 'daily' });

it('今周期をチェックインすると復活でき、修復が履歴とタイムラインに残る', async () => {
  const { id } = await create();
  await store.checkin(id);
  await store.advance(1);
  const letter = {
    habitId: id,
    title: '手紙',
    body: '本文',
    authorType: 'self',
  };
  const lost = await store.createCapsule({ ...letter, openAfterDays: 1 });
  await store.advance(1);
  const habits = await store.habits();
  expect(habits.find((habit) => habit.id === id)).toMatchObject({
    status: 'broken',
    revival: { eligible: true, available: false },
  });
  await expect(store.revive(id)).rejects.toMatchObject({ status: 400 });
  expect(await store.checkin(id)).toMatchObject({
    revival: { available: true },
  });
  expect(
    (await store.capsules()).find((item) => item.id === lost.id)?.status,
  ).toBe('locked');
  expect(await store.revive(id)).toMatchObject({
    status: 'active',
    currentStreak: 3,
    maxStreak: 3,
    revival: { eligible: false, available: false, usedCount: 1, limit: 3 },
    timeline: [
      { state: 'done' },
      { periodKey: '2025-02-01', state: 'repair' },
      { state: 'current-done' },
    ],
  });
  await expect(store.revive(id)).rejects.toMatchObject({ status: 400 });
  const backup = await store.exportData();
  expect(backup.repairs[id]).toEqual(['2025-02-01']);
  await store.importData(backup);
  expect(
    (await store.capsules()).find((item) => item.id === lost.id),
  ).toMatchObject({
    status: 'locked',
    rescuable: false,
    firstMissedDate: '2025-02-01',
    missedCount: 1,
  });
  await expect(store.openCapsule(lost.id)).rejects.toMatchObject({
    status: 409,
  });
  for (let day = 0; day < 7; day++) {
    await store.advance(1);
    await store.checkin(id);
  }
  const milestone = await store.openCapsule(`${id}-milestone-10`);
  expect(milestone).toMatchObject({
    status: 'opened',
    history: expect.arrayContaining([
      {
        periodKey: '2025-02-01',
        viaRepair: true,
        viaFreeze: false,
        viaAdvance: false,
        checked: true,
      },
    ]),
  });
});

it('窓を過ぎた場合や他人の習慣では復活できない', async () => {
  const { id } = await create();
  await store.advance(2);
  expect(await store.checkin(id)).toMatchObject({
    revival: { eligible: false, available: false },
  });
  await expect(store.revive(id)).rejects.toMatchObject({ status: 400 });
  await expect(store.revive('aoi-piano')).rejects.toMatchObject({
    status: 403,
  });
});

it('修復は習慣ごとに通算3回まで', async () => {
  const { id } = await create();
  for (let usedCount = 1; usedCount <= 3; usedCount++) {
    await store.advance(usedCount === 1 ? 1 : 2);
    await store.checkin(id);
    expect(await store.revive(id)).toMatchObject({ revival: { usedCount } });
  }
  const other = await create();
  await store.advance(2);
  expect(await store.checkin(id)).toMatchObject({
    status: 'broken',
    revival: { eligible: false, available: false, usedCount: 3 },
  });
  await expect(store.revive(id)).rejects.toMatchObject({ status: 400 });
  expect(
    (await store.habits()).find((habit) => habit.id === other.id)?.revival
      .usedCount,
  ).toBe(0);
});

it.each([
  { frequency: 'weekly', days: 8 },
  { frequency: 'monthly', days: 19 },
  { frequency: 'weekdays', weekdays: [1, 5], days: 3 },
])('$frequency は欠けた周期の次の周期内で復活できる', async (input) => {
  const { id } = await store.createHabit({ name: '読書', ...input });
  await store.advance(input.days);
  expect(await store.checkin(id)).toMatchObject({
    revival: { available: true },
  });
  expect(await store.revive(id)).toMatchObject({
    status: 'active',
    currentStreak: 2,
  });
});

it('修復記録のない旧バックアップも取り込める', async () => {
  const { repairs, ...legacy } = await store.exportData();
  await store.importData(legacy);
  expect((await store.exportData()).repairs).toEqual(repairs);
});
