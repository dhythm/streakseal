import { afterAll, beforeEach, expect, it } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

afterAll(closeDatabase);
beforeEach(async () => {
  await store.reset();
});
const letter = {
  habitId: 'run',
  authorType: 'self',
  title: '秘密の題名',
  body: '秘密の手紙',
  recipientId: 'aoi',
};

it('実在する自分以外の宛先と、自分の習慣だけを指定できる', async () => {
  for (const recipientId of ['me', 'missing', '', null, 7])
    await expect(
      store.createCapsule({ ...letter, openAfterDays: 1, recipientId }),
    ).rejects.toMatchObject({ status: 400 });
  await expect(
    store.createCapsule({ ...letter, habitId: 'miho-book', openAfterDays: 1 }),
  ).rejects.toMatchObject({ status: 403 });
});

it('未達の記念日は題名も本文も漏らさず、未達・救済の遷移ごとに宛先だけに通知する', async () => {
  const tomorrow = new Date(Date.parse((await store.state()).today) + 86400000)
    .toISOString()
    .slice(0, 10);
  const photo = '/photos/photo-2.svg';
  const sealed = await store.createCapsule({
    ...letter,
    openOnDate: tomorrow,
    photo,
  });
  const { id } = sealed;
  expect(sealed).toMatchObject({ status: 'sealed', hasPhoto: true });
  expect(sealed).not.toHaveProperty('photo');
  const backup = await store.exportData();
  await store.reset();
  await store.importData(backup);
  await store.advance(1);
  await store.advance(0);
  const inbox = () => withActor('aoi', store.notifications);
  const view = (await withActor('aoi', store.capsules)).find(
    (item) => item.id === id,
  );
  expect(view).toMatchObject({
    status: 'locked',
    undelivered: true,
    hasPhoto: true,
    openDate: tomorrow,
    promise: { fromUserName: '自分', toUserName: 'あおい' },
  });
  expect(view).not.toHaveProperty('title');
  expect(view).not.toHaveProperty('body');
  expect(view).not.toHaveProperty('photo');
  expect((await inbox()).items).toMatchObject([
    { type: 'promise', text: expect.stringContaining('届きませんでした') },
  ]);
  expect((await store.capsules()).find((item) => item.id === id)).toMatchObject(
    { status: 'locked', title: letter.title },
  );
  await expect(
    withActor('aoi', () => store.openCapsule(id)),
  ).rejects.toMatchObject({ status: 409 });
  await store.applyFreeze('run');
  await store.advance(0);
  expect((await inbox()).items).toMatchObject([
    { type: 'promise', text: expect.stringContaining('開封できます') },
    { type: 'promise' },
  ]);
  expect(JSON.stringify(await inbox())).not.toContain(letter.title);
  expect(JSON.stringify(await inbox())).not.toContain(letter.body);
  expect(
    (await store.notifications()).items.some((item) => item.type === 'promise'),
  ).toBe(false);
  expect(
    (await withActor('miho', store.capsules)).some((item) => item.id === id),
  ).toBe(false);
  await expect(
    withActor('miho', () => store.openCapsule(id)),
  ).rejects.toMatchObject({ status: 403 });
  expect(await withActor('aoi', () => store.openCapsule(id))).toMatchObject({
    status: 'opened',
    body: letter.body,
    photo,
  });
});
