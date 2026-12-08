import { afterAll, beforeEach, expect, it } from 'vitest';
import { closeDatabase } from '../database';
import store from '../store';

afterAll(closeDatabase);
beforeEach(async () => {
  await store.reset();
});

const reply = {
  habitId: 'run',
  replyToId: 'run-milestone-10',
  authorType: 'self',
  title: 'あの日の自分へ',
  body: '今日も走りました。',
  openAfterDays: 1,
};

it('返事は封印から開封まで返信元を保持し、開封するまで本文を返さない', async () => {
  const sealed = await store.createCapsule(reply);
  expect(sealed).toMatchObject({
    status: 'sealed',
    kind: 'letter',
    replyToId: reply.replyToId,
  });
  expect(sealed).not.toHaveProperty('body');
  const view = async () =>
    (await store.capsules()).find((item) => item.id === sealed.id);
  await store.advance(1);
  expect(await view()).toMatchObject({
    status: 'locked',
    replyToId: reply.replyToId,
  });
  expect(await view()).not.toHaveProperty('body');
  await store.applyFreeze('run');
  expect(await view()).toMatchObject({
    status: 'openable',
    replyToId: reply.replyToId,
  });
  expect(await store.openCapsule(sealed.id)).toMatchObject({
    status: 'opened',
    replyToId: reply.replyToId,
    body: reply.body,
  });
  expect(
    await store.createCapsule({ ...reply, replyToId: sealed.id }),
  ).toMatchObject({ replyToId: sealed.id });
});

it.each([
  ['存在しないカプセル', { replyToId: 'missing' }, 400],
  ['未開封のカプセル', { replyToId: 'letter-b' }, 400],
  ['他人の開封済みカプセル', { replyToId: 'miho-book-milestone-10' }, 403],
  ['別の習慣', { habitId: 'english' }, 400],
])('%sへの返事は作れない', async (_name, input, status) => {
  await expect(
    store.createCapsule({ ...reply, ...input }),
  ).rejects.toMatchObject({ status });
});
