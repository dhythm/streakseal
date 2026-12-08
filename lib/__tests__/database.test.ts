import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { closeDatabase } from '../database';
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
  expect(sealed).toMatchObject({ status: 'openable' });
  expect(sealed).not.toHaveProperty('body');
  expect(
    (await store.exportData()).capsules.find((item) => item.id === id)?.body,
  ).toBe('保存した本文');
  expect(await store.openCapsule(id)).toMatchObject({
    status: 'opened',
    body: '保存した本文',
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
