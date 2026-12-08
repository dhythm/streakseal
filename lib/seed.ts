import type {
  Habit,
  Capsule,
  Database,
  Frequency,
  Category,
  Visibility,
  User,
} from './types';
export const defaultUsers = (): User[] => [
  { id: 'me', name: '自分', bio: '継続の記録をつけています。' },
  { id: 'miho', name: 'ミホ', bio: '読書と編み物が好きです。' },
  { id: 'kenji', name: 'ケンジ', bio: '筋トレで体づくりをしています。' },
  { id: 'aoi', name: 'あおい', bio: 'ピアノと日記を続けています。' },
  { id: 'sora', name: 'そら', bio: '学習の記録をつけています。' },
];
export default function seed(
  today: string,
  addDays: (date: string, days: number) => string,
  periodKey: (date: string, frequency: Frequency) => string,
  createMilestones: (habit: Habit) => Extract<Capsule, { kind: 'milestone' }>[],
): Database {
  const date = (days: number) => addDays(today, days);
  const habit = (
    id: string,
    name: string,
    ownerId: string,
    frequency: Frequency,
    days: number,
    category: Category,
    visibility: Visibility = 'public',
  ): Habit => ({
    id,
    name,
    ownerId,
    frequency,
    createdDate: date(days),
    category,
    visibility,
    freezeGrantStreaks: [],
  });
  const habits: Habit[] = [
    {
      id: 'run',
      ownerId: 'me',
      visibility: 'public',
      category: '運動',
      name: 'ランニング',
      frequency: 'daily',
      createdDate: date(-40),
      freezeGrantStreaks: [30],
    },
    {
      id: 'english',
      ownerId: 'me',
      visibility: 'public',
      category: '学習',
      name: '英語の勉強',
      frequency: 'weekly',
      createdDate: date(-70),
      freezeGrantStreaks: [],
    },
    {
      id: 'early',
      ownerId: 'me',
      visibility: 'private',
      category: '生活',
      name: '早起き',
      frequency: 'daily',
      createdDate: date(-30),
      freezeGrantStreaks: [],
    },
    habit('miho-book', '読書', 'miho', 'daily', -25, '学習'),
    habit('miho-knit', '編み物', 'miho', 'weekly', -35, '創作'),
    habit('kenji-gym', '筋トレ', 'kenji', 'daily', -60, '運動'),
    habit('aoi-piano', 'ピアノの練習', 'aoi', 'weekly', -49, '創作'),
    habit('aoi-diary', '日記', 'aoi', 'daily', -20, '生活'),
    habit('sora-study', 'プログラミング学習', 'sora', 'daily', -15, '学習'),
    habit(
      'sora-weight',
      '体重を記録',
      'sora',
      'monthly',
      -90,
      '生活',
      'private',
    ),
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
  for (const habit of habits.filter((item) => item.ownerId !== 'me')) {
    if (habit.frequency === 'monthly') {
      for (let offset = 1; offset <= 3; offset++) {
        const month = new Date(`${today.slice(0, 7)}-01`);
        month.setUTCMonth(month.getUTCMonth() - offset);
        checkins[habit.id].add(periodKey(month.toISOString(), 'monthly'));
      }
    } else {
      const end =
        habit.id === 'kenji-gym'
          ? today
          : habit.id === 'aoi-diary'
            ? date(-6)
            : addDays(periodKey(today, habit.frequency), -1);
      for (
        let key = periodKey(habit.createdDate, habit.frequency);
        key <= end;
        key = addDays(key, habit.frequency === 'weekly' ? 7 : 1)
      )
        checkins[habit.id].add(key);
    }
  }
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
    users: defaultUsers(),
    accounts: [],
    sessions: [],
    currentUserId: 'me',
    notifications: [],
    follows: [
      { followerId: 'me', followeeId: 'miho' },
      { followerId: 'me', followeeId: 'kenji' },
    ],
    cheers: [
      { habitId: 'run', fromUserId: 'miho', date: date(-2) },
      { habitId: 'run', fromUserId: 'kenji', date: date(-1) },
      { habitId: 'kenji-gym', fromUserId: 'me', date: date(-1) },
      { habitId: 'miho-book', fromUserId: 'aoi', date: date(-2) },
      { habitId: 'miho-book', fromUserId: 'me', date: date(0) },
      { habitId: 'aoi-piano', fromUserId: 'sora', date: date(-3) },
    ],
    habits,
    checkins,
    freezes,
    repairs: Object.fromEntries(
      habits.map(({ id }) => [id, new Set<string>()]),
    ),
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
    wallets: { me: { spins: 1, freeze: 2, advance: 1, hint: 1 } },
    gachaLogs: {},
    ticketLogs: {
      me: [
        {
          date: date(-21),
          action: 'use',
          ticket: 'freeze',
          label: '英語の勉強の欠けをカバー',
        },
      ],
    },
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
            : item.habitId === 'miho-book' && item.milestoneTarget === 10
              ? { ...item, openedDate: date(-3) }
              : item,
        ),
    ],
  };
}
