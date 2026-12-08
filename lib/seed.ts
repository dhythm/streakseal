import type { Habit, Capsule, Database, Frequency } from './types';
export default function seed(
  today: string,
  addDays: (date: string, days: number) => string,
  periodKey: (date: string, frequency: Frequency) => string,
  createMilestones: (habit: Habit) => Extract<Capsule, { kind: 'milestone' }>[],
): Database {
  const date = (days: number) => addDays(today, days);
  const habits: Habit[] = [
    {
      id: 'run',
      name: 'ランニング',
      frequency: 'daily',
      createdDate: date(-40),
      freezeGrantStreaks: [30],
    },
    {
      id: 'english',
      name: '英語の勉強',
      frequency: 'weekly',
      createdDate: date(-70),
      freezeGrantStreaks: [],
    },
    {
      id: 'early',
      name: '早起き',
      frequency: 'daily',
      createdDate: date(-30),
      freezeGrantStreaks: [],
    },
  ];
  const checkins = Object.fromEntries(
    habits.map((habit) => [habit.id, new Set<string>()]),
  );
  const freezes = Object.fromEntries(
    habits.map((habit) => [habit.id, new Set<string>()]),
  );
  const prechecks = Object.fromEntries(
    habits.map((habit) => [habit.id, new Set<string>()]),
  );
  for (let days = -40; days < 0; days++) checkins.run.add(date(days));
  for (let days = -70; days <= 0; days += 7)
    checkins.english.add(periodKey(date(days), 'weekly'));
  const frozenWeek = periodKey(date(-21), 'weekly');
  checkins.english.delete(frozenWeek);
  freezes.english.add(frozenWeek);
  for (let days = -30; days < -10; days++) checkins.early.add(date(days));
  const capsule = (
    id: string,
    habitId: string,
    title: string,
    body: string,
    created: number,
    open: number,
    authorName = '自分',
    opened: number | null = null,
  ): Capsule => ({
    id,
    habitId,
    kind: 'letter',
    title,
    body,
    createdDate: date(created),
    openDate: date(open),
    openedDate: opened === null ? null : date(opened),
    authorName,
    authorType: authorName === '自分' ? 'self' : 'supporter',
  });
  return {
    dayOffset: 0,
    settledDate: today,
    habits,
    checkins,
    freezes,
    prechecks,
    supportRequests: [
      {
        token: 'demo-request',
        habitId: 'english',
        note: '来月、英語の試験を受けます。応援メッセージをもらえると頑張れます！',
        createdDate: date(-2),
        status: 'pending',
        capsuleId: null,
      },
    ],
    wallet: { spins: 1, freeze: 2, advance: 1, hint: 1 },
    gachaLog: [],
    ticketLog: [
      {
        date: date(-21),
        action: 'use',
        ticket: 'freeze',
        label: '英語の勉強の欠けをカバー',
      },
    ],
    capsules: [
      capsule(
        'letter-a',
        'run',
        '1か月続けた自分へ',
        '最初の一歩を覚えていますか。今日まで走り続けた自分を、思いきり褒めてあげよう。',
        -30,
        1,
      ),
      capsule(
        'letter-b',
        'run',
        '走り続けるあなたへ',
        '毎日少しずつ進む姿に、私も元気をもらっています。次は一緒に走ろう！',
        -5,
        20,
        'ミホ',
      ),
      capsule(
        'letter-c',
        'english',
        '積み重ねた時間に',
        '最初は聞き取れなかった言葉が、少しずつわかるようになったね。来週も楽しんで。',
        -35,
        -5,
        '自分',
        -5,
      ),
      capsule(
        'letter-d',
        'early',
        '朝の光を浴びる自分へ',
        '静かな朝を楽しめていますか。',
        -30,
        -3,
      ),
      ...habits
        .flatMap(createMilestones)
        .map((item) =>
          item.habitId === 'run' && item.milestoneTarget === 10
            ? { ...item, openedDate: date(-30) }
            : item,
        ),
    ],
  };
}
