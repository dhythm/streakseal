import { expect, it } from 'vitest';
import { domain, initialData } from '../domain';

function fixture() {
  const db = initialData();
  const app = domain(db, Buffer.alloc(32));
  const id = 'collector';
  db.users.push({ id, name: '称号テスト', bio: '' });
  db.currentUserId = id;
  const { today } = app.state();
  const daysAgo = (days: number) =>
    new Date(Date.parse(today) - days * 86400000).toISOString().slice(0, 10);
  function habit(visibility = 'private') {
    return app.createHabit({ name: '習慣', frequency: 'daily', visibility }).id;
  }
  function fill(habitId: string, count: number, interval = 1) {
    db.habits.find((item) => item.id === habitId)!.createdDate = daysAgo(
      (count - 1) * interval,
    );
    db.checkins[habitId] = new Set(
      Array.from({ length: count }, (_, index) => daysAgo(index * interval)),
    );
  }
  const titles = () => app.userProfile(id).titles;
  const earned = (key: string) =>
    titles().find((title) => title.id === key)?.earned;
  const summary = () => app.users().users.find((user) => user.id === id)!;
  return { app, db, id, habit, fill, titles, earned, summary };
}

it('実績がない人には未獲得の6称号と代表称号なしを返す', () => {
  const { titles, summary } = fixture();
  expect(
    titles()
      .map((title) => title.id)
      .sort(),
  ).toEqual([
    'cheerer10',
    'habits3',
    'milestone3',
    'streak100',
    'streak30',
    'total365',
  ]);
  expect(titles().every((title) => !title.earned)).toBe(true);
  expect(summary()).not.toHaveProperty('titleName');
});

it('非公開習慣の合計と最長記録を判定し、他人には代表称号だけをカードに載せる', () => {
  const { app, db, id, habit, fill, earned, summary } = fixture();
  const privateId = habit();
  const other = habit();
  const publicId = habit('public');
  fill(privateId, 29);
  fill(other, 335, 2);
  expect(earned('total365')).toBe(false);
  expect(earned('streak30')).toBe(false);
  fill(other, 336, 2);
  expect(earned('total365')).toBe(true);
  expect(summary().titleName).toBe('年間継続者');
  fill(privateId, 30);
  expect(earned('streak30')).toBe(true);
  expect(summary().titleName).toBe('30周期の到達者');
  fill(privateId, 99);
  expect(earned('streak100')).toBe(false);
  fill(privateId, 100);
  expect(earned('streak100')).toBe(true);
  expect(summary().titleName).toBe('100周期の到達者');
  db.currentUserId = 'miho';
  const profile = app.userProfile(id);
  expect(profile.habits.map((item) => item.habitId)).toEqual([publicId]);
  expect(profile.stats.totalCheckedPeriods).toBe(0);
  expect(profile.titles.find((title) => title.id === 'streak100')).toEqual({
    id: 'streak100',
    name: '100周期の到達者',
    description: expect.any(String),
    earned: true,
  });
  expect(app.discover({ q: '称号テスト' })[0].owner).toEqual({
    id,
    name: '称号テスト',
    titleName: '100周期の到達者',
  });
});

it('送った応援・継続中の習慣・開封した節目・総周期の順に代表称号が切り替わる', () => {
  const { app, db, id, habit, fill, earned, summary } = fixture();
  db.currentUserId = 'me';
  const targets = Array.from({ length: 10 }, () => habit('public'));
  db.currentUserId = id;
  for (const target of targets.slice(0, 9)) app.cheer(target);
  expect(earned('cheerer10')).toBe(false);
  app.cheer(targets[9]);
  expect(earned('cheerer10')).toBe(true);
  expect(summary().titleName).toBe('応援の達人');
  const first = habit();
  const second = habit();
  expect(earned('habits3')).toBe(false);
  const third = habit();
  expect(earned('habits3')).toBe(true);
  expect(summary().titleName).toBe('三つの習慣の人');
  for (const habitId of [first, second, third]) fill(habitId, 10);
  app.openCapsule(`${first}-milestone-10`);
  app.openCapsule(`${second}-milestone-10`);
  expect(earned('milestone3')).toBe(false);
  app.openCapsule(`${third}-milestone-10`);
  expect(earned('milestone3')).toBe(true);
  expect(summary().titleName).toBe('節目コレクター');
  app.setHabitArchived(third, true);
  expect(earned('habits3')).toBe(false);
  fill(habit(), 335, 2);
  expect(summary().titleName).toBe('年間継続者');
});
