import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import { seasonTheme } from '../seasons';
import store from '../store';

beforeEach(async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2028-02-28T12:00:00Z'));
  await store.reset();
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(closeDatabase);

it('暦月でテーマが決まり年が変わっても同じテーマになる', async () => {
  const titles = Array.from(
    { length: 12 },
    (_, index) => seasonTheme(index + 1).title,
  );
  expect(new Set(titles).size).toBe(12);
  expect(await store.season()).toMatchObject({
    month: '2028-02',
    theme: seasonTheme(2),
  });
  expect((await store.season('2027-12')).theme.title).toBe('体を動かす');
  await expect(store.season('2028-13')).rejects.toMatchObject({ status: 400 });
});

it('参加の紐づけを保存し、公開中の挑戦だけを他の人に表示する', async () => {
  const habit = await store.createHabit({ name: '散歩', frequency: 'daily' });
  await expect(
    withActor('miho', () => store.joinSeason(habit.id)),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    withActor(null, () => store.joinSeason(habit.id)),
  ).rejects.toMatchObject({ status: 401 });
  expect(await store.joinSeason(habit.id)).toMatchObject({
    seasonMonth: '2028-02',
  });
  await expect(store.joinSeason(habit.id)).rejects.toMatchObject({
    status: 400,
  });
  const hidden = await store.createHabit({
    name: '日記',
    frequency: 'daily',
    visibility: 'private',
    joinSeason: true,
  });
  const archived = await store.createHabit({
    name: '筋トレ',
    frequency: 'daily',
    joinSeason: true,
  });
  await store.setHabitArchived(archived.id, true);
  expect((await store.season()).myHabits).toContainEqual({
    id: hidden.id,
    name: hidden.name,
    joined: true,
  });
  const publicView = await withActor(null, () => store.season());
  expect(publicView.myHabits).toEqual([]);
  expect(publicView.participants.map((item) => item.habitId)).toEqual([
    habit.id,
  ]);
});

it('うるう年の月末時点で判定し、翌月の再参加後も持ち主ごとの記録が残る', async () => {
  const create = (name: string, frequency: string) =>
    store.createHabit({ name, frequency, joinSeason: true });
  const active = await create('散歩', 'daily');
  await store.checkin(active.id);
  await create('読書', 'monthly');
  await withActor('miho', () => create('片づけ', 'daily'));
  await store.advance(2);
  await store.joinSeason(active.id);
  expect((await store.season()).participants[0]).toMatchObject({
    habitId: active.id,
    status: 'broken',
  });
  const previous = await store.season('2028-02');
  expect(previous.summary).toEqual({
    participantCount: 2,
    achievers: [{ userName: '自分', habitName: '散歩' }],
  });
});
