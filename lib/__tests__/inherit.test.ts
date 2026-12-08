import { afterAll, beforeEach, expect, it } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

afterAll(closeDatabase);
beforeEach(async () => {
  await store.reset();
});

it('曜日指定と由来だけを受け継ぎ、新しい記録と節目を作る', async () => {
  const today = new Date((await store.state()).today).getUTCDay();
  const source = await withActor('aoi', () =>
    store.createHabit({
      name: 'デッサン',
      frequency: 'weekdays',
      category: '創作',
      weekdays: [today, (today + 1) % 7],
    }),
  );
  await withActor('aoi', () => store.checkin(source.id));
  await withActor('aoi', () =>
    store.createCapsule({
      habitId: source.id,
      title: '未来へ',
      body: '元の持ち主の手紙',
      authorType: 'self',
      openAfterDays: 7,
    }),
  );
  await store.advance(2);
  const created = await store.inheritHabit(source.id);
  const lineage = {
    fromUserId: 'aoi',
    fromUserName: 'あおい',
    fromHabitId: source.id,
    fromHabitName: source.name,
    originalMaxStreak: 1,
    generation: 1,
  };
  expect(created.id).not.toBe(source.id);
  expect(created).toMatchObject({
    name: source.name,
    frequency: source.frequency,
    category: source.category,
    weekdays: source.weekdays,
    currentStreak: 0,
    maxStreak: 0,
    status: 'active',
    lineage,
  });
  const backup = await store.exportData();
  const copies = backup.capsules.filter((item) => item.habitId === created.id);
  const milestones = backup.capsules
    .filter((item) => item.kind === 'milestone')
    .filter((item) => item.habitId === source.id);
  expect(milestones.length).toBeGreaterThan(0);
  expect(copies).toEqual(
    milestones.map(({ milestoneTarget }) =>
      expect.objectContaining({
        kind: 'milestone',
        milestoneTarget,
        openedDate: null,
      }),
    ),
  );
  await store.importData(backup);
  expect(await store.habits()).toContainEqual(created);
  expect((await store.userProfile('me')).habits).toContainEqual(
    expect.objectContaining({ habitId: created.id, lineage }),
  );
  expect(await withActor('aoi', store.discover)).toContainEqual(
    expect.objectContaining({ habitId: created.id, lineage }),
  );
  expect((await withActor('aoi', store.notifications)).items).toContainEqual(
    expect.objectContaining({
      type: 'inherit',
      habitId: source.id,
      read: false,
      text: '自分さんがあなたの『デッサン』を引き継ぎました',
    }),
  );
});

it('継続中・自分・非公開の挑戦を拒否する', async () => {
  await expect(store.inheritHabit('miho-book')).rejects.toMatchObject({
    status: 400,
  });
  await expect(
    withActor('aoi', () => store.inheritHabit('aoi-diary')),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    withActor('aoi', () => store.inheritHabit('early')),
  ).rejects.toMatchObject({ status: 400 });
});

it('再引き継ぎでは直前の持ち主と記録を残して世代を増やす', async () => {
  const first = await store.inheritHabit('aoi-diary');
  await store.checkin(first.id);
  await store.advance(2);
  const second = await withActor('miho', () => store.inheritHabit(first.id));
  expect(second.lineage).toEqual({
    fromUserId: 'me',
    fromUserName: '自分',
    fromHabitId: first.id,
    fromHabitName: first.name,
    originalMaxStreak: 1,
    generation: 2,
  });
  expect(second.maxStreak).toBe(0);
});
