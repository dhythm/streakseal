import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { withActor } from '../auth';
import { closeDatabase } from '../database';
import store from '../store';

beforeEach(async () => {
  await store.reset();
});
afterAll(closeDatabase);

it('同じプロバイダと表示名は同じアカウントに紐付き、セッションは個別に失効する', async () => {
  const input = { provider: 'line', name: '新しい人' };
  const before = await store.users();
  const first = await store.signIn(input);
  const second = await store.signIn(input);
  expect(first.user).toEqual({
    id: expect.any(String),
    name: input.name,
    bio: '',
  });
  expect(second.user).toEqual(first.user);
  expect((await store.users()).users).toHaveLength(before.users.length + 1);
  const backup = await store.exportData();
  expect(backup.accounts).toEqual([
    expect.objectContaining({
      userId: first.user.id,
      providerId: 'line',
      accountId: input.name,
    }),
  ]);
  expect(backup).not.toHaveProperty('sessions');
  expect(await store.sessionUser(first.token)).toBe(first.user.id);
  await store.signOut(first.token);
  await store.signOut(first.token);
  expect(await store.sessionUser(first.token)).toBeNull();
  expect(await store.sessionUser(second.token)).toBe(first.user.id);
});

it('シードユーザーと同名でログインでき、期限の翌日に失効する', async () => {
  const { token, user } = await store.signIn({
    provider: 'google',
    name: '自分',
  });
  expect(user.id).toBe('me');
  expect((await store.signIn({ provider: 'line', name: 'ミホ' })).user.id).toBe(
    'miho',
  );
  await store.advance(30);
  expect(await store.sessionUser(token)).toBe('me');
  await store.advance(1);
  expect(await store.sessionUser(token)).toBeNull();
});

it('同時に実行しても個人データはactor別、公開情報は未ログインでも閲覧できる', async () => {
  await Promise.all([
    withActor(null, async () => {
      await expect(store.habits()).rejects.toMatchObject({ status: 401 });
      await expect(store.cheer('aoi-piano')).rejects.toMatchObject({
        status: 401,
      });
      const items = await store.discover({});
      expect(items.length).toBeGreaterThan(0);
      expect(
        items.every((item) => !item.cheeredByMe && !item.followedByMe),
      ).toBe(true);
      expect((await store.users()).users.every((user) => !user.isCurrent)).toBe(
        true,
      );
    }),
    withActor('aoi', async () => {
      expect((await store.habits()).map((habit) => habit.id)).toEqual([
        'aoi-piano',
        'aoi-diary',
      ]);
    }),
  ]);
});

it('インポートはアカウントを検証し、セッションを復元しない', async () => {
  const { token } = await store.signIn({ provider: 'google', name: '自分' });
  const backup = await store.exportData();
  const [account] = backup.accounts;
  for (const accounts of [
    null,
    [account, account],
    [account, { ...account, id: 'other' }],
    [account, { ...account, accountId: '別名' }],
    [{ ...account, id: '!' }],
    [{ ...account, userId: 'missing' }],
    [{ ...account, providerId: 'other' }],
    [{ ...account, accountId: '' }],
    [{ ...account, createdAt: '2025-02-30' }],
  ])
    await expect(
      store.importData({ ...backup, accounts }),
    ).rejects.toMatchObject({ status: 400 });
  expect(await store.sessionUser(token)).toBe('me');
  await store.importData({ ...backup, sessions: [{ token, userId: 'me' }] });
  expect(await store.exportData()).toEqual(backup);
  expect(await store.sessionUser(token)).toBeNull();
  await store.importData({ ...backup, accounts: undefined });
  expect((await store.exportData()).accounts).toEqual([]);
});

it('DBを開き直してもセッションから同じユーザーを解決する', async () => {
  await closeDatabase();
  const directory = await mkdtemp(join(tmpdir(), 'streakseal-auth-'));
  vi.stubEnv('STREAKSEAL_DATA_DIR', directory);
  try {
    const { user, token } = await store.signIn({
      provider: 'line',
      name: '永続化',
    });
    await closeDatabase();
    expect(await store.sessionUser(token)).toBe(user.id);
  } finally {
    await closeDatabase();
    vi.unstubAllEnvs();
    await rm(directory, { recursive: true, force: true });
  }
});
