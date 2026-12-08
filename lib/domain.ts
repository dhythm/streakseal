import { randomBytes, randomUUID } from 'node:crypto';
import seed from './seed';
import { object } from './validation';
import type {
  CapsuleView,
  HabitView,
  Report,
  DashboardData,
  Backup,
  Capsule,
  Database,
  Frequency,
  Habit,
  HistoryEntry,
  LimitedTicket,
  PeriodRecords,
  Prize,
  SupportRequest,
  Ticket,
  TimelineEvent,
  Wallet,
} from './types';
type Input = Record<string, unknown>;

const DAY = 86400000;
const isFrequency = (value: unknown): value is Frequency =>
  typeof value === 'string' && Object.hasOwn(choices, value);
const choices = {
  daily: [1, 7, 30, 90, 365],
  weekly: [7, 30, 90, 365],
  monthly: [30, 90, 365],
};
const iso = (value: string | number | Date) =>
  new Date(value).toISOString().slice(0, 10);
const date = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  iso(value) === value;
const addDays = (date: string, days: number) =>
  iso(Date.parse(date) + days * DAY);
const realToday = () => iso(Date.now());
export function periodKey(date: string, frequency: Frequency) {
  if (frequency === 'monthly') return date.slice(0, 7);
  if (frequency === 'weekly')
    return addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
  return date;
}
function next(key: string, frequency: Frequency) {
  if (frequency !== 'monthly')
    return addDays(key, frequency === 'weekly' ? 7 : 1);
  const month = new Date(`${key}-01`);
  month.setUTCMonth(month.getUTCMonth() + 1);
  return iso(month).slice(0, 7);
}
function periodsBetween(start: string, end: string, frequency: Frequency) {
  if (frequency === 'monthly') {
    const monthIndex = (value: string) =>
      Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
    return monthIndex(end) - monthIndex(start);
  }
  const days =
    (Date.parse(periodKey(end, frequency)) -
      Date.parse(periodKey(start, frequency))) /
    DAY;
  return frequency === 'weekly' ? days / 7 : days;
}
const milestoneTargets = [10, 30, 100, 365];
const ticketLimits = { freeze: 5, advance: 9, hint: 9 };
const gachaLogLimit = 50;
function createMilestones(
  habit: Habit,
): Extract<Capsule, { kind: 'milestone' }>[] {
  const unit = { daily: '日', weekly: '週', monthly: 'か月' }[habit.frequency];
  return milestoneTargets.map((target) => ({
    id: `${habit.id}-milestone-${target}`,
    habitId: habit.id,
    kind: 'milestone',
    milestoneTarget: target,
    title: `節目カプセル：${target}${unit}継続`,
    body: `「${habit.name}」を${target}${unit}続けましたね。積み重ねた時間を、今日はゆっくり振り返ってみましょう。`,
    authorType: 'system',
    authorName: 'streakseal',
    createdDate: habit.createdDate,
    openDate: null,
    openedDate: null,
  }));
}
export function initialData() {
  return seed(realToday(), addDays, periodKey, createMilestones);
}
export function domain(db: Database) {
  function state() {
    const today = addDays(realToday(), db.dayOffset);
    if (today > db.settledDate) {
      const due = [];
      for (const habit of db.habits) {
        const key = next(
          periodKey(db.settledDate, habit.frequency),
          habit.frequency,
        );
        const date = habit.frequency === 'monthly' ? `${key}-01` : key;
        if (date <= today && db.prechecks[habit.id].has(key))
          due.push({ habit, date });
      }
      db.settledDate = today;
      for (const { habit, date } of due.sort((first, second) =>
        first.date.localeCompare(second.date),
      )) {
        grantStreakTicket(habit, habitViewAt(habit, date).currentStreak, date);
      }
    }
    return { today, dayOffset: db.dayOffset };
  }
  function fail(status: number, message: string): never {
    throw Object.assign(new Error(message), { status });
  }
  function text(value: unknown) {
    if (typeof value !== 'string' || !value.trim())
      fail(400, '未入力の項目があります。');
    return value.trim();
  }
  function byId<T extends { id: string }>(rows: T[], id: unknown) {
    return (
      rows.find((row) => row.id === id) || fail(404, '対象が見つかりません。')
    );
  }
  function wallet(): DashboardData['wallet'] {
    state();
    const nearLimit = (Object.keys(ticketLimits) as LimitedTicket[]).filter(
      (ticket) => db.wallet[ticket] >= ticketLimits[ticket] - 1,
    );
    return {
      ...db.wallet,
      log: db.ticketLog.slice(0, 20),
      limits: { ...ticketLimits },
      nearLimit,
    };
  }
  function gachaHistory(): DashboardData['history'] {
    return db.gachaLog.slice(0, 20);
  }
  function changeTicket(
    ticket: Ticket,
    action: 'use' | 'gain',
    label: string,
    date = state().today,
  ) {
    const key = ticket === 'spin' ? 'spins' : ticket;
    db.wallet[key] += action === 'gain' ? 1 : -1;
    db.ticketLog.unshift({ date, action, ticket, label });
  }
  function spin() {
    const { today } = state();
    if (!db.wallet.spins) fail(400, 'スピン権がありません。');
    const roll = Math.random();
    let prize: Prize =
      roll < 0.3
        ? 'freeze'
        : roll < 0.55
          ? 'advance'
          : roll < 0.8
            ? 'hint'
            : 'again';
    if (prize !== 'again' && db.wallet[prize] >= ticketLimits[prize])
      prize = 'again';
    changeTicket('spin', 'use', 'ガチャを回した', today);
    changeTicket(
      prize === 'again' ? 'spin' : prize,
      'gain',
      prize === 'again' ? 'ガチャでもう一回' : 'ガチャで当選',
      today,
    );
    db.gachaLog.unshift({ date: today, prize });
    if (db.gachaLog.length > gachaLogLimit) db.gachaLog.pop();
    return { prize, wallet: wallet() };
  }
  function history(
    habit: Habit,
    start: string,
    end: string,
    includeEnd = false,
  ): HistoryEntry[] {
    const result = [];
    const stop = periodKey(end, habit.frequency);
    for (
      let key = periodKey(start, habit.frequency);
      key < stop || (includeEnd && key === stop);
      key = next(key, habit.frequency)
    ) {
      const checkedIn = db.checkins[habit.id].has(key);
      const viaFreeze = !checkedIn && db.freezes[habit.id].has(key);
      const viaAdvance =
        !checkedIn && !viaFreeze && db.prechecks[habit.id].has(key);
      result.push({
        periodKey: key,
        checked: checkedIn || viaFreeze || viaAdvance,
        viaFreeze,
        viaAdvance,
      });
    }
    return result;
  }
  function habitTimeline(habit: Habit, records: HistoryEntry[]) {
    const eventsByPeriod = new Map<string, TimelineEvent[]>();
    for (const capsule of db.capsules) {
      if (capsule.habitId !== habit.id) continue;
      for (const [type, date] of [
        ['created', capsule.createdDate],
        ['opened', capsule.openedDate],
      ] as const) {
        if (!date) continue;
        const key = periodKey(date, habit.frequency);
        if (!eventsByPeriod.has(key)) eventsByPeriod.set(key, []);
        eventsByPeriod
          .get(key)!
          .push({ capsuleId: capsule.id, title: capsule.title, type });
      }
    }
    return records.map((row, index) => {
      const current = index === records.length - 1;
      const state = row.viaAdvance
        ? 'advance'
        : row.viaFreeze
          ? 'freeze'
          : current
            ? row.checked
              ? 'current-done'
              : 'current'
            : row.checked
              ? 'done'
              : 'missed';
      return {
        periodKey: row.periodKey,
        state,
        events: eventsByPeriod.get(row.periodKey) || [],
      } as const;
    });
  }
  function habitView(habit: Habit): HabitView {
    const today = state().today;
    const records = history(habit, habit.createdDate, today, true);
    const timeline = habitTimeline(habit, records);
    return { ...habitViewAt(habit, today, records), timeline };
  }
  function habitViewAt(
    habit: Habit,
    today: string,
    past = history(habit, habit.createdDate, today, true),
  ) {
    const checkedCurrentPeriod = past.pop()!.checked;
    const brokePeriod = past.find((row) => !row.checked)?.periodKey || null;
    let currentStreak = 0;
    let maxStreak = 0;
    for (const row of past) {
      currentStreak = row.checked ? currentStreak + 1 : 0;
      maxStreak = Math.max(maxStreak, currentStreak);
    }
    currentStreak += Number(checkedCurrentPeriod);
    maxStreak = Math.max(maxStreak, currentStreak);
    const target = milestoneTargets.find((target) => target > maxStreak);
    const { id, name, frequency, createdDate } = habit;
    return {
      id,
      name,
      frequency,
      createdDate,
      archived: !!habit.archived,
      frozenPeriods: [...db.freezes[id]].sort(),
      nextMissedPeriod: brokePeriod,
      nextPeriodPrechecked: db.prechecks[id].has(
        next(periodKey(today, frequency), frequency),
      ),
      precheckedPeriods: [...db.prechecks[id]].sort(),
      ...(brokePeriod
        ? { status: 'broken' as const, brokePeriod }
        : { status: 'active' as const, brokePeriod: null }),
      checkedCurrentPeriod,
      currentStreak,
      maxStreak,
      nextMilestone: target ? { target, remaining: target - maxStreak } : null,
    };
  }
  function capsuleView(capsule: Capsule): CapsuleView {
    const { body, ...meta } = capsule;
    const today = state().today;
    const habit = byId(db.habits, meta.habitId);
    if (meta.openedDate) {
      const milestone = meta.kind === 'milestone';
      const records = history(
        habit,
        meta.createdDate,
        milestone ? meta.openedDate : meta.openDate,
        milestone,
      );
      return {
        ...meta,
        openedDate: meta.openedDate,
        status: 'opened',
        body,
        history: records,
        openedStreak: records.filter((row) => row.checked).length,
      };
    }
    if (meta.kind === 'milestone') {
      const { maxStreak } = habitViewAt(habit, today);
      if (maxStreak >= meta.milestoneTarget)
        return { ...meta, status: 'openable' as const };
      return {
        ...meta,
        status: 'sealed' as const,
        progressPeriods: maxStreak,
        remainingPeriods: meta.milestoneTarget - maxStreak,
      };
    }
    if (meta.kind === 'anniversary') {
      meta.targetDate = meta.openDate;
      meta.onTrack = history(habit, meta.createdDate, today).every(
        (row) => row.checked,
      );
    }
    if (today < meta.openDate) {
      return {
        ...meta,
        status: 'sealed' as const,
        remainingDays: (Date.parse(meta.openDate) - Date.parse(today)) / DAY,
        ...(meta.hintRevealed ? { bodyLength: [...body].length } : {}),
        remainingPeriods: periodsBetween(today, meta.openDate, habit.frequency),
      };
    }
    const records = history(habit, meta.createdDate, meta.openDate);
    const missed = records.filter((row) => !row.checked);
    if (!missed.length) return { ...meta, status: 'openable' as const };
    return {
      ...meta,
      status: 'locked' as const,
      missedCount: missed.length,
      rescuable: missed.length <= db.wallet.freeze,
      firstMissedDate:
        missed[0].periodKey + (habit.frequency === 'monthly' ? '-01' : ''),
    };
  }
  function createHabit(input: Input) {
    const name = text(input.name);
    const frequency = input.frequency;
    if (!isFrequency(frequency)) fail(400, '頻度を選んでください。');
    const habit: Habit = {
      id: randomUUID(),
      name,
      frequency,
      archived: false,
      createdDate: state().today,
      freezeGrantStreaks: [],
    };
    db.habits.push(habit);
    db.checkins[habit.id] = new Set();
    db.freezes[habit.id] = new Set();
    db.prechecks[habit.id] = new Set();
    db.capsules.push(...createMilestones(habit));
    return habitView(habit);
  }
  function habits() {
    return db.habits.map(habitView);
  }
  function setHabitArchived(id: string, archived: boolean) {
    const habit = byId(db.habits, id);
    habit.archived = archived;
    return habitView(habit);
  }
  function moveHabit(id: string, direction: unknown) {
    const rows = db.habits;
    const index = rows.indexOf(byId(rows, id));
    if (direction !== 'up' && direction !== 'down')
      fail(400, '移動方向は up または down を指定してください。');
    const neighbor = index + (direction === 'up' ? -1 : 1);
    if (neighbor >= 0 && neighbor < rows.length)
      [rows[index], rows[neighbor]] = [rows[neighbor], rows[index]];
    return habits();
  }
  function grantStreakTicket(habit: Habit, streak: number, date?: string) {
    if (
      streak > 0 &&
      streak % 30 === 0 &&
      !habit.freezeGrantStreaks.includes(streak)
    ) {
      habit.freezeGrantStreaks.push(streak);
      if (db.wallet.freeze < ticketLimits.freeze)
        changeTicket(
          'freeze',
          'gain',
          `${habit.name}の${streak}周期達成`,
          date,
        );
    }
  }
  function checkin(id: string) {
    const habit = byId(db.habits, id);
    const key = periodKey(state().today, habit.frequency);
    if (db.checkins[id].has(key) || db.prechecks[id].has(key))
      return habitView(habit);
    db.checkins[id].add(key);
    changeTicket('spin', 'gain', `${habit.name}にチェックイン`);
    const view = habitView(habit);
    grantStreakTicket(habit, view.currentStreak);
    return view;
  }
  function applyFreeze(id: string, periodKey?: unknown) {
    const habit = byId(db.habits, id);
    const today = state().today;
    if (!db.wallet.freeze) fail(400, 'お休み券がありません');
    const target = history(habit, habit.createdDate, today).find(
      (row) =>
        !row.checked &&
        (periodKey === undefined || row.periodKey === periodKey),
    );
    if (!target) fail(400, 'カバーできる未チェックの過去周期がありません。');
    db.freezes[id].add(target.periodKey);
    changeTicket('freeze', 'use', `${habit.name}の欠けをカバー`);
    return habitView(habit);
  }
  function advanceCheckin(id: string) {
    const habit = byId(db.habits, id);
    if (!db.wallet.advance) fail(400, '前倒しクリア券がありません。');
    if (habitView(habit).status === 'broken')
      fail(400, '継続中の習慣にだけ使えます');
    const key = next(
      periodKey(state().today, habit.frequency),
      habit.frequency,
    );
    if (
      [db.checkins, db.freezes, db.prechecks].some((records) =>
        records[id].has(key),
      )
    )
      fail(400, '次の周期はチェック済みです。');
    db.prechecks[id].add(key);
    changeTicket('advance', 'use', `${habit.name}の次の周期を前倒し`);
    return habitView(habit);
  }
  function useHint(id: string) {
    const capsule = byId(db.capsules, id);
    if (!db.wallet.hint) fail(400, 'ヒント券がありません。');
    if (
      !['letter', 'anniversary'].includes(capsule.kind) ||
      capsuleView(capsule).status !== 'sealed'
    )
      fail(400, '封印中の手紙にだけ使えます。');
    if (capsule.hintRevealed) fail(400, 'この手紙のヒントは使用済みです。');
    capsule.hintRevealed = true;
    changeTicket('hint', 'use', '封印中の手紙の文字数を確認');
    return capsuleView(capsule);
  }
  function createCapsule(input: Input) {
    const habit = byId(db.habits, input.habitId);
    const anniversary = Object.hasOwn(input, 'openOnDate');
    if (anniversary === Object.hasOwn(input, 'openAfterDays'))
      fail(400, '開封までの期間か記念日のいずれか一方を指定してください。');
    if (input.authorType !== 'self' && input.authorType !== 'supporter')
      fail(400, '差出人の種別が正しくありません。');
    const today = state().today;
    let openDate: string;
    if (anniversary) {
      if (!date(input.openOnDate))
        fail(400, '記念日には正しい日付を指定してください。');
      if (input.openOnDate <= today)
        fail(400, '記念日は明日以降の日付にしてください。');
      openDate = input.openOnDate;
    } else {
      if (
        typeof input.openAfterDays !== 'number' ||
        !choices[habit.frequency].includes(input.openAfterDays)
      )
        fail(400, '開封までの期間が正しくありません。');
      openDate = addDays(today, input.openAfterDays);
    }
    const capsule: Capsule = {
      id: randomUUID(),
      kind: anniversary ? 'anniversary' : 'letter',
      habitId: habit.id,
      title: text(input.title),
      body: text(input.body),
      authorType: input.authorType,
      authorName: input.authorType === 'self' ? '自分' : text(input.authorName),
      createdDate: today,
      openDate,
      openedDate: null,
    };
    db.capsules.push(capsule);
    return capsuleView(capsule);
  }
  function supportRequestView(request: SupportRequest) {
    return {
      ...request,
      habitName: byId(db.habits, request.habitId).name,
      mockUrl: `https://streakseal.example/support/${request.token}`,
    };
  }
  function supportRequests() {
    return db.supportRequests.map(supportRequestView);
  }
  function createSupportRequest({ habitId, note }: Input) {
    const habit = byId(db.habits, habitId);
    const request: SupportRequest = {
      token: randomBytes(12).toString('base64url'),
      habitId: habit.id,
      note: text(note),
      createdDate: state().today,
      status: 'pending',
      capsuleId: null,
    };
    db.supportRequests.unshift(request);
    return supportRequestView(request);
  }
  function respondSupportRequest(token: string, input: Input) {
    const request = db.supportRequests.find((row) => row.token === token);
    if (!request) fail(404, '応援リクエストが見つかりません。');
    if (request.status === 'fulfilled')
      fail(409, 'この依頼にはすでに応援が届いています。');
    const capsule = createCapsule({
      ...input,
      habitId: request.habitId,
      authorType: 'supporter',
    });
    request.status = 'fulfilled';
    request.capsuleId = capsule.id;
    return capsule;
  }
  function openCapsule(id: string) {
    const capsule = byId(db.capsules, id);
    if (capsuleView(capsule).status !== 'openable')
      fail(409, 'このカプセルは開封できません。');
    capsule.openedDate = state().today;
    return capsuleView(capsule);
  }
  function advance(days: unknown) {
    if (
      typeof days !== 'number' ||
      !Number.isSafeInteger(days) ||
      days < 0 ||
      db.dayOffset + days > 36500
    )
      fail(400, '時計は0〜36500日の範囲で進められます。');
    db.dayOffset += days;
    return state();
  }
  function report(range: unknown): Report {
    if (range !== 'week' && range !== 'month')
      fail(400, '期間は week または month を指定してください。');
    const endDate = state().today;
    const startDate =
      range === 'week'
        ? periodKey(endDate, 'weekly')
        : `${periodKey(endDate, 'monthly')}-01`;
    const inRange = (date: string) => date >= startDate && date <= endDate;
    const tickets = {
      spin: { gain: 0, use: 0 },
      freeze: { gain: 0, use: 0 },
      advance: { gain: 0, use: 0 },
      hint: { gain: 0, use: 0 },
    };
    for (const { date, action, ticket } of db.ticketLog) {
      if (inRange(date) && (action === 'gain' || action === 'use'))
        tickets[ticket][action]++;
    }
    const totals = {
      checkedPeriods: 0,
      freezeUsed: 0,
      openedCapsules: 0,
      spins: tickets.spin.use,
      tickets,
      activeHabits: 0,
      currentStreak: 0,
    };
    const openedCounts = new Map<string, number>();
    const habitNames = new Map(
      db.habits.map((habit) => [habit.id, habit.name]),
    );
    const openedCapsules = db.capsules
      .filter((item) => item.openedDate && inRange(item.openedDate))
      .map(({ habitId, title, openedDate }) => {
        openedCounts.set(habitId, (openedCounts.get(habitId) || 0) + 1);
        return {
          title,
          habitName: habitNames.get(habitId)!,
          openedDate: openedDate!,
        };
      })
      .sort((first, second) =>
        second.openedDate.localeCompare(first.openedDate),
      );
    totals.openedCapsules = openedCapsules.length;
    const perHabit = db.habits.map((habit) => {
      const { id, name, frequency, currentStreak, maxStreak, status } =
        habitViewAt(habit, endDate);
      const records = history(
        habit,
        startDate < habit.createdDate ? habit.createdDate : startDate,
        endDate,
        true,
      );
      const checkedPeriods = records.filter((row) => row.checked).length;
      totals.checkedPeriods += checkedPeriods;
      totals.freezeUsed += records.filter((row) => row.viaFreeze).length;
      totals.activeHabits += Number(status === 'active');
      totals.currentStreak += currentStreak;
      return {
        habitId: id,
        name,
        frequency,
        checkedPeriods,
        openedCount: openedCounts.get(id) || 0,
        currentStreak,
        maxStreak,
        status,
      };
    });
    return { range, startDate, endDate, totals, openedCapsules, perHabit };
  }
  function exportData(): Backup {
    const exportedAt = state().today;
    const serialize = (records: PeriodRecords) =>
      Object.fromEntries(
        Object.entries(records).map(([id, keys]) => [id, [...keys].sort()]),
      );
    return structuredClone({
      app: 'streakseal',
      version: 1,
      exportedAt,
      ...db,
      checkins: serialize(db.checkins),
      freezes: serialize(db.freezes),
      prechecks: serialize(db.prechecks),
    });
  }
  function importData(data: unknown) {
    const count = (value: unknown): value is number =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    const identifier = (value: unknown): value is string =>
      typeof value === 'string' &&
      /^[\w-]+$/.test(value) &&
      !Object.hasOwn(Object.prototype, value);
    if (!object(data) || data.app !== 'streakseal')
      fail(400, 'streakseal のバックアップを指定してください。');
    if (data.version !== 1)
      fail(400, 'バックアップのバージョンに対応していません。');
    const {
      habits,
      capsules,
      wallet,
      dayOffset = 0,
      ticketLog = [],
      gachaLog = [],
      supportRequests = [],
    } = data;
    if (!count(dayOffset) || dayOffset > 36500)
      fail(400, 'デモ時計の日数が正しくありません。');
    const today = addDays(realToday(), dayOffset);
    const { settledDate = today } = data;
    if (!date(settledDate)) fail(400, '精算日が正しくありません。');
    const validWallet = (value: unknown): value is Wallet =>
      object(value) &&
      ['spins', 'freeze', 'advance', 'hint'].every((key) => count(value[key]));
    if (!validWallet(wallet)) fail(400, 'チケットの所持数が正しくありません。');
    if (
      !Array.isArray(habits) ||
      !habits.every(
        (habit: unknown): habit is Habit =>
          object(habit) &&
          identifier(habit.id) &&
          typeof habit.name === 'string' &&
          (habit.archived === undefined ||
            typeof habit.archived === 'boolean') &&
          isFrequency(habit.frequency) &&
          date(habit.createdDate) &&
          habit.createdDate <= today &&
          habit.createdDate <= settledDate &&
          Array.isArray(habit.freezeGrantStreaks),
      )
    )
      fail(400, '習慣の形式が正しくありません。');
    const ids = new Set(habits.map((habit) => habit.id));
    if (ids.size !== habits.length) fail(400, '習慣のIDが重複しています。');
    if (
      !Array.isArray(capsules) ||
      !capsules.every(
        (item: unknown): item is Capsule =>
          object(item) &&
          identifier(item.id) &&
          typeof item.habitId === 'string' &&
          ids.has(item.habitId) &&
          typeof item.body === 'string' &&
          typeof item.title === 'string' &&
          typeof item.authorName === 'string' &&
          (item.hintRevealed === undefined ||
            typeof item.hintRevealed === 'boolean') &&
          (item.onTrack === undefined || typeof item.onTrack === 'boolean') &&
          date(item.createdDate) &&
          (item.openedDate === null || date(item.openedDate)) &&
          (item.kind === 'milestone'
            ? count(item.milestoneTarget)
            : ['letter', 'anniversary'].some((value) => value === item.kind) &&
              date(item.openDate)),
      ) ||
      new Set(capsules.map((item) => item.id)).size !== capsules.length
    )
      fail(400, 'カプセルの形式が正しくありません。');
    if (
      !Array.isArray(ticketLog) ||
      !ticketLog.every(
        (entry: unknown): entry is Database['ticketLog'][number] =>
          object(entry) &&
          date(entry.date) &&
          typeof entry.label === 'string' &&
          ['spin', 'freeze', 'advance', 'hint'].some(
            (value) => value === entry.ticket,
          ),
      )
    )
      fail(400, 'チケット履歴が正しくありません。');
    if (
      !Array.isArray(gachaLog) ||
      !gachaLog.every(
        (entry: unknown): entry is Database['gachaLog'][number] =>
          object(entry) &&
          date(entry.date) &&
          ['freeze', 'advance', 'hint', 'again'].some(
            (value) => value === entry.prize,
          ),
      )
    )
      fail(400, 'ガチャ履歴が正しくありません。');
    if (
      !Array.isArray(supportRequests) ||
      !supportRequests.every(
        (request: unknown): request is SupportRequest =>
          object(request) &&
          identifier(request.token) &&
          typeof request.habitId === 'string' &&
          ids.has(request.habitId) &&
          typeof request.note === 'string' &&
          date(request.createdDate),
      ) ||
      new Set(supportRequests.map((request) => request.token)).size !==
        supportRequests.length
    )
      fail(400, '応援リクエストの形式が正しくありません。');

    const restore = (name: 'checkins' | 'freezes' | 'prechecks') => {
      const source = data[name];
      if (!object(source))
        fail(400, `${name} は習慣ごとの記録を持つオブジェクトにしてください。`);
      const records: PeriodRecords = Object.create(null);
      for (const [id, keys] of Object.entries(source)) {
        if (!ids.has(id))
          fail(
            400,
            `${name} は習慣ごとの記録を持つオブジェクトにしてください。`,
          );
        if (
          !Array.isArray(keys) ||
          !keys.every(
            (key) =>
              typeof key === 'string' && /^\d{4}-\d\d(?:-\d\d)?$/.test(key),
          )
        )
          fail(400, `${name} の記録は周期キーの配列にしてください。`);
        records[id] = new Set(keys);
      }
      for (const { id } of habits) records[id] ??= new Set();
      return records;
    };
    const replacement = {
      ...structuredClone({
        dayOffset,
        settledDate,
        habits,
        capsules,
        wallet,
        ticketLog,
        supportRequests,
      }),
      gachaLog: gachaLog
        .slice(0, gachaLogLimit)
        .map(({ date, prize }) => ({ date, prize })),
      checkins: restore('checkins'),
      freezes: restore('freezes'),
      prechecks: restore('prechecks'),
    };
    Object.assign(db, replacement);
    return state();
  }
  return {
    state,
    exportData,
    importData,
    habits,
    setHabitArchived,
    moveHabit,
    capsules: () => db.capsules.map(capsuleView),
    report,
    createSupportRequest,
    supportRequests,
    respondSupportRequest,
    wallet,
    spin,
    gachaHistory,
    createHabit,
    checkin,
    applyFreeze,
    advanceCheckin,
    useHint,
    createCapsule,
    openCapsule,
    advance,
    reset() {
      Object.assign(db, initialData());
      return state();
    },
  };
}
