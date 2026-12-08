import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, expect, it, vi } from 'vitest';
import { closeDatabase } from '../database';
import { withActor } from '../auth';
import store from '../store';

let directory: string | undefined;
afterEach(async () => {
  await closeDatabase();
  vi.unstubAllEnvs();
  if (directory) await rm(directory, { recursive: true, force: true });
  directory = undefined;
});

it('DBを開き直しても習慣・封印・時計が残り、リセットで追加行が消える', async () => {
  directory = await mkdtemp(join(tmpdir(), 'streakseal-'));
  vi.stubEnv('STREAKSEAL_DATA_DIR', directory);
  const { id: habitId } = await store.createHabit({
    name: '永続化',
    frequency: 'daily',
  });
  const { id } = await store.createCapsule({
    habitId,
    title: '明日へ',
    body: '保存した本文',
    photo: '/photos/photo-1.svg',
    authorType: 'self',
    openAfterDays: 1,
  });
  await store.checkin(habitId);
  await store.spin();
  const request = await store.createSupportRequest({
    habitId,
    note: '応援してね',
  });
  await store.respondSupportRequest(request.token, {
    title: '応援',
    body: '応援の本文',
    authorName: '友達',
    openAfterDays: 7,
  });
  await store.setHabitArchived(habitId, true);
  await store.advance(1);
  const backup = await store.exportData();
  await closeDatabase();
  expect(await store.exportData()).toEqual(backup);
  expect(await store.state()).toMatchObject({ dayOffset: 1 });
  expect(await store.habits()).toContainEqual(
    expect.objectContaining({ id: habitId, archived: true }),
  );
  const sealed = (await store.capsules()).find((item) => item.id === id);
  expect(sealed).toMatchObject({ status: 'openable', hasPhoto: true });
  expect(sealed).not.toHaveProperty('photo');
  expect(sealed).not.toHaveProperty('body');
  expect(
    (await store.exportData()).capsules.find((item) => item.id === id)?.body,
  ).toBe('保存した本文');
  expect(await store.openCapsule(id)).toMatchObject({
    status: 'opened',
    body: '保存した本文',
    photo: '/photos/photo-1.svg',
  });
  await store.reset();
  expect((await store.habits()).some((item) => item.id === habitId)).toBe(
    false,
  );
  expect((await store.capsules()).some((item) => item.id === id)).toBe(false);
  expect(await store.state()).toMatchObject({ dayOffset: 0 });
});

it('同時にチェックインしても同じ周期にスピンを二重付与しない', async () => {
  const before = await store.wallet();
  await Promise.all([store.checkin('run'), store.checkin('run')]);
  expect((await store.wallet()).spins).toBe(before.spins + 1);
});

it('旧DBの習慣と時計を保持し、ユーザーと新しい列を補う', async () => {
  directory = await mkdtemp(join(tmpdir(), 'streakseal-'));
  vi.stubEnv('STREAKSEAL_DATA_DIR', directory);
  const legacy = new PGlite(directory);
  try {
    await legacy.exec(`
      CREATE TABLE habits (id text PRIMARY KEY, position integer NOT NULL, name text NOT NULL, frequency text NOT NULL, "createdDate" text NOT NULL, archived boolean, "freezeGrantStreaks" jsonb NOT NULL);
      INSERT INTO habits VALUES ('legacy', 0, '旧習慣', 'monthly', CURRENT_DATE::text, NULL, '[]');
      CREATE TABLE cheers ("habitId" text NOT NULL REFERENCES habits, "fromUserId" text NOT NULL, date text NOT NULL, PRIMARY KEY ("habitId", "fromUserId"));
      INSERT INTO cheers VALUES ('legacy', 'aoi', '2025-01-01');
      CREATE TABLE app_state (key text PRIMARY KEY, value jsonb NOT NULL);
      INSERT INTO app_state VALUES ('dayOffset', '1'), ('settledDate', to_jsonb(CURRENT_DATE::text));
      CREATE TABLE wallet (id integer PRIMARY KEY, spins bigint NOT NULL, "freeze" bigint NOT NULL, advance bigint NOT NULL, hint bigint NOT NULL);
      INSERT INTO wallet VALUES (1, 3, 2, 1, 0);
      CREATE TABLE wallet_log (position integer PRIMARY KEY, date text NOT NULL, ticket text NOT NULL, action text, label text NOT NULL);
      INSERT INTO wallet_log VALUES (-1, '2025-01-01', 'hint', 'gain', '旧履歴');
      CREATE TABLE gacha_history (position integer PRIMARY KEY, date text NOT NULL, prize text NOT NULL);
      INSERT INTO gacha_history VALUES (-1, '2025-01-01', 'hint');
    `);
  } finally {
    await legacy.close();
  }
  const backup = await store.exportData();
  expect(backup).toMatchObject({
    dayOffset: 1,
    currentUserId: 'me',
    habits: [
      { id: 'legacy', ownerId: 'me', visibility: 'public', category: 'その他' },
    ],
    wallets: { me: { spins: 3 }, aoi: { spins: 0 } },
    ticketLogs: { me: [{ label: '旧履歴' }], aoi: [] },
    gachaLogs: { me: [{ prize: 'hint' }], aoi: [] },
    follows: [],
    cheers: [{ habitId: 'legacy', fromUserId: 'aoi', date: '2025-01-01' }],
  });
  expect(backup.users.map((user) => user.id)).toEqual([
    'me',
    'miho',
    'kenji',
    'aoi',
    'sora',
  ]);
  await withActor('aoi', () =>
    store.cheer('legacy', { comment: '応援しています' }),
  );
  await store.setHabitVisibility('legacy', 'private');
  await closeDatabase();
  expect(await store.habits()).toMatchObject([
    {
      id: 'legacy',
      visibility: 'private',
      cheerCount: 1,
      latestCheerComment: {
        fromUserName: 'あおい',
        comment: '応援しています',
        date: '2025-01-01',
      },
    },
  ]);
});
