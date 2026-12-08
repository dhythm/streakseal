import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { closeDatabase } from '../database';
import { next, periodKey, periodsBetween } from '../domain';
import store from '../store';

const weekdays = [1, 3, 5];
const monday = '2025-02-03';
const input = { name: '読書', frequency: 'weekdays', weekdays };
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${monday}T12:00:00Z`));
  await store.reset();
});
afterEach(() => vi.useRealTimers());
afterAll(closeDatabase);

it('日付を周期キーにし、残り周期は開始日を含み終了日を除いた期日数になる', () => {
  expect(periodKey('2025-02-04', 'weekdays', weekdays)).toBe('2025-02-04');
  expect(next(monday, 'weekdays', weekdays)).toBe('2025-02-05');
  expect(next('2025-02-07', 'weekdays', weekdays)).toBe('2025-02-10');
  expect(periodsBetween(monday, '2025-02-18', 'weekdays', weekdays)).toBe(7);
  expect(periodsBetween('2025-02-08', '2025-02-10', 'weekdays', weekdays)).toBe(
    0,
  );
});

it('指定曜日を検証・正規化して保存し、他の頻度には保存しない', async () => {
  for (const invalid of [
    undefined,
    [],
    [7],
    [-1],
    [1.5],
    ['1'],
    Array(8).fill(1),
  ]) {
    await expect(
      store.createHabit({ ...input, weekdays: invalid }),
    ).rejects.toMatchObject({ status: 400 });
  }
  const { id } = await store.createHabit({ ...input, weekdays: [5, 1, 3, 1] });
  const daily = await store.createHabit({ ...input, frequency: 'daily' });
  const backup = await store.exportData();
  expect(backup.habits.find((habit) => habit.id === id)?.weekdays).toEqual(
    weekdays,
  );
  expect(
    backup.habits.find((habit) => habit.id === daily.id),
  ).not.toHaveProperty('weekdays');
});

it('火曜はチェックインできず、水曜の欠けだけをお休み券でカバーできる', async () => {
  const { id } = await store.createHabit(input);
  expect(await store.checkin(id)).toMatchObject({
    currentStreak: 1,
    periodRemainingDays: 0,
  });
  await store.advance(1);
  await expect(store.checkin(id)).rejects.toMatchObject({ status: 400 });
  const view = () =>
    store.habits().then((habits) => habits.find((habit) => habit.id === id));
  expect(await view()).toMatchObject({
    currentStreak: 1,
    isDueToday: false,
    periodRemainingDays: 1,
    timeline: [{ periodKey: monday, state: 'done' }],
  });
  await store.advance(2);
  expect(await view()).toMatchObject({
    status: 'broken',
    brokePeriod: '2025-02-05',
    currentStreak: 0,
  });
  await expect(store.applyFreeze(id, '2025-02-04')).rejects.toMatchObject({
    status: 400,
  });
  expect(await store.applyFreeze(id)).toMatchObject({
    status: 'active',
    currentStreak: 2,
    frozenPeriods: ['2025-02-05'],
  });
});

it('指定外の日に作成しても最初の期日から始まり、前倒しもその日に計上される', async () => {
  await store.advance(1);
  const habit = await store.createHabit(input);
  expect(habit).toMatchObject({
    status: 'active',
    currentStreak: 0,
    timeline: [],
  });
  expect(await store.advanceCheckin(habit.id)).toMatchObject({
    currentStreak: 0,
    precheckedPeriods: ['2025-02-05'],
  });
  await store.advance(1);
  expect(await store.checkin(habit.id)).toMatchObject({
    currentStreak: 1,
    timeline: [{ periodKey: '2025-02-05', state: 'advance' }],
  });
});

it('手紙の開封日は暦日で決まり、欠けた期日をカバーすると開けられる', async () => {
  const habit = await store.createHabit(input);
  const capsule = await store.createCapsule({
    habitId: habit.id,
    title: '明日へ',
    body: '本文',
    authorType: 'self',
    openAfterDays: 1,
  });
  expect(capsule).toMatchObject({
    openDate: '2025-02-04',
    remainingPeriods: 1,
  });
  await store.advance(1);
  expect(
    (await store.capsules()).find((item) => item.id === capsule.id),
  ).toMatchObject({ status: 'locked', missedCount: 1 });
  await store.applyFreeze(habit.id);
  expect(
    (await store.capsules()).find((item) => item.id === capsule.id),
  ).toMatchObject({ status: 'openable' });
});
