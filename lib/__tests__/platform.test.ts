import { afterAll, beforeEach, expect, it } from 'vitest';
import { closeDatabase } from '../database';
import store from '../store';
import { withActor } from '../auth';

afterAll(closeDatabase);
beforeEach(async () => {
  await store.reset();
});

it('習慣は指定した公開範囲・カテゴリで作成され、移動は所有者内で完結する', async () => {
  const input = { name: '新しい習慣', frequency: 'daily' };
  await expect(
    store.createHabit({ ...input, category: null }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    store.createHabit({ ...input, visibility: 'invalid' }),
  ).rejects.toMatchObject({ status: 400 });
  const created = await store.createHabit(input);
  expect(created).toMatchObject({ visibility: 'public', category: 'その他' });
  const before = (await store.exportData()).habits.map((habit) => habit.id);
  await store.moveHabit(created.id, 'up');
  expect((await store.exportData()).habits.map((habit) => habit.id)).toEqual(
    before.map((id) =>
      id === 'early' ? created.id : id === created.id ? 'early' : id,
    ),
  );
  expect(
    await store.createHabit({
      ...input,
      visibility: 'private',
      category: '仕事',
    }),
  ).toMatchObject({ visibility: 'private', category: '仕事' });
});

it('発見は他人の公開中の習慣だけを継続順に返し、名前・所有者・カテゴリ・頻度で絞れる', async () => {
  expect((await store.discover()).map((item) => item.habitId)).toEqual([
    'kenji-gym',
    'miho-book',
    'sora-study',
    'aoi-piano',
    'miho-knit',
    'aoi-diary',
  ]);
  expect(
    await store.discover({ q: 'ミホ', frequency: 'weekly', category: '創作' }),
  ).toMatchObject([{ habitId: 'miho-knit', status: 'active' }]);
  expect(await store.discover({ q: '日記' })).toMatchObject([
    { habitId: 'aoi-diary', status: 'broken' },
  ]);
  expect(await store.discover({ q: '運動' })).toMatchObject([
    { habitId: 'kenji-gym', checkedCurrentPeriod: true },
  ]);
  await expect(store.discover({ frequency: 'invalid' })).rejects.toMatchObject({
    status: 400,
  });
  await expect(store.discover({ category: '' })).rejects.toMatchObject({
    status: 400,
  });
});

it('応援は冪等で、発見と所有者の習慣一覧に同じ件数が表示される', async () => {
  const expected = { habitId: 'aoi-piano', cheerCount: 2, cheeredByMe: true };
  expect(await store.cheer('aoi-piano')).toEqual(expected);
  expect(await store.cheer('aoi-piano')).toEqual(expected);
  expect(await store.discover({ q: 'ピアノ' })).toMatchObject([expected]);
  expect(
    (await store.discover({ q: 'ピアノ' }))[0].latestCheerComment,
  ).toBeUndefined();
  await expect(store.cheer('run')).rejects.toMatchObject({ status: 400 });
  await expect(store.cheer('sora-weight')).rejects.toMatchObject({
    status: 400,
  });
  expect(await withActor('aoi', store.habits)).toContainEqual(
    expect.objectContaining({ id: 'aoi-piano', cheerCount: 2 }),
  );
});

it('最新の応援コメントを発見・プロフィール・ホームに表示し、更新しても件数と通知は増えない', async () => {
  const id = 'aoi-piano';
  await store.follow('aoi');
  await store.cheer(id, { comment: '  続けてね  ' });
  expect((await store.discover({ q: 'ピアノ' }))[0].latestCheerComment).toEqual(
    {
      fromUserName: '自分',
      comment: '続けてね',
      date: (await store.state()).today,
    },
  );
  await withActor('sora', () =>
    store.cheer(id, { comment: '楽しみにしています' }),
  );
  expect(
    (await store.discover({ q: 'ピアノ' }))[0].latestCheerComment?.comment,
  ).toBe('楽しみにしています');
  await store.cheer(id, { comment: '  練習おつかれさま  ' });
  await store.cheer(id);
  await withActor('kenji', () => store.cheer(id, { comment: '   ' }));
  const latest = {
    fromUserName: '自分',
    comment: '練習おつかれさま',
    date: (await store.state()).today,
  };
  const views = [
    (await store.discover({ q: 'ピアノ' }))[0],
    (await store.userProfile('aoi')).habits.find(
      (habit) => habit.habitId === id,
    ),
    (await withActor('aoi', store.habits)).find((habit) => habit.id === id),
  ];
  for (const view of views)
    expect(view).toMatchObject({ cheerCount: 3, latestCheerComment: latest });
  const events = (await store.feed()).items.filter(
    (item) => item.habitId === id && item.type === 'cheered',
  );
  expect(events.map((item) => item.comment)).toEqual(
    expect.arrayContaining([latest.comment, '楽しみにしています', undefined]),
  );
  const notices = (await withActor('aoi', store.notifications)).items.filter(
    (item) => item.type === 'cheer' && item.text.startsWith('自分さん'),
  );
  expect(notices.map((item) => item.text)).toEqual([
    '自分さんが「ピアノの練習」を応援しました',
  ]);
});

it('フィードはフォロー中の公開習慣の開始・開封・応援を日付降順で返す', async () => {
  const { items } = await store.feed();
  expect(items.every((item) => ['miho', 'kenji'].includes(item.userId))).toBe(
    true,
  );
  const dates = items.map((item) => item.date);
  expect(dates).toEqual([...dates].sort().reverse());
  expect(items.filter((item) => item.habitId === 'miho-book')).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: 'started',
        text: '「読書」を始めました',
      }),
      expect.objectContaining({
        type: 'opened',
        text: '「節目カプセル：10日継続」を開封しました',
      }),
      expect.objectContaining({
        type: 'cheered',
        text: 'あおいさんが「読書」を応援しました',
      }),
    ]),
  );
  await withActor('miho', async () => {
    await store.setHabitVisibility('miho-book', 'private');
    await store.setHabitArchived('miho-knit', true);
  });
  expect(
    (await store.feed()).items.every((item) => item.userId === 'kenji'),
  ).toBe(true);
  expect(await store.discover({ q: 'ミホ' })).toEqual([]);
});

it('自分のプロフィールでも公開中の習慣だけを一覧と統計に含める', async () => {
  const profile = await store.userProfile('me');
  expect(profile.habits.map((habit) => habit.habitId)).toEqual([
    'run',
    'english',
  ]);
  expect(profile).toMatchObject({
    isCurrent: true,
    following: 2,
    followers: 0,
    stats: { totalCheckedPeriods: 51, openedMilestones: 1, openedCapsules: 2 },
  });
  await store.setHabitVisibility('run', 'private');
  expect((await store.userProfile('me')).stats).toEqual({
    totalCheckedPeriods: 11,
    openedMilestones: 0,
    openedCapsules: 1,
  });
  await store.setHabitArchived('english', true);
  expect(await store.userProfile('me')).toMatchObject({
    habits: [],
    stats: { totalCheckedPeriods: 0, openedMilestones: 0, openedCapsules: 0 },
  });
});

it('プロフィールは発見と同じカードを返し、閲覧者とフォロー変更を反映する', async () => {
  const cards = await store.discover({ q: 'ミホ' });
  const profile = await store.userProfile('miho');
  expect(profile).toMatchObject({
    user: { id: 'miho', name: 'ミホ' },
    isCurrent: false,
    followers: 1,
    following: 0,
    followedByMe: true,
  });
  expect(profile.habits).toHaveLength(cards.length);
  expect(profile.habits).toEqual(expect.arrayContaining(cards));
  const guest = await withActor(null, () => store.userProfile('miho'));
  expect(guest.followedByMe).toBe(false);
  expect(
    guest.habits.every((habit) => !habit.cheeredByMe && !habit.followedByMe),
  ).toBe(true);
  await store.unfollow('miho');
  expect(await store.userProfile('miho')).toMatchObject({
    followers: 0,
    followedByMe: false,
  });
  expect((await store.userProfile('me')).following).toBe(1);
});

it('存在しないプロフィールは404を返す', async () => {
  await expect(store.userProfile('missing')).rejects.toMatchObject({
    status: 404,
  });
});

it('フォローと解除は冪等で、集計とフィードに反映される', async () => {
  for (let repeat = 0; repeat < 2; repeat++)
    expect(await store.follow('aoi')).toMatchObject({
      followers: 1,
      followedByMe: true,
    });
  expect((await store.feed()).following.map((user) => user.id)).toEqual([
    'miho',
    'kenji',
    'aoi',
  ]);
  for (let repeat = 0; repeat < 2; repeat++)
    expect(await store.unfollow('aoi')).toMatchObject({
      followers: 0,
      followedByMe: false,
    });
  expect((await store.feed()).following.map((user) => user.id)).toEqual([
    'miho',
    'kenji',
  ]);
  await expect(store.follow('me')).rejects.toMatchObject({ status: 400 });
  await expect(store.unfollow('me')).rejects.toMatchObject({ status: 400 });
});

it('ログイン中は自分の習慣だけを扱え、トークンによる返信は可能', () =>
  withActor('miho', async () => {
    expect(await store.users()).toMatchObject({
      currentUserId: 'miho',
    });
    expect((await store.habits()).map((item) => item.id)).toEqual([
      'miho-book',
      'miho-knit',
    ]);
    expect(
      (await store.report('month')).perHabit.map((item) => item.habitId),
    ).toEqual(['miho-book', 'miho-knit']);
    expect(
      (await store.capsules()).every((item) =>
        item.habitId.startsWith('miho-'),
      ),
    ).toBe(true);
    expect(await store.supportRequests()).toEqual([]);
    for (const operation of [
      () => store.checkin('run'),
      () => store.applyFreeze('run'),
      () => store.advanceCheckin('run'),
      () => store.moveHabit('run', 'up'),
      () => store.setHabitArchived('run', true),
      () => store.setHabitVisibility('run', 'private'),
      () => store.createCapsule({ habitId: 'run' }),
      () => store.openCapsule('letter-a'),
      () => store.useHint('letter-a'),
      () => store.createSupportRequest({ habitId: 'run' }),
    ])
      await expect(operation()).rejects.toMatchObject({ status: 403 });
    const reply = await store.respondSupportRequest('demo-request', {
      authorName: 'ミホ',
      title: '応援',
      body: '秘密',
      openAfterDays: 7,
    });
    expect(reply).toMatchObject({ habitId: 'english', status: 'sealed' });
    expect(reply).not.toHaveProperty('body');
  }));

it('v2バックアップでユーザー・フォロー・応援は復元し、選択は復元しない', async () => {
  const backup = await withActor('sora', async () => {
    await store.follow('miho');
    await store.cheer('miho-knit');
    return store.exportData();
  });
  expect(backup.version).toBe(2);
  await store.reset();
  await store.importData(JSON.parse(JSON.stringify(backup)));
  expect(await store.exportData()).toEqual({ ...backup, currentUserId: 'me' });
  for (const invalid of [
    { users: [] },
    { users: [...backup.users, backup.users[0]] },
    { currentUserId: 'missing' },
    { habits: [{ ...backup.habits[0], ownerId: 'missing' }] },
    { follows: [...backup.follows, backup.follows[0]] },
    { follows: [{ followerId: 'me', followeeId: 'me' }] },
    { cheers: [...backup.cheers, backup.cheers[0]] },
    { cheers: [{ ...backup.cheers[0], date: '2025-02-30' }] },
  ])
    await expect(
      store.importData({ ...backup, ...invalid }),
    ).rejects.toMatchObject({ status: 400 });
  expect(await store.exportData()).toEqual({ ...backup, currentUserId: 'me' });
  await store.importData({ ...backup, currentUserId: undefined });
  expect((await store.users()).currentUserId).toBe('me');
});
