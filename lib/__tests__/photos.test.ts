import { afterAll, beforeEach, expect, it } from 'vitest';
import { closeDatabase } from '../database';
import store from '../store';

afterAll(closeDatabase);
beforeEach(async () => {
  await store.reset();
});

const letter = {
  habitId: 'run',
  authorType: 'self',
  title: '明日へ',
  body: '今日の記録',
  openAfterDays: 1,
};

it('写真なしを選べて、添付時は開封まで写真の有無だけを返す', async () => {
  expect(await store.createCapsule(letter)).toMatchObject({ hasPhoto: false });
  const photo = '/photos/photo-3.svg';
  const sealed = await store.createCapsule({ ...letter, photo });
  expect(sealed).toMatchObject({ status: 'sealed', hasPhoto: true });
  expect(sealed).not.toHaveProperty('photo');
  await store.advance(1);
  const locked = (await store.capsules()).find(({ id }) => id === sealed.id);
  expect(locked).toMatchObject({ status: 'locked', hasPhoto: true });
  expect(locked).not.toHaveProperty('photo');
});

it('許可外の写真や対象外の種類への添付は400', async () => {
  for (const photo of [
    '/photos/photo-4.svg',
    'https://example.com/photo.svg',
    '',
    null,
  ])
    await expect(
      store.createCapsule({ ...letter, photo }),
    ).rejects.toMatchObject({ status: 400 });
  const photo = '/photos/photo-1.svg';
  for (const kind of ['milestone', 'graduation'])
    await expect(
      store.createCapsule({ ...letter, photo, kind }),
    ).rejects.toMatchObject({ status: 400 });
  await expect(
    store.createGroupCapsule({ ...letter, days: 1, memberIds: ['aoi'], photo }),
  ).rejects.toMatchObject({ status: 400 });
});
