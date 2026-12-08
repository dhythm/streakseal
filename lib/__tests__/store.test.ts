import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import store, { periodKey } from '../store';
import type { Frequency, Prize } from '../types';

import { closeDatabase } from '../database';
afterAll(closeDatabase);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2025-01-31T12:00:00Z'));
  await store.reset();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('周期と継続', () => {
  it.each<[Frequency, string, string]>([
    ['daily', '2024-02-29', '2024-02-29'],
    ['weekly', '2023-01-01', '2022-12-26'],
    ['weekly', '2023-01-02', '2023-01-02'],
    ['monthly', '2025-01-31', '2025-01'],
  ])('%s: %s → %s', (frequency, date, expected) =>
    expect(periodKey(date, frequency)).toBe(expected),
  );

  it.each<[Frequency, string, number]>([
    ['daily', '2024-02-26', 0],
    ['weekly', '2024-02-26', 6],
    ['weekly', '2024-03-03', 0],
    ['monthly', '2024-02-26', 3],
    ['monthly', '2024-02-29', 0],
    ['monthly', '2025-12-01', 30],
  ])('%s: %s の周期末まであと %i 日', async (frequency, date, expected) => {
    vi.setSystemTime(new Date(`${date}T12:00:00Z`));
    await store.reset();
    const habit = await store.createHabit({ name: '読書', frequency });
    expect(habit.periodRemainingDays).toBe(expected);
  });

  it('過去の欠けで途切れ、お休み券で連続記録を復元する', async () => {
    const { id } = await store.createHabit({
      name: '読書',
      frequency: 'daily',
    });
    await store.checkin(id);
    await store.advance(2);
    expect(await store.checkin(id)).toMatchObject({
      status: 'broken',
      currentStreak: 1,
      maxStreak: 1,
    });
    const restored = await store.applyFreeze(id);
    expect(restored).toMatchObject({
      status: 'active',
      currentStreak: 3,
      maxStreak: 3,
    });
    expect(restored.timeline[1].state).toBe('freeze');
    expect((await store.wallet()).freeze).toBe(1);
  });
  it('前倒しは翌月に計上され、再チェックインしても二重加算しない', async () => {
    const { id } = await store.createHabit({
      name: '月末',
      frequency: 'monthly',
    });
    await store.checkin(id);
    expect(await store.advanceCheckin(id)).toMatchObject({
      currentStreak: 1,
      nextPeriodPrechecked: true,
    });
    const { spins } = await store.wallet();
    await store.advance(1);
    const habit = await store.checkin(id);
    expect(habit).toMatchObject({
      currentStreak: 2,
      checkedCurrentPeriod: true,
    });
    expect(habit.timeline.at(-1)?.state).toBe('advance');
    expect((await store.wallet()).spins).toBe(spins);
  });
});

describe('カプセル', () => {
  it.each([{ openAfterDays: 1 }, { openOnDate: '2025-02-01' }])(
    '指定周期が揃ったときだけ開き、開封後に本文と履歴を返す %o',
    async (condition) => {
      const { id } = await store.createCapsule({
        habitId: 'run',
        authorType: 'self',
        body: '秘密',
        title: '手紙',
        ...condition,
      });
      const view = async () =>
        (await store.capsules()).find((item) => item.id === id);
      expect(await view()).toMatchObject({ status: 'sealed' });
      expect(await view()).not.toHaveProperty('body');
      await expect(store.openCapsule(id)).rejects.toThrow(
        'このカプセルは開封できません。',
      );
      await store.advance(1);
      expect(await view()).toMatchObject({ status: 'locked', missedCount: 1 });
      await expect(store.openCapsule(id)).rejects.toThrow(
        'このカプセルは開封できません。',
      );
      await store.applyFreeze('run');
      expect(await view()).toMatchObject({ status: 'openable' });
      expect(await store.openCapsule(id)).toMatchObject({
        status: 'opened',
        body: '秘密',
        history: [{ viaFreeze: true }],
      });
    },
  );
  it('節目は自己ベストが目標周期に届くと開封できる', async () => {
    const { id } = await store.createHabit({
      name: '節目',
      frequency: 'daily',
    });
    const milestone = `${id}-milestone-10`;
    for (let day = 1; day <= 9; day++) {
      await store.checkin(id);
      await store.advance(1);
    }
    await expect(store.openCapsule(milestone)).rejects.toThrow(
      'このカプセルは開封できません。',
    );
    await store.checkin(id);
    await store.advance(2);
    expect(await store.openCapsule(milestone)).toMatchObject({
      status: 'opened',
      openedStreak: 10,
    });
  });
});

describe('ガチャ', () => {
  it('一様な100点を30:25:25:20に振り分ける', async () => {
    const random = vi.spyOn(Math, 'random');
    const counts: Record<Prize, number> = {
      freeze: 0,
      advance: 0,
      hint: 0,
      again: 0,
    };
    for (let index = 0; index < 100; index++) {
      await store.reset();
      random.mockReturnValue(index / 100);
      counts[(await store.spin()).prize]++;
    }
    expect(counts).toEqual({ freeze: 30, advance: 25, hint: 25, again: 20 });
  });
  it.each([
    ['freeze', 0, 5],
    ['advance', 0.3, 9],
    ['hint', 0.55, 9],
  ] as const)(
    '%s の上限では「もう一回」に変換して記録する',
    async (ticket, roll, limit) => {
      const backup = await store.exportData();
      backup.wallets.me[ticket] = limit;
      await store.importData(backup);
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      expect(await store.spin()).toMatchObject({
        prize: 'again',
        wallet: { spins: 1, [ticket]: limit },
      });
      expect((await store.gachaHistory())[0].prize).toBe('again');
    },
  );
});

describe('バックアップ', () => {
  it('JSONを往復して履歴・前倒し・チケット・本文と開封状態を復元する', async () => {
    await store.checkin('run');
    await store.advanceCheckin('run');
    await store.advance(1);
    await store.openCapsule('letter-a');
    const backup = await store.exportData();
    const dashboard = await store.habits();
    await store.reset();
    await store.importData(JSON.parse(JSON.stringify(backup)));
    expect(await store.exportData()).toEqual(backup);
    expect(await store.habits()).toEqual(dashboard);
  });
  it.each([
    [{ app: 'other' }, 'streakseal のバックアップを指定してください。'],
    [{ version: 1 }, 'バックアップのバージョンに対応していません。'],
    [
      { wallets: { me: { spins: -1 } } },
      'チケットの所持数が正しくありません。',
    ],
    [
      { gachaLogs: { me: [{ date: '2025-01-31', prize: 'other' }] } },
      'ガチャ履歴が正しくありません。',
    ],
    [
      { prechecks: { run: [123] } },
      'prechecks の記録は周期キーの配列にしてください。',
    ],
  ])('不正なデータを拒否し、元の状態を保つ %o', async (invalid, message) => {
    const backup = await store.exportData();
    await expect(store.importData({ ...backup, ...invalid })).rejects.toThrow(
      message,
    );
    expect(await store.exportData()).toEqual(backup);
  });
});
