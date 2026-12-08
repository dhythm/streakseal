import { randomBytes, randomUUID } from 'node:crypto';
import seed from './seed';
import { isPhoto } from './photos';
import { seasonTheme } from './seasons';
import { backupCapsules, restoreCapsules } from './promise-backup';
import { categories } from './types';
import { object } from './validation';
import type {
  Account,
  AppNotification,
  NotificationData,
  AuthProvider,
  CapsuleView,
  CapsuleState,
  GroupCapsule,
  ExtraCondition,
  Category,
  Visibility,
  User,
  UserProfile,
  Title,
  UserSummary,
  DiscoverItem,
  FeedData,
  FeedItem,
  Cheer,
  Follow,
  HabitView,
  Comparison,
  PeriodStats,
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
  TicketEntry,
  GachaEntry,
} from './types';
type Input = Record<string, unknown>;
function validConditions(value: unknown): value is ExtraCondition[] {
  return (
    Array.isArray(value) &&
    value.length <= 2 &&
    value.every(
      (item: unknown) =>
        object(item) &&
        Object.keys(item).length === 2 &&
        (item.type === 'cheers' || item.type === 'followers') &&
        typeof item.target === 'number' &&
        Number.isInteger(item.target) &&
        item.target >= 1 &&
        item.target <= 50,
    ) &&
    new Set(value.map((item) => item.type)).size === value.length
  );
}
const isProvider = (value: unknown): value is AuthProvider =>
  value === 'line' || value === 'google';

const DAY = 86400000;
const isMonth = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const isCategory = (value: unknown): value is Category =>
  categories.some((category) => category === value);
const isVisibility = (value: unknown): value is Visibility =>
  value === 'public' || value === 'private';
const isFrequency = (value: unknown): value is Frequency =>
  typeof value === 'string' && Object.hasOwn(choices, value);
const choices = {
  daily: [1, 7, 30, 90, 365],
  weekdays: [1, 7, 30, 90, 365],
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
export function periodKey(
  date: string,
  frequency: Frequency,
  weekdays?: number[],
): string;
export function periodKey(date: string, frequency: Frequency) {
  if (frequency === 'monthly') return date.slice(0, 7);
  if (frequency === 'weekly')
    return addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
  return date;
}
function isDue(date: string, frequency: Frequency, weekdays?: number[]) {
  return (
    frequency !== 'weekdays' || !!weekdays?.includes(new Date(date).getUTCDay())
  );
}
export function next(key: string, frequency: Frequency, weekdays?: number[]) {
  if (frequency === 'weekdays') {
    const day = new Date(key).getUTCDay();
    if (!weekdays?.length) throw new Error('曜日が指定されていません。');
    return addDays(
      key,
      Math.min(...weekdays.map((due) => ((due - day + 6) % 7) + 1)),
    );
  }
  if (frequency !== 'monthly')
    return addDays(key, frequency === 'weekly' ? 7 : 1);
  const month = new Date(`${key}-01`);
  month.setUTCMonth(month.getUTCMonth() + 1);
  return iso(month).slice(0, 7);
}
export function periodsBetween(
  start: string,
  end: string,
  frequency: Frequency,
  weekdays?: number[],
): number {
  if (frequency === 'monthly') {
    const monthIndex = (value: string) =>
      Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
    return monthIndex(end) - monthIndex(start);
  }
  const days =
    (Date.parse(periodKey(end, frequency, weekdays)) -
      Date.parse(periodKey(start, frequency, weekdays))) /
    DAY;
  if (frequency === 'weekdays') {
    if (days < 0) return -periodsBetween(end, start, frequency, weekdays);
    const first = new Date(start).getUTCDay();
    if (!weekdays?.length) throw new Error('曜日が指定されていません。');
    return (
      Math.floor(days / 7) * weekdays.length +
      weekdays.filter((day) => (day - first + 7) % 7 < days % 7).length
    );
  }
  return frequency === 'weekly' ? days / 7 : days;
}
const milestoneTargets = [10, 30, 100, 365];
const ticketLimits = { freeze: 5, advance: 9, hint: 9 };
const revivalLimit = 3;
const gachaLogLimit = 50;
function createMilestones(
  habit: Habit,
): Extract<Capsule, { kind: 'milestone' }>[] {
  const unit = { daily: '日', weekly: '週', monthly: 'か月', weekdays: '回' }[
    habit.frequency
  ];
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
export function domain(db: Database, backupKey: Buffer) {
  function state() {
    const today = addDays(realToday(), db.dayOffset);
    if (today > db.settledDate) {
      const previous = db.settledDate;
      const due = [];
      for (const habit of db.habits) {
        if (habit.graduatedAt) continue;
        const key = next(
          periodKey(db.settledDate, habit.frequency, habit.weekdays),
          habit.frequency,
          habit.weekdays,
        );
        const date = habit.frequency === 'monthly' ? `${key}-01` : key;
        if (date <= today && db.prechecks[habit.id].has(key))
          due.push({ habit, date });
      }
      db.settledDate = today;
      for (const capsule of db.capsules) {
        if (capsule.kind !== 'group' || !capsule.openDate || capsule.openedDate)
          continue;
        notifyGroupTransition(
          capsule,
          groupState(capsule, previous).status,
          groupState(capsule, today).status,
        );
      }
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
  function schedule(frequency: Frequency, weekdays: unknown) {
    if (frequency !== 'weekdays') return {};
    if (
      !Array.isArray(weekdays) ||
      weekdays.length < 1 ||
      weekdays.length > 7 ||
      !weekdays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    )
      fail(400, '曜日を1つ以上、7つ以下で指定してください。');
    return {
      weekdays: [...new Set<number>(weekdays)].sort(
        (first, second) => first - second,
      ),
    };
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
  function balance(userId: string): Wallet {
    return db.wallets[userId] ?? { spins: 0, freeze: 0, advance: 0, hint: 0 };
  }
  function connected(userId: string) {
    return (
      userId !== db.currentUserId &&
      db.follows.some(
        ({ followerId, followeeId }) =>
          (followerId === db.currentUserId && followeeId === userId) ||
          (followeeId === db.currentUserId && followerId === userId),
      )
    );
  }
  function wallet(): DashboardData['wallet'] {
    const { id } = requireUser();
    state();
    const mine = balance(id);
    const nearLimit = (Object.keys(ticketLimits) as LimitedTicket[]).filter(
      (ticket) => mine[ticket] >= ticketLimits[ticket] - 1,
    );
    return {
      ...mine,
      recipients: db.users
        .filter((user) => connected(user.id))
        .map(({ id, name }) => ({ id, name })),
      log: (db.ticketLogs[id] ?? []).slice(0, 20),
      limits: { ...ticketLimits },
      nearLimit,
    };
  }
  const currentUser = () =>
    db.users.find((user) => user.id === db.currentUserId);
  function requireUser() {
    return currentUser() ?? fail(401, 'ログインが必要です。');
  }
  const ownedHabits = () =>
    db.habits.filter((habit) => habit.ownerId === db.currentUserId);
  const ownedHabitIds = () => new Set(ownedHabits().map((habit) => habit.id));
  function ownHabit(id: unknown) {
    const habit = byId(db.habits, id);
    if (habit.ownerId !== db.currentUserId)
      fail(403, '自分の挑戦にだけ操作できます。');
    return habit;
  }
  function unfinishedHabit(id: string) {
    const habit = ownHabit(id);
    if (habit.graduatedAt) fail(400, '卒業した習慣には操作できません。');
    return habit;
  }
  function notify(
    userId: string,
    type: AppNotification['type'],
    text: string,
    habitId?: string,
  ) {
    db.notifications.unshift({
      id: randomUUID(),
      userId,
      type,
      text,
      date: state().today,
      read: false,
      ...(habitId && { habitId }),
    });
  }
  function notifications(): NotificationData {
    const { id } = requireUser();
    state();
    const mine = db.notifications.filter((item) => item.userId === id);
    return {
      items: mine
        .sort((first, second) => second.date.localeCompare(first.date))
        .slice(0, 50),
      unread: mine.filter((item) => !item.read).length,
    };
  }
  function markNotificationsRead() {
    const { id } = requireUser();
    for (const item of db.notifications)
      if (item.userId === id) item.read = true;
    return { unread: 0 };
  }
  function visibilityOf(value: unknown) {
    if (!isVisibility(value)) fail(400, '公開範囲が正しくありません。');
    return value;
  }
  function categoryOf(value: unknown) {
    if (!isCategory(value)) fail(400, 'カテゴリが正しくありません。');
    return value;
  }
  const cheerCount = (id: string) =>
    db.cheers.filter((cheer) => cheer.habitId === id).length;
  function latestCheerComment(id: string) {
    const latest = db.cheers.findLast(
      (row) => row.habitId === id && row.comment,
    );
    if (latest?.comment)
      return {
        fromUserName: byId(db.users, latest.fromUserId).name,
        comment: latest.comment,
        date: latest.date,
      };
  }
  function gachaHistory(): DashboardData['history'] {
    const { id } = requireUser();
    return (db.gachaLogs[id] ?? []).slice(0, 20);
  }
  function changeTicket(
    userId: string,
    ticket: Ticket,
    action: 'use' | 'gain',
    label: string,
    date = state().today,
  ) {
    const key = ticket === 'spin' ? 'spins' : ticket;
    (db.wallets[userId] ??= balance(userId))[key] += action === 'gain' ? 1 : -1;
    (db.ticketLogs[userId] ??= []).unshift({ date, action, ticket, label });
  }
  function giftFreeze({ toUserId }: Input) {
    const sender = requireUser();
    const { today } = state();
    const recipient = db.users.find((user) => user.id === toUserId);
    if (!recipient || !connected(recipient.id))
      fail(400, 'つながりのある相手を選んでください。');
    if (!balance(sender.id).freeze) fail(400, 'お休み券がありません。');
    if (balance(recipient.id).freeze >= ticketLimits.freeze)
      fail(400, '相手のお休み券が上限に達しています。');
    const received = `${sender.name}さんからお休み券をもらった`;
    changeTicket(
      sender.id,
      'freeze',
      'use',
      `${recipient.name}さんにお休み券を譲った`,
      today,
    );
    changeTicket(recipient.id, 'freeze', 'gain', received, today);
    notify(recipient.id, 'gift', received);
    return wallet();
  }
  function spin() {
    const { id } = requireUser();
    const { today } = state();
    const mine = balance(id);
    if (!mine.spins) fail(400, 'スピン権がありません。');
    const roll = Math.random();
    let prize: Prize =
      roll < 0.3
        ? 'freeze'
        : roll < 0.55
          ? 'advance'
          : roll < 0.8
            ? 'hint'
            : 'again';
    if (prize !== 'again' && mine[prize] >= ticketLimits[prize])
      prize = 'again';
    changeTicket(id, 'spin', 'use', 'ガチャを回した', today);
    changeTicket(
      id,
      prize === 'again' ? 'spin' : prize,
      'gain',
      prize === 'again' ? 'ガチャでもう一回' : 'ガチャで当選',
      today,
    );
    const log = (db.gachaLogs[id] ??= []);
    log.unshift({ date: today, prize });
    if (log.length > gachaLogLimit) log.pop();
    return { prize, wallet: wallet() };
  }
  function history(
    habit: Habit,
    start: string,
    end: string,
    includeEnd = false,
  ): HistoryEntry[] {
    const result = [];
    const { frequency, weekdays } = habit;
    const stop = periodKey(end, frequency, weekdays);
    for (
      let key = isDue(start, frequency, weekdays)
        ? periodKey(start, frequency, weekdays)
        : next(start, frequency, weekdays);
      key < stop || (includeEnd && key === stop);
      key = next(key, frequency, weekdays)
    ) {
      const checkedIn = db.checkins[habit.id].has(key);
      const viaFreeze = !checkedIn && db.freezes[habit.id].has(key);
      const viaAdvance =
        !checkedIn && !viaFreeze && db.prechecks[habit.id].has(key);
      const viaRepair =
        !checkedIn &&
        !viaFreeze &&
        !viaAdvance &&
        db.repairs[habit.id].has(key);
      result.push({
        periodKey: key,
        checked: checkedIn || viaFreeze || viaAdvance || viaRepair,
        viaRepair,
        viaFreeze,
        viaAdvance,
      });
    }
    return result;
  }
  function habitTimeline(
    habit: Habit,
    records: HistoryEntry[],
    currentKey: string,
  ) {
    const eventsByPeriod = new Map<string, TimelineEvent[]>();
    for (const capsule of db.capsules) {
      if (capsule.habitId !== habit.id) continue;
      for (const [type, date] of [
        ['created', capsule.createdDate],
        ['opened', capsule.openedDate],
      ] as const) {
        if (!date) continue;
        const key = periodKey(date, habit.frequency, habit.weekdays);
        if (!eventsByPeriod.has(key)) eventsByPeriod.set(key, []);
        eventsByPeriod
          .get(key)!
          .push({ capsuleId: capsule.id, title: capsule.title, type });
      }
    }
    return records.map((row) => {
      const current = row.periodKey === currentKey;
      const state = row.viaRepair
        ? 'repair'
        : row.viaAdvance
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
    const today = habit.graduatedAt ?? state().today;
    const records = history(habit, habit.createdDate, today, true);
    const timeline = habitTimeline(
      habit,
      records,
      periodKey(today, habit.frequency, habit.weekdays),
    );
    return {
      ...habitViewAt(habit, today, records),
      ...(habit.seasonMonth && { seasonMonth: habit.seasonMonth }),
      ...(habit.lineage && { lineage: habit.lineage }),
      timeline,
      visibility: habit.visibility,
      category: habit.category,
      cheerCount: cheerCount(habit.id),
      latestCheerComment: latestCheerComment(habit.id),
    };
  }
  function habitViewAt(
    habit: Habit,
    today: string,
    past = history(habit, habit.createdDate, today, true),
  ) {
    const { id, name, frequency, weekdays, createdDate } = habit;
    const isDueToday = isDue(today, frequency, weekdays);
    const checkedCurrentPeriod = isDueToday && (past.pop()?.checked ?? false);
    const brokePeriod = past.find((row) => !row.checked)?.periodKey || null;
    const usedCount = db.repairs[id].size;
    const eligible =
      !habit.graduatedAt &&
      brokePeriod !== null &&
      usedCount < revivalLimit &&
      next(brokePeriod, frequency, weekdays) ===
        periodKey(today, frequency, weekdays);
    let currentStreak = 0;
    let maxStreak = 0;
    for (const row of past) {
      currentStreak = row.checked ? currentStreak + 1 : 0;
      maxStreak = Math.max(maxStreak, currentStreak);
    }
    currentStreak += Number(checkedCurrentPeriod);
    maxStreak = Math.max(maxStreak, currentStreak);
    const target = milestoneTargets.find((target) => target > maxStreak);
    const nextPeriod = next(
      periodKey(today, frequency, weekdays),
      frequency,
      weekdays,
    );
    const nextStart = frequency === 'monthly' ? `${nextPeriod}-01` : nextPeriod;
    return {
      id,
      name,
      frequency,
      ...(weekdays && { weekdays }),
      isDueToday,
      createdDate,
      archived: !!habit.archived,
      graduated: !!habit.graduatedAt,
      ...(habit.graduatedAt && { graduatedAt: habit.graduatedAt }),
      frozenPeriods: [...db.freezes[id]].sort(),
      nextMissedPeriod: brokePeriod,
      revival: {
        eligible,
        available: eligible && checkedCurrentPeriod,
        usedCount,
        limit: revivalLimit,
      },
      nextPeriodPrechecked: db.prechecks[id].has(nextPeriod),
      precheckedPeriods: [...db.prechecks[id]].sort(),
      ...(brokePeriod
        ? { status: 'broken' as const, brokePeriod }
        : { status: 'active' as const, brokePeriod: null }),
      checkedCurrentPeriod,
      periodRemainingDays:
        frequency === 'weekdays' && isDueToday
          ? 0
          : (Date.parse(nextStart) - Date.parse(today)) / DAY -
            Number(frequency !== 'weekdays'),
      currentStreak,
      maxStreak,
      nextMilestone: target ? { target, remaining: target - maxStreak } : null,
    };
  }
  function capsuleView(capsule: Capsule): CapsuleView {
    const view = capsuleState(capsule);
    if (!capsule.recipientId) return view;
    const sender = byId(db.users, byId(db.habits, capsule.habitId).ownerId);
    const recipient = byId(db.users, capsule.recipientId);
    const promise = {
      fromUserId: sender.id,
      fromUserName: sender.name,
      toUserId: recipient.id,
      toUserName: recipient.name,
    };
    if (db.currentUserId === recipient.id && view.status === 'locked') {
      const { id, habitId, openDate, kind } = view;
      return {
        id,
        habitId,
        openDate,
        kind,
        promise,
        status: 'locked',
        undelivered: true,
        hasPhoto: view.hasPhoto,
      };
    }
    if (db.currentUserId === recipient.id && view.status === 'sealed')
      return { ...view, title: '届いたカプセル', promise };
    return { ...view, promise };
  }
  function groupState(capsule: GroupCapsule, today: string): CapsuleState {
    const { body, photo, groupMembers, openDate, ...meta } = capsule;
    const start = openDate && addDays(openDate, -meta.groupDays);
    const end = openDate && openDate < today ? openDate : today;
    const missed: string[] = [];
    let canCoverMisses = true;
    let creatorHistory: HistoryEntry[] = [];
    const members = groupMembers.map(({ userId, habitId }) => {
      const name = byId(db.users, userId).name;
      if (!habitId)
        return {
          userId,
          habitId,
          name,
          habitName: null,
          status: 'pending' as const,
        };
      const habit = byId(db.habits, habitId);
      const records = start ? history(habit, start, end) : [];
      if (habitId === meta.habitId) creatorHistory = records;
      const gaps = records.filter((record) => !record.checked);
      if (
        gaps.length &&
        (habit.graduatedAt || gaps.length > balance(habit.ownerId).freeze)
      )
        canCoverMisses = false;
      for (const record of gaps)
        missed.push(
          record.periodKey + (habit.frequency === 'monthly' ? '-01' : ''),
        );
      return {
        userId,
        habitId,
        name,
        habitName: habit.name,
        status: !start
          ? ('joined' as const)
          : gaps.length
            ? ('broken' as const)
            : ('active' as const),
      };
    });
    const common = { ...meta, groupMembers: members };
    if (!openDate) return { ...common, openDate: null, status: 'forming' };
    const dated = { ...common, openDate, hasPhoto: !!photo };
    if (meta.openedDate)
      return {
        ...common,
        openDate,
        status: 'opened',
        openedDate: meta.openedDate,
        body,
        history: creatorHistory,
        openedStreak: creatorHistory.length,
      };
    if (missed.length)
      return {
        ...dated,
        status: 'locked',
        missedCount: missed.length,
        firstMissedDate: missed.sort()[0],
        rescuable: canCoverMisses,
      };
    if (today >= openDate) return { ...dated, status: 'openable' };
    const habit = byId(db.habits, meta.habitId);
    return {
      ...dated,
      status: 'sealed',
      remainingDays: (Date.parse(openDate) - Date.parse(today)) / DAY,
      conditions: [],
      remainingPeriods: periodsBetween(
        today,
        openDate,
        habit.frequency,
        habit.weekdays,
      ),
    };
  }
  function capsuleState(capsule: Capsule): CapsuleState {
    if (capsule.kind === 'group') return groupState(capsule, state().today);
    const { body, photo, ...meta } = capsule;
    const today = state().today;
    const habit = byId(db.habits, meta.habitId);
    if (meta.openedDate) {
      const milestone = meta.kind === 'milestone';
      const records = history(
        habit,
        meta.kind === 'graduation' ? habit.createdDate : meta.createdDate,
        milestone ? meta.openedDate : meta.openDate,
        milestone || meta.kind === 'graduation',
      );
      return {
        ...meta,
        openedDate: meta.openedDate,
        status: 'opened',
        body,
        ...(photo && { photo }),
        history: records,
        openedStreak: records.filter((row) => row.checked).length,
      };
    }
    if (meta.kind === 'milestone') {
      const { maxStreak } = habitViewAt(habit, habit.graduatedAt ?? today);
      if (maxStreak >= meta.milestoneTarget)
        return { ...meta, status: 'openable' as const, hasPhoto: false };
      return {
        ...meta,
        status: 'sealed' as const,
        progressPeriods: maxStreak,
        hasPhoto: false,
        conditions: [],
        remainingPeriods: meta.milestoneTarget - maxStreak,
      };
    }
    if (meta.kind === 'anniversary') {
      meta.targetDate = meta.openDate;
      meta.onTrack =
        !meta.repairLockedPeriod &&
        history(habit, meta.createdDate, today).every((row) => row.checked);
    }
    const conditions = (meta.extraConditions ?? []).map(({ type, target }) => {
      const current =
        type === 'cheers' ? cheerCount(habit.id) : followerCount(habit.ownerId);
      return { type, target, current, met: current >= target };
    });
    const beforeDate = today < meta.openDate;
    const missed = beforeDate
      ? []
      : history(habit, meta.createdDate, meta.openDate).filter(
          (row) => !row.checked || row.periodKey === meta.repairLockedPeriod,
        );
    if (
      beforeDate ||
      (!missed.length && conditions.some((condition) => !condition.met))
    ) {
      return {
        ...meta,
        status: 'sealed' as const,
        conditions,
        hasPhoto: !!photo,
        ...(!beforeDate && meta.kind === 'anniversary' && { onTrack: true }),
        remainingDays: beforeDate
          ? (Date.parse(meta.openDate) - Date.parse(today)) / DAY
          : 0,
        ...(meta.hintRevealed ? { bodyLength: [...body].length } : {}),
        remainingPeriods: beforeDate
          ? periodsBetween(
              today,
              meta.openDate,
              habit.frequency,
              habit.weekdays,
            )
          : 0,
      };
    }
    if (!missed.length)
      return { ...meta, status: 'openable' as const, hasPhoto: !!photo };
    return {
      ...meta,
      status: 'locked' as const,
      hasPhoto: !!photo,
      missedCount: missed.length,
      rescuable:
        !habit.graduatedAt &&
        !meta.repairLockedPeriod &&
        missed.length <= balance(habit.ownerId).freeze,
      firstMissedDate:
        missed[0].periodKey + (habit.frequency === 'monthly' ? '-01' : ''),
    };
  }
  function createHabit(input: Input) {
    return newHabit(input);
  }
  function newHabit(input: Input, lineage?: Habit['lineage']) {
    requireUser();
    const name = text(input.name);
    const frequency = input.frequency;
    if (input.joinSeason !== undefined && typeof input.joinSeason !== 'boolean')
      fail(400, 'テーマ参加の指定が正しくありません。');
    if (!isFrequency(frequency)) fail(400, '頻度を選んでください。');
    const today = state().today;
    const habit: Habit = {
      id: randomUUID(),
      name,
      ownerId: db.currentUserId,
      visibility: visibilityOf(
        input.visibility === undefined ? 'public' : input.visibility,
      ),
      category: categoryOf(
        input.category === undefined ? 'その他' : input.category,
      ),
      frequency,
      ...schedule(frequency, input.weekdays),
      ...(lineage && { lineage }),
      archived: false,
      createdDate: today,
      ...(input.joinSeason && { seasonMonth: today.slice(0, 7) }),
      freezeGrantStreaks: [],
    };
    db.habits.push(habit);
    db.checkins[habit.id] = new Set();
    db.freezes[habit.id] = new Set();
    db.repairs[habit.id] = new Set();
    db.prechecks[habit.id] = new Set();
    db.capsules.push(...createMilestones(habit));
    return habitView(habit);
  }
  function inheritHabit(habitId: string) {
    const actor = requireUser();
    const source = byId(db.habits, habitId);
    if (source.ownerId === actor.id) fail(400, '自分の挑戦は引き継げません。');
    if (!published(source)) fail(400, '公開中の挑戦だけ引き継げます。');
    const { status, maxStreak } = habitViewAt(source, state().today);
    if (source.graduatedAt || status !== 'broken')
      fail(400, '途切れた挑戦だけ引き継げます。');
    const owner = byId(db.users, source.ownerId);
    const { name, frequency, category, weekdays } = source;
    const inherited = newHabit(
      { name, frequency, category, weekdays },
      {
        fromUserId: owner.id,
        fromUserName: owner.name,
        fromHabitId: source.id,
        fromHabitName: name,
        originalMaxStreak: maxStreak,
        generation: (source.lineage?.generation ?? 0) + 1,
      },
    );
    notify(
      owner.id,
      'inherit',
      `${actor.name}さんがあなたの『${name}』を引き継ぎました`,
      source.id,
    );
    return inherited;
  }
  function habits() {
    requireUser();
    return ownedHabits().map(habitView);
  }
  function setHabitVisibility(id: string, visibility: unknown) {
    requireUser();
    const habit = ownHabit(id);
    habit.visibility = visibilityOf(visibility);
    return habitView(habit);
  }
  function setHabitArchived(id: string, archived: boolean) {
    requireUser();
    const habit = unfinishedHabit(id);
    habit.archived = archived;
    return habitView(habit);
  }
  function graduate(id: string, { message }: { message?: unknown } = {}) {
    const user = requireUser();
    const habit = unfinishedHabit(id);
    if (habit.archived) fail(400, 'アーカイブ済みの習慣は卒業できません。');
    if (message !== undefined && typeof message !== 'string')
      fail(400, '最後のメッセージは文字列で指定してください。');
    const { today } = state();
    const records = history(habit, habit.createdDate, today, true);
    const checkedPeriods = records.filter((row) => row.checked).length;
    const { maxStreak } = habitViewAt(habit, today, records);
    habit.graduatedAt = today;
    db.capsules.push({
      id: randomUUID(),
      habitId: id,
      kind: 'graduation',
      title: `卒業カプセル：${habit.name}`,
      body:
        message?.trim() ||
        `『${habit.name}』を${checkedPeriods}周期続けて卒業しました。`,
      authorType: 'self',
      authorName: user.name,
      createdDate: today,
      openDate: today,
      openedDate: today,
      graduationRecord: { checkedPeriods, maxStreak },
    });
    return habitView(habit);
  }
  function moveHabit(id: string, direction: unknown) {
    requireUser();
    const rows = db.habits;
    const habit = ownHabit(id);
    const index = rows.indexOf(habit);
    if (direction !== 'up' && direction !== 'down')
      fail(400, '移動方向は up または down を指定してください。');
    const step = direction === 'up' ? -1 : 1;
    for (
      let neighbor = index + step;
      neighbor >= 0 && neighbor < rows.length;
      neighbor += step
    ) {
      if (
        rows[neighbor].ownerId !== habit.ownerId ||
        rows[neighbor].graduatedAt
      )
        continue;
      [rows[index], rows[neighbor]] = [rows[neighbor], habit];
      break;
    }
    return habits();
  }
  function grantStreakTicket(habit: Habit, streak: number, date?: string) {
    if (
      streak > 0 &&
      streak % 30 === 0 &&
      !habit.freezeGrantStreaks.includes(streak)
    ) {
      habit.freezeGrantStreaks.push(streak);
      if (balance(habit.ownerId).freeze < ticketLimits.freeze)
        changeTicket(
          habit.ownerId,
          'freeze',
          'gain',
          `${habit.name}の${streak}周期達成`,
          date,
        );
    }
  }
  function withCapsuleNotifications<Result>(
    change: () => Result,
    habitId?: string,
    promisesOrConditionalOnly = false,
  ) {
    const ids = habitId ? new Set([habitId]) : ownedHabitIds();
    return notifyCapsuleTransitions(change, (capsule) =>
      capsule.kind === 'group'
        ? !!habitId &&
          capsule.groupMembers.some((member) => member.habitId === habitId)
        : (!promisesOrConditionalOnly ||
            !!capsule.recipientId ||
            !!capsule.extraConditions?.length) &&
          (ids.has(capsule.habitId) || (!habitId && !!capsule.recipientId)),
    );
  }
  function notifyGroupTransition(
    capsule: GroupCapsule,
    before: CapsuleState['status'],
    after: CapsuleState['status'],
  ) {
    if (before === after) return;
    const message =
      after === 'openable'
        ? 'を開封できます。'
        : after === 'locked'
          ? 'は継続が途切れて未達になりました。'
          : before === 'forming' && after === 'sealed'
            ? 'は全員が参加し、封印されました。'
            : null;
    if (message)
      for (const member of capsule.groupMembers)
        notify(
          member.userId,
          'openable',
          `共同カプセル「${capsule.title}」${message}`,
          member.habitId ?? undefined,
        );
  }
  function notifyCapsuleTransitions<Result>(
    change: () => Result,
    affected: (capsule: Capsule) => boolean,
  ) {
    const pending = db.capsules
      .filter((capsule) => !capsule.openedDate && affected(capsule))
      .map((capsule) => ({ capsule, before: capsuleState(capsule).status }));
    const result = change();
    for (const { capsule, before } of pending) {
      const after = capsuleState(capsule).status;
      if (after === before) continue;
      if (capsule.kind === 'group') {
        notifyGroupTransition(capsule, before, after);
        continue;
      }
      if (capsule.recipientId && (after === 'locked' || after === 'openable')) {
        notify(
          capsule.recipientId,
          'promise',
          after === 'locked'
            ? '約束カプセルは届きませんでした。'
            : '届いた約束カプセルを開封できます。',
        );
        continue;
      }
      if (after !== 'openable') continue;
      const milestone = capsule.kind === 'milestone';
      notify(
        byId(db.habits, capsule.habitId).ownerId,
        milestone ? 'milestone' : 'openable',
        milestone
          ? `節目カプセル「${capsule.title}」に到達しました`
          : `「${capsule.title}」が開封できるようになりました`,
        capsule.habitId,
      );
    }
    return result;
  }
  function checkin(id: string) {
    requireUser();
    const habit = unfinishedHabit(id);
    const key = periodKey(state().today, habit.frequency, habit.weekdays);
    if (!isDue(key, habit.frequency, habit.weekdays))
      fail(400, '指定した曜日にだけチェックインできます。');
    if (db.checkins[id].has(key) || db.prechecks[id].has(key))
      return habitView(habit);
    return withCapsuleNotifications(() => {
      db.checkins[id].add(key);
      changeTicket(
        habit.ownerId,
        'spin',
        'gain',
        `${habit.name}にチェックイン`,
      );
      const view = habitView(habit);
      grantStreakTicket(habit, view.currentStreak);
      return view;
    }, id);
  }
  function revive(id: string) {
    requireUser();
    const habit = unfinishedHabit(id);
    const today = state().today;
    const view = habitViewAt(habit, today);
    if (view.status !== 'broken') fail(400, '途切れた習慣だけ修復できます。');
    const { brokePeriod, revival } = view;
    if (revival.usedCount >= revival.limit)
      fail(400, '復活戦の上限に達しました。');
    if (!revival.eligible) fail(400, '復活戦に挑める周期を過ぎています。');
    if (!revival.available)
      fail(400, '今の周期を先にチェックインしてください。');
    return withCapsuleNotifications(() => {
      for (const capsule of db.capsules) {
        if (
          capsule.habitId !== id ||
          capsule.kind === 'milestone' ||
          capsule.kind === 'group' ||
          capsule.openedDate ||
          capsule.openDate > today
        )
          continue;
        const before = capsuleState(capsule);
        if (
          before.status === 'locked' &&
          periodKey(before.firstMissedDate, habit.frequency) === brokePeriod
        ) {
          capsule.repairLockedPeriod = brokePeriod;
        }
      }
      db.repairs[id].add(brokePeriod);
      return habitView(habit);
    }, id);
  }
  function applyFreeze(id: string, periodKey?: unknown) {
    requireUser();
    const habit = unfinishedHabit(id);
    const today = state().today;
    if (!balance(db.currentUserId).freeze) fail(400, 'お休み券がありません');
    const target = history(habit, habit.createdDate, today).find(
      (row) =>
        !row.checked &&
        (periodKey === undefined || row.periodKey === periodKey),
    );
    if (!target) fail(400, 'カバーできる未チェックの過去周期がありません。');
    return withCapsuleNotifications(
      () => {
        db.freezes[id].add(target.periodKey);
        changeTicket(
          db.currentUserId,
          'freeze',
          'use',
          `${habit.name}の欠けをカバー`,
        );
        return habitView(habit);
      },
      id,
      true,
    );
  }
  function advanceCheckin(id: string) {
    requireUser();
    const habit = unfinishedHabit(id);
    if (!balance(db.currentUserId).advance)
      fail(400, '前倒しクリア券がありません。');
    if (habitView(habit).status === 'broken')
      fail(400, '継続中の習慣にだけ使えます');
    const key = next(
      periodKey(state().today, habit.frequency, habit.weekdays),
      habit.frequency,
      habit.weekdays,
    );
    if (
      [db.checkins, db.freezes, db.prechecks].some((records) =>
        records[id].has(key),
      )
    )
      fail(400, '次の周期はチェック済みです。');
    db.prechecks[id].add(key);
    changeTicket(
      db.currentUserId,
      'advance',
      'use',
      `${habit.name}の次の周期を前倒し`,
    );
    return habitView(habit);
  }
  function useHint(id: string) {
    requireUser();
    const capsule = byId(db.capsules, id);
    ownHabit(capsule.habitId);
    if (!balance(db.currentUserId).hint) fail(400, 'ヒント券がありません。');
    if (
      !['letter', 'anniversary'].includes(capsule.kind) ||
      capsuleView(capsule).status !== 'sealed'
    )
      fail(400, '封印中の手紙にだけ使えます。');
    if (capsule.hintRevealed) fail(400, 'この手紙のヒントは使用済みです。');
    capsule.hintRevealed = true;
    changeTicket(db.currentUserId, 'hint', 'use', '封印中の手紙の文字数を確認');
    return capsuleView(capsule);
  }
  function createGroupCapsule(input: Input) {
    const user = requireUser();
    if (input.photo !== undefined)
      fail(400, '共同カプセルには写真を添付できません。');
    const habit = ownHabit(input.habitId);
    const { memberIds, days } = input;
    if (typeof days !== 'number' || !choices[habit.frequency].includes(days))
      fail(400, '開封までの期間が正しくありません。');
    if (
      !Array.isArray(memberIds) ||
      memberIds.length < 1 ||
      memberIds.length > 4 ||
      new Set(memberIds).size !== memberIds.length ||
      !memberIds.every(
        (id: unknown): id is string =>
          id !== user.id && db.users.some((other) => other.id === id),
      )
    )
      fail(400, 'メンバーには自分以外のユーザーを1〜4人指定してください。');
    const capsule: GroupCapsule = {
      id: randomUUID(),
      kind: 'group',
      habitId: habit.id,
      authorName: user.name,
      authorType: 'self',
      title: text(input.title),
      body: text(input.body),
      createdDate: state().today,
      openDate: null,
      openedDate: null,
      groupDays: days,
      groupMembers: [
        { userId: user.id, habitId: habit.id },
        ...memberIds.map((userId) => ({ userId, habitId: null })),
      ],
    };
    db.capsules.push(capsule);
    return capsuleView(capsule);
  }
  function joinGroupCapsule(id: string, input: Input) {
    const user = requireUser();
    const capsule = byId(db.capsules, id);
    if (capsule.kind !== 'group') fail(400, '共同カプセルではありません。');
    const member = capsule.groupMembers.find(
      (other) => other.userId === user.id,
    );
    if (!member) fail(403, 'メンバーだけが参加できます。');
    if (member.habitId) fail(409, 'すでに参加しています。');
    const today = state().today;
    member.habitId = ownHabit(input.habitId).id;
    if (capsule.groupMembers.every((other) => other.habitId)) {
      capsule.openDate = addDays(today, capsule.groupDays);
      notifyGroupTransition(capsule, 'forming', 'sealed');
    }
    return capsuleView(capsule);
  }
  function createCapsule(input: Input) {
    requireUser();
    const { extraConditions } = input;
    if (extraConditions !== undefined && !validConditions(extraConditions))
      fail(
        400,
        '追加条件は応援・フォロワー各1件まで、目標は1〜50の整数で指定してください。',
      );
    if (input.replyToId !== undefined) {
      const parent = db.capsules.find((item) => item.id === input.replyToId);
      if (!parent) fail(400, '返信元のカプセルが見つかりません。');
      const habit = ownHabit(parent.habitId);
      if (!parent.openedDate)
        fail(400, '開封したカプセルにだけ返事を書けます。');
      if (input.habitId !== habit.id)
        fail(400, '返信元と同じ習慣を指定してください。');
      if (
        input.recipientId !== undefined ||
        Object.hasOwn(input, 'openOnDate') ||
        input.authorType !== 'self'
      )
        fail(
          400,
          '返事は開封までの期間を指定した自分あての手紙にしてください。',
        );
      return addCapsule(habit, input, {
        replyToId: parent.id,
        extraConditions,
      });
    }
    const habit = ownHabit(input.habitId);
    const recipientId = input.recipientId;
    if (
      recipientId !== undefined &&
      (typeof recipientId !== 'string' ||
        recipientId === habit.ownerId ||
        !db.users.some((user) => user.id === recipientId))
    )
      fail(400, '宛先には自分以外のユーザーを指定してください。');
    return addCapsule(habit, input, { recipientId, extraConditions });
  }
  function addCapsule(
    habit: Habit,
    input: Input,
    {
      recipientId,
      replyToId,
      extraConditions,
    }: Pick<Capsule, 'recipientId' | 'replyToId' | 'extraConditions'> = {},
  ) {
    const anniversary = Object.hasOwn(input, 'openOnDate');
    const { photo } = input;
    if (
      photo !== undefined &&
      (!isPhoto(photo) ||
        (input.kind !== undefined &&
          input.kind !== 'letter' &&
          input.kind !== 'anniversary'))
    )
      fail(400, '添付できる写真を選んでください。');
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
      ...(photo && { photo }),
      ...(recipientId && { recipientId }),
      ...(replyToId && { replyToId }),
      ...(extraConditions?.length && { extraConditions }),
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
    requireUser();
    const ids = ownedHabitIds();
    return db.supportRequests
      .filter((item) => ids.has(item.habitId))
      .map(supportRequestView);
  }
  function createSupportRequest({ habitId, note }: Input) {
    requireUser();
    const habit = ownHabit(habitId);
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
    requireUser();
    const request = db.supportRequests.find((row) => row.token === token);
    if (!request) fail(404, '応援リクエストが見つかりません。');
    if (request.status === 'fulfilled')
      fail(409, 'この依頼にはすでに応援が届いています。');
    const capsule = addCapsule(byId(db.habits, request.habitId), {
      ...input,
      authorType: 'supporter',
    });
    request.status = 'fulfilled';
    request.capsuleId = capsule.id;
    return capsule;
  }
  function openCapsule(id: string) {
    requireUser();
    const capsule = byId(db.capsules, id);
    if (capsule.kind === 'group') {
      if (
        !capsule.groupMembers.some(
          (member) => member.userId === db.currentUserId,
        )
      )
        fail(403, 'メンバーだけが開封できます。');
    } else if (!capsule.recipientId) ownHabit(capsule.habitId);
    else if (capsule.recipientId !== db.currentUserId)
      fail(403, '約束カプセルは宛先の本人だけが開封できます。');
    if (capsuleState(capsule).status !== 'openable')
      fail(409, 'このカプセルは開封できません。');
    capsule.openedDate = state().today;
    return capsuleView(capsule);
  }
  function advance(days: unknown) {
    requireUser();
    if (
      typeof days !== 'number' ||
      !Number.isSafeInteger(days) ||
      days < 0 ||
      db.dayOffset + days > 36500
    )
      fail(400, '時計は0〜36500日の範囲で進められます。');
    return withCapsuleNotifications(() => {
      db.dayOffset += days;
      return state();
    });
  }
  function rangeStart(unit: Comparison['unit'], endDate: string) {
    return unit === 'week'
      ? periodKey(endDate, 'weekly')
      : `${periodKey(endDate, 'monthly')}-01`;
  }
  function rangeRecords(habit: Habit, startDate: string, asOf: string) {
    return history(
      habit,
      startDate < habit.createdDate ? habit.createdDate : startDate,
      asOf,
      true,
    );
  }
  function openedInRange(ids: Set<string>, startDate: string, endDate: string) {
    return db.capsules.filter(
      (item) =>
        ids.has(item.habitId) &&
        item.openedDate &&
        item.openedDate >= startDate &&
        item.openedDate <= endDate,
    );
  }
  function compare(unit: Comparison['unit']): Comparison {
    requireUser();
    const today = state().today;
    const mine = ownedHabits();
    const ids = new Set(mine.map((habit) => habit.id));
    function stats(endDate: string): PeriodStats {
      const startDate = rangeStart(unit, endDate);
      let checkedPeriods = 0;
      let elapsedPeriods = 0;
      let bestStreak = 0;
      for (const habit of mine) {
        if (habit.createdDate > endDate) continue;
        const asOf =
          habit.graduatedAt && habit.graduatedAt < endDate
            ? habit.graduatedAt
            : endDate;
        bestStreak = Math.max(bestStreak, habitViewAt(habit, asOf).maxStreak);
        if (asOf < startDate) continue;
        const records = rangeRecords(habit, startDate, asOf);
        elapsedPeriods += records.length;
        checkedPeriods += records.filter((row) => row.checked).length;
      }
      return {
        startDate,
        endDate,
        checkedPeriods,
        achievementRate: elapsedPeriods
          ? checkedPeriods / elapsedPeriods
          : null,
        openedCapsules: openedInRange(ids, startDate, endDate).length,
        bestStreak,
      };
    }
    const current = stats(today);
    const previous = stats(addDays(current.startDate, -1));
    return {
      unit,
      current,
      previous:
        previous.checkedPeriods || previous.openedCapsules ? previous : null,
    };
  }
  function report(range: unknown): Report {
    requireUser();
    if (range !== 'week' && range !== 'month')
      fail(400, '期間は week または month を指定してください。');
    const endDate = state().today;
    const startDate = rangeStart(range, endDate);
    const inRange = (date: string) => date >= startDate && date <= endDate;
    const tickets = {
      spin: { gain: 0, use: 0 },
      freeze: { gain: 0, use: 0 },
      advance: { gain: 0, use: 0 },
      hint: { gain: 0, use: 0 },
    };
    for (const { date, action, ticket } of db.ticketLogs[db.currentUserId] ??
      []) {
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
    const mine = ownedHabits();
    const habitNames = new Map(mine.map((habit) => [habit.id, habit.name]));
    const openedCapsules = openedInRange(
      new Set(habitNames.keys()),
      startDate,
      endDate,
    )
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
    const perHabit = mine.map((habit) => {
      const asOf = habit.graduatedAt ?? endDate;
      const { id, name, frequency, currentStreak, maxStreak, status } =
        habitViewAt(habit, asOf);
      const records = rangeRecords(habit, startDate, asOf);
      const checkedPeriods = records.filter((row) => row.checked).length;
      totals.checkedPeriods += checkedPeriods;
      totals.freezeUsed += records.filter((row) => row.viaFreeze).length;
      totals.activeHabits += Number(!habit.graduatedAt && status === 'active');
      if (!habit.graduatedAt) totals.currentStreak += currentStreak;
      return {
        habitId: id,
        name,
        frequency,
        checkedPeriods,
        openedCount: openedCounts.get(id) || 0,
        currentStreak,
        maxStreak,
        status: habit.graduatedAt ? ('graduated' as const) : status,
      };
    });
    return { range, startDate, endDate, totals, openedCapsules, perHabit };
  }
  const published = (habit: Habit) =>
    habit.visibility === 'public' && !habit.archived;
  const followedByMe = (id: string) =>
    db.follows.some(
      (row) => row.followeeId === id && row.followerId === db.currentUserId,
    );
  const myCheer = (id: string) =>
    db.cheers.find(
      (row) => row.habitId === id && row.fromUserId === db.currentUserId,
    );
  function titlesFor(userId: string): Title[] {
    const { today } = state();
    const habits = db.habits.filter((habit) => habit.ownerId === userId);
    const ids = new Set(habits.map((habit) => habit.id));
    let best = 0;
    let checked = 0;
    let active = 0;
    for (const habit of habits) {
      const asOf = habit.graduatedAt ?? today;
      const records = history(habit, habit.createdDate, asOf, true);
      checked += records.filter((row) => row.checked).length;
      const { maxStreak, status } = habitViewAt(habit, asOf, records);
      best = Math.max(best, maxStreak);
      if (!habit.archived && !habit.graduatedAt && status === 'active')
        active++;
    }
    const opened = db.capsules.filter(
      (capsule) =>
        ids.has(capsule.habitId) &&
        capsule.kind === 'milestone' &&
        capsule.openedDate,
    ).length;
    const sent = db.cheers.filter(
      (cheer) => cheer.fromUserId === userId,
    ).length;
    return [
      {
        id: 'streak100',
        name: '100周期の到達者',
        description: 'ひとつの習慣を100周期連続で続ける',
        earned: best >= 100,
      },
      {
        id: 'streak30',
        name: '30周期の到達者',
        description: 'ひとつの習慣を30周期連続で続ける',
        earned: best >= 30,
      },
      {
        id: 'total365',
        name: '年間継続者',
        description: '全習慣で合計365周期をチェックする',
        earned: checked >= 365,
      },
      {
        id: 'milestone3',
        name: '節目コレクター',
        description: '節目カプセルを3件開封する',
        earned: opened >= 3,
      },
      {
        id: 'habits3',
        name: '三つの習慣の人',
        description: '3つの習慣を同時に継続する',
        earned: active >= 3,
      },
      {
        id: 'cheerer10',
        name: '応援の達人',
        description: '応援を10件送る',
        earned: sent >= 10,
      },
    ];
  }
  function userSummary(user: User, titles = titlesFor(user.id)): UserSummary {
    const titleName = titles.find((title) => title.earned)?.name;
    return {
      ...user,
      ...(titleName && { titleName }),
      isCurrent: user.id === db.currentUserId,
      publicHabits: db.habits.filter(
        (habit) => habit.ownerId === user.id && published(habit),
      ).length,
      followers: followerCount(user.id),
      following: db.follows.filter((row) => row.followerId === user.id).length,
      followedByMe: followedByMe(user.id),
    };
  }
  function users() {
    return {
      currentUserId: db.currentUserId,
      users: db.users.map((user) => userSummary(user)),
    };
  }
  function profile({ id, name, bio }: User) {
    return { id, name, bio };
  }
  function me() {
    const user = currentUser();
    return { user: user ? profile(user) : null };
  }
  function signIn({ provider, name: inputName }: Input) {
    if (!isProvider(provider)) fail(400, 'プロバイダが正しくありません。');
    const name = text(inputName);
    const { today } = state();
    const account = db.accounts.find(
      (row) => row.providerId === provider && row.accountId === name,
    );
    let user: User;
    if (account) {
      user = byId(db.users, account.userId);
    } else {
      const existing = db.users.find(
        (candidate) =>
          candidate.name === name &&
          !db.accounts.some(
            (row) => row.userId === candidate.id && row.providerId === provider,
          ),
      );
      user = existing ?? { id: randomUUID(), name, bio: '' };
      if (!existing) db.users.push(user);
      db.accounts.push({
        id: randomUUID(),
        userId: user.id,
        providerId: provider,
        accountId: name,
        createdAt: today,
      });
    }
    const token = randomBytes(24).toString('base64url');
    db.sessions.push({
      token,
      userId: user.id,
      createdAt: today,
      expiresAt: addDays(today, 30),
    });
    return { user: profile(user), token };
  }
  function signOut(token: unknown) {
    db.sessions = db.sessions.filter((session) => session.token !== token);
    return { ok: true };
  }
  function sessionUser(token: unknown) {
    if (typeof token !== 'string') return null;
    const session = db.sessions.find((row) => row.token === token);
    if (!session) return null;
    if (session.expiresAt >= state().today) return session.userId;
    signOut(token);
    return null;
  }
  function discoverItem(
    habit: Habit,
    { id, name, titleName }: DiscoverItem['owner'],
    today: string,
    records?: HistoryEntry[],
  ): DiscoverItem {
    const {
      status,
      currentStreak,
      maxStreak,
      checkedCurrentPeriod,
      isDueToday,
    } = habitViewAt(habit, today, records);
    return {
      habitId: habit.id,
      name: habit.name,
      frequency: habit.frequency,
      ...(habit.weekdays && { weekdays: habit.weekdays }),
      ...(habit.lineage && { lineage: habit.lineage }),
      isDueToday,
      category: habit.category,
      owner: { id, name, ...(titleName && { titleName }) },
      status,
      currentStreak,
      maxStreak,
      checkedCurrentPeriod,
      cheerCount: cheerCount(habit.id),
      cheeredByMe: !!myCheer(habit.id),
      latestCheerComment: latestCheerComment(habit.id),
      followedByMe: followedByMe(id),
    };
  }
  function userProfile(id: string): UserProfile {
    const user = byId(db.users, id);
    const titles = titlesFor(id);
    const summary = userSummary(user, titles);
    const { followers, following, followedByMe, isCurrent } = summary;
    const { today } = state();
    let totalCheckedPeriods = 0;
    const habits = db.habits
      .filter((habit) => habit.ownerId === id && published(habit))
      .map((habit) => {
        const asOf = habit.graduatedAt ?? today;
        const records = history(habit, habit.createdDate, asOf, true);
        totalCheckedPeriods += records.filter((row) => row.checked).length;
        const item = discoverItem(habit, summary, asOf, records);
        if (habit.graduatedAt) {
          const certificate = db.capsules.find(
            (capsule) =>
              capsule.habitId === habit.id && capsule.kind === 'graduation',
          );
          if (certificate?.graduationRecord)
            item.graduation = {
              ...certificate.graduationRecord,
              title: certificate.title,
              body: certificate.body,
              date: habit.graduatedAt,
            };
        }
        return item;
      });
    const ids = new Set(habits.map((item) => item.habitId));
    const opened = db.capsules.filter(
      (capsule) => ids.has(capsule.habitId) && capsule.openedDate,
    );
    return {
      user: profile(user),
      titles,
      isCurrent,
      followers,
      following,
      followedByMe,
      habits,
      stats: {
        totalCheckedPeriods,
        openedMilestones: opened.filter((item) => item.kind === 'milestone')
          .length,
        openedCapsules: opened.length,
      },
    };
  }
  function joinSeason(habitId: string) {
    requireUser();
    const habit = unfinishedHabit(habitId);
    if (habit.archived) fail(400, 'アーカイブした習慣では参加できません。');
    const month = state().today.slice(0, 7);
    if (habit.seasonMonth === month) fail(400, '今月はすでに参加しています。');
    if (habit.seasonMonth)
      habit.previousSeasonMonths = [
        ...(habit.previousSeasonMonths ?? []),
        habit.seasonMonth,
      ];
    habit.seasonMonth = month;
    return habitView(habit);
  }
  function season(requestedMonth?: string) {
    const { today } = state();
    const currentMonth = today.slice(0, 7);
    const month = requestedMonth ?? currentMonth;
    if (!isMonth(month)) fail(400, '対象月はYYYY-MM形式で指定してください。');
    const joined = (habit: Habit) =>
      habit.seasonMonth === month ||
      !!habit.previousSeasonMonths?.includes(month);
    const past = month < currentMonth;
    const end = new Date(`${month}-01`);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    const asOf = past ? iso(end) : today;
    const participants = db.habits
      .filter((habit) => joined(habit) && published(habit))
      .map((habit) => discoverItem(habit, byId(db.users, habit.ownerId), asOf));
    const achievers = new Map<
      string,
      { userName: string; habitName: string }
    >();
    if (past) {
      for (const item of participants) {
        if (item.status === 'active' && !achievers.has(item.owner.id))
          achievers.set(item.owner.id, {
            userName: item.owner.name,
            habitName: item.name,
          });
      }
    }
    return {
      month,
      theme: seasonTheme(Number(month.slice(5))),
      participants,
      myHabits: ownedHabits()
        .filter(
          (habit) =>
            joined(habit) ||
            (month === currentMonth && !habit.archived && !habit.graduatedAt),
        )
        .map((habit) => ({
          id: habit.id,
          name: habit.name,
          joined: joined(habit),
        })),
      ...(past && {
        summary: {
          participantCount: new Set(participants.map((item) => item.owner.id))
            .size,
          achievers: [...achievers.values()],
        },
      }),
    };
  }
  function discover({
    q,
    frequency,
    category,
  }: {
    q?: string;
    frequency?: string;
    category?: string;
  } = {}): DiscoverItem[] {
    if (frequency !== undefined && !isFrequency(frequency))
      fail(400, '頻度が正しくありません。');
    if (category !== undefined) categoryOf(category);
    const term = q?.toLowerCase();
    const { today } = state();
    const owners = new Map<string, UserSummary>();
    return db.habits
      .filter(
        (habit) =>
          published(habit) &&
          !habit.graduatedAt &&
          habit.ownerId !== db.currentUserId &&
          (frequency === undefined || frequency === habit.frequency) &&
          (category === undefined || category === habit.category),
      )
      .flatMap((habit) => {
        const owner = byId(db.users, habit.ownerId);
        if (
          term &&
          ![habit.name, owner.name, habit.category].some((value) =>
            value.toLowerCase().includes(term),
          )
        )
          return [];
        const summary = owners.get(owner.id) ?? userSummary(owner);
        owners.set(owner.id, summary);
        return [discoverItem(habit, summary, today)];
      })
      .sort(
        (first, second) =>
          second.currentStreak - first.currentStreak ||
          second.cheerCount - first.cheerCount ||
          first.name.localeCompare(second.name, 'ja'),
      );
  }
  function cheer(habitId: string, { comment }: Input = {}) {
    const actor = requireUser();
    const habit = byId(db.habits, habitId);
    if (habit.ownerId === db.currentUserId)
      fail(400, '自分の挑戦には応援できません。');
    if (habit.visibility !== 'public')
      fail(400, '公開中の挑戦にだけ応援できます。');
    if (comment !== undefined && typeof comment !== 'string')
      fail(400, 'コメントは文字列で指定してください。');
    const trimmed = comment?.trim();
    if (trimmed && [...trimmed].length > 100)
      fail(400, 'コメントは100文字以内で入力してください。');
    const existing = myCheer(habitId);
    return notifyCapsuleTransitions(
      () => {
        if (!existing || (trimmed && trimmed !== existing.comment)) {
          if (existing) db.cheers.splice(db.cheers.indexOf(existing), 1);
          db.cheers.push({
            habitId,
            fromUserId: actor.id,
            date: existing?.date ?? state().today,
            ...(trimmed && { comment: trimmed }),
          });
        }
        if (!existing) {
          notify(
            habit.ownerId,
            'cheer',
            `${actor.name}さんが「${habit.name}」を応援しました`,
            habitId,
          );
        }
        return { habitId, cheerCount: cheerCount(habitId), cheeredByMe: true };
      },
      (capsule) =>
        !existing &&
        capsule.habitId === habitId &&
        !!capsule.extraConditions?.some(({ type }) => type === 'cheers'),
    );
  }
  function followerCount(id: string) {
    return db.follows.filter((row) => row.followeeId === id).length;
  }
  function setFollowing(id: string, following: boolean) {
    const actor = requireUser();
    const user = byId(db.users, id);
    if (id === db.currentUserId) fail(400, '自分はフォローできません。');
    if (following && !followedByMe(id)) {
      notifyCapsuleTransitions(
        () => {
          db.follows.push({ followerId: db.currentUserId, followeeId: id });
          notify(id, 'follow', `${actor.name}さんがあなたをフォローしました`);
        },
        (capsule) =>
          !!capsule.extraConditions?.some(({ type }) => type === 'followers') &&
          byId(db.habits, capsule.habitId).ownerId === id,
      );
    }
    if (!following)
      db.follows = db.follows.filter(
        (row) => row.followerId !== db.currentUserId || row.followeeId !== id,
      );
    return userSummary(user);
  }
  function feed(): FeedData {
    requireUser();
    const following = db.users
      .filter((user) => followedByMe(user.id))
      .map((user) => userSummary(user));
    const items: FeedItem[] = [];
    for (const habit of db.habits) {
      const owner = following.find((user) => user.id === habit.ownerId);
      if (!owner || !published(habit)) continue;
      const event = (
        date: string,
        type: FeedItem['type'],
        text: string,
        comment?: string,
      ) =>
        items.push({
          date,
          type,
          text,
          ...(comment && { comment }),
          habitId: habit.id,
          habitName: habit.name,
          userId: owner.id,
          userName: owner.name,
        });
      event(habit.createdDate, 'started', `「${habit.name}」を始めました`);
      for (const capsule of db.capsules)
        if (
          !capsule.recipientId &&
          capsule.habitId === habit.id &&
          capsule.openedDate
        )
          event(
            capsule.openedDate,
            'opened',
            `「${capsule.title}」を開封しました`,
          );
      for (const cheer of db.cheers)
        if (cheer.habitId === habit.id)
          event(
            cheer.date,
            'cheered',
            `${byId(db.users, cheer.fromUserId).name}さんが「${habit.name}」を応援しました`,
            cheer.comment,
          );
    }
    return {
      following,
      items: items
        .sort((first, second) => second.date.localeCompare(first.date))
        .slice(0, 30),
    };
  }
  function exportData(): Backup {
    requireUser();
    const exportedAt = state().today;
    const serialize = (records: PeriodRecords) =>
      Object.fromEntries(
        Object.entries(records).map(([id, keys]) => [id, [...keys].sort()]),
      );
    return structuredClone({
      app: 'streakseal',
      version: 3,
      exportedAt,
      users: db.users,
      accounts: db.accounts,
      currentUserId: db.currentUserId,
      follows: db.follows,
      cheers: db.cheers,
      notifications: db.notifications,
      dayOffset: db.dayOffset,
      settledDate: db.settledDate,
      habits: db.habits,
      ...backupCapsules(
        db.capsules,
        backupKey,
        new Set(
          db.habits
            .filter(
              (habit) =>
                habit.visibility === 'private' &&
                habit.ownerId !== db.currentUserId,
            )
            .map((habit) => habit.id),
        ),
      ),
      wallets: Object.fromEntries(db.users.map(({ id }) => [id, balance(id)])),
      ticketLogs: Object.fromEntries(
        db.users.map(({ id }) => [id, db.ticketLogs[id] ?? []]),
      ),
      gachaLogs: Object.fromEntries(
        db.users.map(({ id }) => [id, db.gachaLogs[id] ?? []]),
      ),
      supportRequests: db.supportRequests,
      checkins: serialize(db.checkins),
      freezes: serialize(db.freezes),
      repairs: serialize(db.repairs),
      prechecks: serialize(db.prechecks),
    });
  }
  function importData(data: unknown) {
    requireUser();
    const count = (value: unknown): value is number =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    const identifier = (value: unknown): value is string =>
      typeof value === 'string' &&
      /^[\w-]+$/.test(value) &&
      !Object.hasOwn(Object.prototype, value);
    if (!object(data) || data.app !== 'streakseal')
      fail(400, 'streakseal のバックアップを指定してください。');
    if (data.version !== 2 && data.version !== 3)
      fail(400, 'バックアップのバージョンに対応していません。');
    const {
      users,
      accounts = [],
      notifications = [],
      follows,
      cheers,
      currentUserId = 'me',
      habits,
      dayOffset = 0,
      supportRequests = [],
    } = data;
    const capsules = restoreCapsules(
      data.capsules,
      data.sealedPromises,
      backupKey,
    );
    if (!count(dayOffset) || dayOffset > 36500)
      fail(400, 'デモ時計の日数が正しくありません。');
    const today = addDays(realToday(), dayOffset);
    const { settledDate = today } = data;
    if (!date(settledDate)) fail(400, '精算日が正しくありません。');
    const validWallet = (value: unknown): value is Wallet =>
      object(value) &&
      ['spins', 'freeze', 'advance', 'hint'].every((key) => count(value[key]));
    if (
      !Array.isArray(users) ||
      !users.every(
        (user: unknown): user is User =>
          object(user) &&
          identifier(user.id) &&
          typeof user.name === 'string' &&
          typeof user.bio === 'string',
      )
    )
      fail(400, 'ユーザーの形式が正しくありません。');
    const userIds = new Set(users.map((user) => user.id));
    const knownUser = (id: unknown): id is string =>
      typeof id === 'string' && userIds.has(id);
    if (userIds.size !== users.length || !knownUser(currentUserId))
      fail(400, 'ユーザーIDが正しくありません。');
    function userMap<Item>(
      source: unknown,
      valid: (value: unknown) => value is Item,
      message: string,
    ): Record<string, Item> {
      if (!object(source)) fail(400, message);
      return Object.fromEntries(
        Object.entries(source).map(([id, value]) => {
          if (!knownUser(id) || !valid(value)) fail(400, message);
          return [id, value];
        }),
      );
    }
    const legacy = data.version === 2;
    const wallets = userMap(
      legacy ? { me: data.wallet } : data.wallets,
      validWallet,
      'チケットの所持数が正しくありません。',
    );
    if (
      !Array.isArray(accounts) ||
      !accounts.every(
        (row: unknown): row is Account =>
          object(row) &&
          identifier(row.id) &&
          knownUser(row.userId) &&
          isProvider(row.providerId) &&
          typeof row.accountId === 'string' &&
          row.accountId.trim().length > 0 &&
          date(row.createdAt),
      ) ||
      new Set(accounts.map((row) => row.id)).size !== accounts.length ||
      new Set(accounts.map((row) => `${row.providerId}:${row.accountId}`))
        .size !== accounts.length
    )
      fail(400, 'アカウントの形式が正しくありません。');
    if (
      !Array.isArray(follows) ||
      !follows.every(
        (row: unknown): row is Follow =>
          object(row) &&
          knownUser(row.followerId) &&
          knownUser(row.followeeId) &&
          row.followerId !== row.followeeId,
      ) ||
      new Set(follows.map((row) => `${row.followerId}:${row.followeeId}`))
        .size !== follows.length
    )
      fail(400, 'フォローの形式が正しくありません。');
    if (
      !Array.isArray(habits) ||
      !habits.every(
        (habit: unknown): habit is Habit =>
          object(habit) &&
          identifier(habit.id) &&
          knownUser(habit.ownerId) &&
          isVisibility(habit.visibility) &&
          isCategory(habit.category) &&
          (habit.seasonMonth === undefined || isMonth(habit.seasonMonth)) &&
          (habit.previousSeasonMonths === undefined ||
            (Array.isArray(habit.previousSeasonMonths) &&
              habit.previousSeasonMonths.every(isMonth))) &&
          typeof habit.name === 'string' &&
          (habit.lineage === undefined ||
            (object(habit.lineage) &&
              knownUser(habit.lineage.fromUserId) &&
              identifier(habit.lineage.fromHabitId) &&
              typeof habit.lineage.fromUserName === 'string' &&
              typeof habit.lineage.fromHabitName === 'string' &&
              count(habit.lineage.originalMaxStreak) &&
              count(habit.lineage.generation) &&
              habit.lineage.generation > 0)) &&
          (habit.archived === undefined ||
            typeof habit.archived === 'boolean') &&
          isFrequency(habit.frequency) &&
          date(habit.createdDate) &&
          (habit.graduatedAt === undefined ||
            (!habit.archived &&
              date(habit.graduatedAt) &&
              habit.graduatedAt >= habit.createdDate &&
              habit.graduatedAt <= today)) &&
          habit.createdDate <= today &&
          habit.createdDate <= settledDate &&
          Array.isArray(habit.freezeGrantStreaks),
      )
    )
      fail(400, '習慣の形式が正しくありません。');
    const ids = new Set(habits.map((habit) => habit.id));
    if (ids.size !== habits.length) fail(400, '習慣のIDが重複しています。');
    if (
      !Array.isArray(notifications) ||
      !notifications.every(
        (item: unknown): item is AppNotification =>
          object(item) &&
          identifier(item.id) &&
          knownUser(item.userId) &&
          [
            'cheer',
            'follow',
            'openable',
            'milestone',
            'promise',
            'inherit',
            'gift',
          ].some((type) => type === item.type) &&
          typeof item.text === 'string' &&
          date(item.date) &&
          typeof item.read === 'boolean' &&
          (item.habitId === undefined ||
            (typeof item.habitId === 'string' && ids.has(item.habitId))),
      ) ||
      new Set(notifications.map((item) => item.id)).size !==
        notifications.length
    )
      fail(400, '通知の形式が正しくありません。');
    if (
      !Array.isArray(cheers) ||
      !cheers.every(
        (row: unknown): row is Cheer =>
          object(row) &&
          typeof row.habitId === 'string' &&
          ids.has(row.habitId) &&
          knownUser(row.fromUserId) &&
          (row.comment === undefined ||
            (typeof row.comment === 'string' &&
              !!row.comment &&
              row.comment === row.comment.trim() &&
              [...row.comment].length <= 100)) &&
          date(row.date),
      ) ||
      new Set(cheers.map((row) => `${row.habitId}:${row.fromUserId}`)).size !==
        cheers.length
    )
      fail(400, '応援の形式が正しくありません。');
    const validGroup = (item: Input) => {
      const creator = habits.find((habit) => habit.id === item.habitId);
      const members = item.groupMembers;
      return (
        !!creator &&
        typeof item.groupDays === 'number' &&
        choices[creator.frequency].includes(item.groupDays) &&
        !item.recipientId &&
        !item.replyToId &&
        Array.isArray(members) &&
        members.length >= 2 &&
        members.length <= 5 &&
        members.every(
          (member: unknown) =>
            object(member) &&
            knownUser(member.userId) &&
            (member.habitId === null ||
              habits.some(
                (habit: Habit) =>
                  habit.id === member.habitId &&
                  habit.ownerId === member.userId,
              )),
        ) &&
        new Set(members.map((member) => member.userId)).size ===
          members.length &&
        members.some((member) => member.habitId === creator.id) &&
        (members.some((member) => member.habitId === null)
          ? item.openDate === null && item.openedDate === null
          : date(item.openDate) &&
            date(item.createdDate) &&
            addDays(item.openDate, -item.groupDays) >= item.createdDate &&
            (item.openedDate === null ||
              (date(item.openedDate) && item.openedDate >= item.openDate)))
      );
    };
    if (
      !Array.isArray(capsules) ||
      !capsules.every(
        (item: unknown): item is Capsule =>
          object(item) &&
          identifier(item.id) &&
          typeof item.habitId === 'string' &&
          ids.has(item.habitId) &&
          (item.replyToId === undefined || identifier(item.replyToId)) &&
          (item.recipientId === undefined ||
            (item.kind !== 'milestone' &&
              knownUser(item.recipientId) &&
              habits.find((habit) => habit.id === item.habitId)?.ownerId !==
                item.recipientId)) &&
          typeof item.body === 'string' &&
          (item.photo === undefined ||
            ((item.kind === 'letter' || item.kind === 'anniversary') &&
              isPhoto(item.photo))) &&
          typeof item.title === 'string' &&
          typeof item.authorName === 'string' &&
          (item.extraConditions === undefined ||
            ((item.kind === 'letter' || item.kind === 'anniversary') &&
              validConditions(item.extraConditions))) &&
          (item.kind === 'graduation' || item.graduationRecord === undefined) &&
          (item.hintRevealed === undefined ||
            typeof item.hintRevealed === 'boolean') &&
          (item.onTrack === undefined || typeof item.onTrack === 'boolean') &&
          (item.repairLockedPeriod === undefined ||
            typeof item.repairLockedPeriod === 'string') &&
          date(item.createdDate) &&
          (item.openedDate === null || date(item.openedDate)) &&
          (item.kind === 'group'
            ? validGroup(item)
            : item.kind === 'milestone'
              ? count(item.milestoneTarget)
              : item.kind === 'graduation'
                ? item.createdDate === item.openDate &&
                  item.createdDate === item.openedDate &&
                  !item.recipientId &&
                  !item.replyToId &&
                  object(item.graduationRecord) &&
                  count(item.graduationRecord.checkedPeriods) &&
                  count(item.graduationRecord.maxStreak) &&
                  habits.find((habit) => habit.id === item.habitId)
                    ?.graduatedAt === item.createdDate
                : ['letter', 'anniversary'].some(
                    (value) => value === item.kind,
                  ) && date(item.openDate)),
      ) ||
      new Set(capsules.map((item) => item.id)).size !== capsules.length
    )
      fail(400, 'カプセルの形式が正しくありません。');
    const graduations = capsules.filter((item) => item.kind === 'graduation');
    if (
      graduations.length !==
        habits.filter((habit) => habit.graduatedAt).length ||
      new Set(graduations.map((item) => item.habitId)).size !==
        graduations.length
    )
      fail(400, '卒業した習慣には卒業カプセルが1つ必要です。');
    const capsuleById = new Map(capsules.map((item) => [item.id, item]));
    const checked = new Set<string>();
    for (const capsule of capsules) {
      let child = capsule;
      const path = new Set<string>();
      while (child.replyToId && !checked.has(child.id)) {
        const parent = capsuleById.get(child.replyToId);
        if (
          !parent?.openedDate ||
          parent.habitId !== child.habitId ||
          path.has(child.id) ||
          child.kind !== 'letter' ||
          child.recipientId ||
          child.authorType !== 'self'
        )
          fail(400, '往復書簡のつながりが正しくありません。');
        path.add(child.id);
        child = parent;
      }
      for (const id of path) checked.add(id);
    }
    const ticketLogs = userMap(
      legacy
        ? { me: data.ticketLog === undefined ? [] : data.ticketLog }
        : data.ticketLogs,
      (log): log is TicketEntry[] =>
        Array.isArray(log) &&
        log.every(
          (entry: unknown): entry is TicketEntry =>
            object(entry) &&
            date(entry.date) &&
            typeof entry.label === 'string' &&
            ['spin', 'freeze', 'advance', 'hint'].some(
              (value) => value === entry.ticket,
            ),
        ),
      'チケット履歴が正しくありません。',
    );
    const gachaLogs = userMap(
      legacy
        ? { me: data.gachaLog === undefined ? [] : data.gachaLog }
        : data.gachaLogs,
      (log): log is GachaEntry[] =>
        Array.isArray(log) &&
        log.every(
          (entry: unknown): entry is GachaEntry =>
            object(entry) &&
            date(entry.date) &&
            ['freeze', 'advance', 'hint', 'again'].some(
              (value) => value === entry.prize,
            ),
        ),
      'ガチャ履歴が正しくありません。',
    );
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

    const restore = (
      name: 'checkins' | 'freezes' | 'prechecks' | 'repairs',
    ) => {
      const source =
        name === 'repairs' && data.repairs === undefined ? {} : data[name];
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
        if (name === 'repairs' && records[id].size > revivalLimit)
          fail(400, '復活戦の上限を超えています。');
      }
      for (const { id } of habits) records[id] ??= new Set();
      return records;
    };
    const replacement = {
      ...structuredClone({
        users,
        accounts,
        sessions: [],
        notifications,
        follows,
        cheers,
        currentUserId: 'me',
        dayOffset,
        settledDate,
        habits: habits.map(({ weekdays, ...habit }) => ({
          ...habit,
          ...schedule(habit.frequency, weekdays),
        })),
        capsules,
        wallets,
        ticketLogs,
        supportRequests,
      }),
      gachaLogs: Object.fromEntries(
        Object.entries(gachaLogs).map(([id, log]) => [
          id,
          log
            .slice(0, gachaLogLimit)
            .map(({ date, prize }) => ({ date, prize })),
        ]),
      ),
      checkins: restore('checkins'),
      freezes: restore('freezes'),
      repairs: restore('repairs'),
      prechecks: restore('prechecks'),
    };
    Object.assign(db, replacement);
    return state();
  }
  return {
    state,
    notifications,
    markNotificationsRead,
    users,
    userProfile,
    signIn,
    signOut,
    sessionUser,
    me,
    discover,
    season,
    joinSeason,
    cheer,
    feed,
    setHabitVisibility,
    follow: (id: string) => setFollowing(id, true),
    unfollow: (id: string) => setFollowing(id, false),
    exportData,
    importData,
    habits,
    setHabitArchived,
    graduate,
    moveHabit,
    capsules: () => {
      requireUser();
      const ids = ownedHabitIds();
      return db.capsules
        .filter(
          (item) =>
            ids.has(item.habitId) ||
            item.recipientId === db.currentUserId ||
            (item.kind === 'group' &&
              item.groupMembers.some(
                (member) => member.userId === db.currentUserId,
              )),
        )
        .map(capsuleView);
    },
    report,
    compare,
    createSupportRequest,
    supportRequests,
    respondSupportRequest,
    wallet,
    giftFreeze,
    spin,
    gachaHistory,
    createHabit,
    inheritHabit,
    checkin,
    applyFreeze,
    revive,
    advanceCheckin,
    useHint,
    createCapsule,
    createGroupCapsule,
    joinGroupCapsule,
    openCapsule,
    advance,
    reset() {
      requireUser();
      Object.assign(db, initialData());
      return state();
    },
  };
}
