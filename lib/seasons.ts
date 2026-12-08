import type { Category } from './types';

const themes = [
  {
    title: '朝を整える',
    description: '起きたら水を飲む、窓を開ける。小さな朝の日課を決めましょう。',
    category: '生活',
  },
  {
    title: '本をひらく',
    description: '気になっていた本を、一日に一ページずつ読み進めましょう。',
    category: '学習',
  },
  {
    title: '身の回りを整える',
    description: '机の引き出しや本棚を、一か所ずつ片づけましょう。',
    category: '生活',
  },
  {
    title: '新しいことを学ぶ',
    description: '知りたいことを一つ選び、短い学びの時間をつくりましょう。',
    category: '学習',
  },
  {
    title: '外を歩く',
    description: '近所をひと回りして、いつもの道の変化を見つけましょう。',
    category: '運動',
  },
  {
    title: '手を動かして描く',
    description: '身近なものを一つ選び、短いスケッチを残しましょう。',
    category: '創作',
  },
  {
    title: '休憩をとる',
    description: '作業の合間に画面から目を離す時間をつくりましょう。',
    category: '仕事',
  },
  {
    title: '食卓を工夫する',
    description: '旬の食材を一つ取り入れて、いつもの献立を変えてみましょう。',
    category: '生活',
  },
  {
    title: '一日を書き留める',
    description: '今日のできごとや感じたことを、一行の日記にしましょう。',
    category: '創作',
  },
  {
    title: '言葉を増やす',
    description: '知らなかった言葉を調べて、自分の言葉で書き留めましょう。',
    category: '学習',
  },
  {
    title: '明日の準備をする',
    description: '仕事の終わりに、明日最初に取り組むことを一つ決めましょう。',
    category: '仕事',
  },
  {
    title: '体を動かす',
    description: '散歩やストレッチなど、暮らしに合う運動を続けましょう。',
    category: '運動',
  },
] satisfies { title: string; description: string; category: Category }[];

export function seasonTheme(month: number) {
  const theme = themes[month - 1];
  if (!theme) throw new RangeError('月は1〜12で指定してください。');
  return theme;
}
