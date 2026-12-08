import { afterAll, beforeEach, expect, it } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

afterAll(closeDatabase);
beforeEach(async () => {
  await store.reset();
});

it('応援とフォローはそれぞれ一度だけ宛先に届き、同日の新着が先頭になる', async () => {
  await store.cheer('aoi-piano');
  await store.cheer('aoi-piano');
  await store.follow('aoi');
  await store.follow('aoi');
  const inbox = await withActor('aoi', store.notifications);
  expect(inbox).toMatchObject({
    unread: 2,
    items: [
      {
        userId: 'aoi',
        type: 'follow',
        text: '自分さんがあなたをフォローしました',
        read: false,
      },
      {
        userId: 'aoi',
        type: 'cheer',
        habitId: 'aoi-piano',
        date: (await store.state()).today,
        read: false,
      },
    ],
  });
  expect(await store.notifications()).toEqual({ items: [], unread: 0 });
  const backup = await store.exportData();
  await store.reset();
  await store.importData(backup);
  expect(await withActor('aoi', store.notifications)).toEqual(inbox);
});

it('一覧外も含む自分の全通知だけを既読化し、未ログイン操作を拒否する', async () => {
  const backup = await store.exportData();
  backup.notifications = Array.from({ length: 53 }, (_, index) => ({
    id: `notice-${index}`,
    userId: index ? 'me' : 'aoi',
    date: backup.exportedAt,
    type: 'follow',
    text: 'フォローされました',
    read: false,
  }));
  await store.importData(backup);
  const before = await store.notifications();
  expect(before.unread).toBe(52);
  expect(before.items).toHaveLength(50);
  await store.markNotificationsRead();
  const after = await store.notifications();
  expect(after.unread).toBe(0);
  expect(after.items.every((item) => item.read)).toBe(true);
  expect((await withActor('aoi', store.notifications)).unread).toBe(1);
  for (const operation of [store.notifications, store.markNotificationsRead])
    await expect(withActor(null, operation)).rejects.toMatchObject({
      status: 401,
    });
});

it('時計とチェックインで開封可能になったときだけ、本文を含めず通知する', async () => {
  const { id } = await store.createHabit({ name: '日課', frequency: 'daily' });
  await store.createCapsule({
    habitId: id,
    title: '明日の自分へ',
    body: '秘密の本文',
    authorType: 'self',
    openAfterDays: 1,
  });
  for (let day = 1; day <= 9; day++) {
    await store.checkin(id);
    await store.advance(1);
  }
  await store.checkin(id);
  await store.checkin(id);
  await store.advance(0);
  const items = (await store.notifications()).items.filter(
    (item) => item.habitId === id,
  );
  expect(items).toMatchObject([
    { type: 'milestone' },
    { type: 'openable', text: '「明日の自分へ」が開封できるようになりました' },
  ]);
  expect(JSON.stringify(items)).not.toContain('秘密の本文');
});
