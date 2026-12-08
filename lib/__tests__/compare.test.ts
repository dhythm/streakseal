import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2025-08-30T12:00:00Z'));
  await store.reset();
});
afterEach(() => vi.useRealTimers());
afterAll(closeDatabase);

async function asNewUser(run: () => Promise<void>) {
  const { user } = await store.signIn({
    provider: 'google',
    name: '比較テスト',
  });
  await withActor(user.id, run);
}

it.each([
  ['month', '2025-08-01'],
  ['week', '2025-08-25'],
] as const)(
  '%s：両期間の自分の記録をそれぞれの末日時点で集計する',
  async (unit, startDate) => {
    await asNewUser(async () => {
      const habit = await store.createHabit({
        name: '読書',
        frequency: 'daily',
      });
      const capsule = await store.createCapsule({
        habitId: habit.id,
        title: '手紙',
        body: '本文',
        authorType: 'self',
        openAfterDays: 1,
      });
      await store.checkin(habit.id);
      await store.advance(1);
      await store.checkin(habit.id);
      await store.openCapsule(capsule.id);
      await store.advance(1);
      await store.checkin(habit.id);
      await store.advance(1);
      expect(await store.compare(unit)).toEqual({
        unit,
        current: {
          startDate: '2025-09-01',
          endDate: '2025-09-02',
          checkedPeriods: 1,
          achievementRate: 0.5,
          openedCapsules: 0,
          bestStreak: 3,
        },
        previous: {
          startDate,
          endDate: '2025-08-31',
          checkedPeriods: 2,
          achievementRate: 1,
          openedCapsules: 1,
          bestStreak: 2,
        },
      });
    });
  },
);

it('前期に自分の記録がなく、今期に対象曜日がなければ割合も返さない', async () => {
  await asNewUser(async () => {
    await store.createHabit({
      name: '水曜の読書',
      frequency: 'weekdays',
      weekdays: [3],
    });
    await store.advance(2);
    expect(await store.compare('month')).toMatchObject({
      current: { achievementRate: null, checkedPeriods: 0, bestStreak: 0 },
      previous: null,
    });
  });
});
