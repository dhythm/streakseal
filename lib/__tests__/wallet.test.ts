import { afterAll, beforeEach, expect, it } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

afterAll(closeDatabase);
beforeEach(async () => {
  await store.reset();
});

it('他人のチェックインとガチャは自分の残高・履歴・レポートに影響しない', async () => {
  const mine = await store.wallet();
  const report = await store.report('week');
  await withActor('miho', async () => {
    expect(await store.wallet()).toMatchObject({
      spins: 0,
      freeze: 0,
      advance: 0,
      hint: 0,
      log: [],
    });
    const habit = await store.createHabit({ name: '散歩', frequency: 'daily' });
    await store.checkin(habit.id);
    expect((await store.wallet()).spins).toBe(1);
    await store.spin();
    expect(await store.gachaHistory()).toHaveLength(1);
  });
  expect(await store.wallet()).toEqual(mine);
  expect(await store.gachaHistory()).toEqual([]);
  expect((await store.report('week')).totals.tickets).toEqual(
    report.totals.tickets,
  );
});

it('別ユーザーが時計を進めても前倒しの30周期達成券は習慣の所有者に入る', async () => {
  const backup = await store.exportData();
  const habit = backup.habits.find(({ id }) => id === 'miho-book')!;
  const days = Array.from({ length: 29 }, (_, index) =>
    new Date(Date.parse(backup.exportedAt) - (28 - index) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  habit.createdDate = days[0];
  backup.checkins[habit.id] = days;
  backup.wallets.miho.advance = 1;
  await store.importData(backup);
  await withActor('miho', () => store.advanceCheckin(habit.id));
  await store.advance(1);
  expect((await store.wallet()).freeze).toBe(backup.wallets.me.freeze);
  const settled = await withActor('miho', store.wallet);
  expect(settled).toMatchObject({ freeze: 1, advance: 0 });
  expect(settled.log[0]).toMatchObject({
    ticket: 'freeze',
    action: 'gain',
    label: '読書の30周期達成',
  });
});

it('フォローのどちら向きでも1枚譲れ、双方の履歴と受取人の未読通知に残る', async () => {
  await store.giftFreeze({ toUserId: 'miho' });
  const sent = await store.wallet();
  expect(sent.freeze).toBe(1);
  expect(sent.log[0]).toMatchObject({
    ticket: 'freeze',
    action: 'use',
    label: 'ミホさんにお休み券を譲った',
  });
  const received = '自分さんからお休み券をもらった';
  await withActor('miho', async () => {
    expect(await store.wallet()).toMatchObject({
      freeze: 1,
      log: [{ ticket: 'freeze', action: 'gain', label: received }],
      recipients: [{ id: 'me' }],
    });
    expect(await store.notifications()).toMatchObject({
      unread: 1,
      items: [{ type: 'gift', text: received, read: false }],
    });
    await store.giftFreeze({ toUserId: 'me' });
    expect((await store.wallet()).freeze).toBe(0);
  });
  expect((await store.wallet()).freeze).toBe(2);
  const backup = await store.exportData();
  await store.reset();
  await store.importData(backup);
  expect(await store.exportData()).toEqual(backup);
});

it('上限・残高不足・無関係な相手・自分への譲渡では何も変更しない', async () => {
  const backup = await store.exportData();
  backup.wallets.miho.freeze = (await store.wallet()).limits.freeze;
  await store.importData(backup);
  for (const toUserId of ['miho', 'aoi', 'me', 'unknown'])
    await expect(store.giftFreeze({ toUserId })).rejects.toMatchObject({
      status: 400,
    });
  await expect(
    withActor('kenji', () => store.giftFreeze({ toUserId: 'me' })),
  ).rejects.toMatchObject({ status: 400 });
  expect(await store.exportData()).toEqual(backup);
});

it('v2バックアップの残高・チケット履歴・ガチャ履歴はmeだけに引き継ぐ', async () => {
  await store.spin();
  const { wallets, ticketLogs, gachaLogs, ...rest } = await store.exportData();
  await store.giftFreeze({ toUserId: 'miho' });
  await store.importData({
    ...rest,
    version: 2,
    currentUserId: 'miho',
    wallet: wallets.me,
    ticketLog: ticketLogs.me,
    gachaLog: gachaLogs.me,
  });
  expect(await store.wallet()).toMatchObject({
    ...wallets.me,
    log: ticketLogs.me,
  });
  expect(await store.gachaHistory()).toEqual(gachaLogs.me);
  await withActor('miho', async () => {
    expect(await store.wallet()).toMatchObject({
      spins: 0,
      freeze: 0,
      advance: 0,
      hint: 0,
      log: [],
    });
    expect(await store.gachaHistory()).toEqual([]);
  });
});
