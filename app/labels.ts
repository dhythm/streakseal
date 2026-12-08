import type { Frequency } from '../lib/types';
export const dateLabel = (date: string) =>
  `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10) || 1)}日`;
export const frequency = {
  daily: ['毎日', '日', '今日'],
  weekly: ['毎週', '週', '今週'],
  monthly: ['毎月', 'か月', '今月'],
};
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
  freeze: 'お休み券',
  advance: '前倒し',
  missed: '欠け',
  current: '今周期・未チェック',
  'current-done': '今周期・チェック済み',
};
export const capsuleLabels = {
  milestone: '節目',
  anniversary: '記念日',
  letter: '手紙',
};

export function periodLabel(key: string, frequency: Frequency) {
  if (frequency === 'monthly')
    return `${key.slice(0, 4)}年${Number(key.slice(5))}月`;
  return `${key.slice(0, 4)}年${dateLabel(key)}${frequency === 'weekly' ? 'の週' : ''}`;
}
