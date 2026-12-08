import type { Frequency, GraduationRecord, Habit } from '../lib/types';
export const graduationStats = ({
  checkedPeriods,
  maxStreak,
}: GraduationRecord) =>
  `続けた周期数：${checkedPeriods}周期 ・ 最長ストリーク：${maxStreak}周期`;
export const dateLabel = (date: string) =>
  `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10) || 1)}日`;
export const frequency = {
  daily: ['毎日', '日', '今日'],
  weekly: ['毎週', '週', '今週'],
  monthly: ['毎月', 'か月', '今月'],
  weekdays: ['曜日指定', '回', '今日'],
};
export const weekdayOptions = [1, 2, 3, 4, 5, 6, 0].map((day) => ({
  day,
  label: '日月火水木金土'[day],
}));
export function frequencyLabel(habit: Pick<Habit, 'frequency' | 'weekdays'>) {
  if (habit.frequency !== 'weekdays') return frequency[habit.frequency][0];
  return weekdayOptions
    .filter(({ day }) => habit.weekdays?.includes(day))
    .map(({ label }) => label)
    .join('・');
}
export const ticketNames = {
  freeze: 'お休み券',
  advance: '前倒しクリア券',
  hint: 'ヒント券',
  spin: 'ガチャ スピン',
};
export const prizeNames = {
  freeze: ticketNames.freeze,
  advance: ticketNames.advance,
  hint: ticketNames.hint,
  again: 'もう一回',
};
export const timelineStates = {
  done: 'チェックイン',
  repair: '修復',
  freeze: 'お休み券',
  advance: '前倒し',
  missed: '欠け',
  current: '今周期・未チェック',
  'current-done': '今周期・チェック済み',
};
export const capsuleLabels = {
  group: '共同カプセル',
  graduation: '卒業',
  milestone: '節目',
  anniversary: '記念日',
  letter: '手紙',
};
export const conditionLabels = {
  cheers: { label: '応援', unit: '件' },
  followers: { label: 'フォロワー', unit: '人' },
};

export function periodLabel(key: string, frequency: Frequency) {
  if (frequency === 'monthly')
    return `${key.slice(0, 4)}年${Number(key.slice(5))}月`;
  return `${key.slice(0, 4)}年${dateLabel(key)}${frequency === 'weekly' ? 'の週' : ''}`;
}
