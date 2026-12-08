'use client';

import { useEffect, useState } from 'react';
import type store from '../../lib/store';
import { api, DialogButton, Heading, useApp } from '../app-shell';
import { Challenge } from '../platform';

type Season = Awaited<ReturnType<typeof store.season>>;
const monthLabel = (month: string) =>
  `${month.slice(0, 4)}年${Number(month.slice(5))}月`;

export default function SeasonPage() {
  const { me, state, action } = useApp();
  const [result, setResult] = useState<{
    viewer?: string;
    month: string;
    seasons?: Season[];
  }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!state || me === undefined) return;
    let active = true;
    const month = state.today.slice(0, 7);
    const previous = new Date(`${month}-01`);
    previous.setUTCDate(0);
    const update = (seasons?: Season[]) => {
      if (active) setResult({ viewer: me?.id, month, seasons });
    };
    Promise.all(
      [month, previous.toISOString().slice(0, 7)].map((target) =>
        api<Season>(`season?month=${target}`),
      ),
    ).then(update, () => update());
    return () => {
      active = false;
    };
  }, [state, me, attempt]);

  if (
    !result ||
    result.viewer !== me?.id ||
    result.month !== state?.today.slice(0, 7)
  )
    return <section className="section">今月の挑戦を読み込み中です。</section>;
  if (!result.seasons)
    return (
      <section className="section">
        今月の挑戦を読み込めませんでした。{' '}
        <button className="quiet" onClick={() => setAttempt(attempt + 1)}>
          再読み込み
        </button>
      </section>
    );
  const [current, previous] = result.seasons;
  return (
    <>
      <section className="section">
        <p className="detail">今月の挑戦　{monthLabel(current.month)}</p>
        <h1>{current.theme.title}</h1>
        <p>{current.theme.description}</p>
        <p className="detail">推奨カテゴリ：{current.theme.category}</p>
        {me ? (
          <DialogButton id="habitDialog" label="このテーマで挑戦を始める" />
        ) : (
          <DialogButton id="loginDialog" label="ログインして参加する" />
        )}
      </section>
      {me && (
        <section className="section">
          <Heading title="自分の習慣で参加する" />
          <p className="detail">
            非公開の習慣でも参加できます。みんなの一覧と振り返りに載るのは、公開中の習慣だけです。
          </p>
          {current.myHabits.length ? (
            <ul className="feed-list">
              {current.myHabits.map((habit) => (
                <li key={habit.id}>
                  {habit.name}{' '}
                  {habit.joined ? (
                    <span className="platform-badge">参加中</span>
                  ) : (
                    <button
                      className="quiet"
                      aria-label={`${habit.name}で参加する`}
                      onClick={() =>
                        action(
                          `habits/${encodeURIComponent(habit.id)}/join-season`,
                          {},
                          '今月の挑戦に参加しました',
                        )
                      }
                    >
                      参加する
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">参加できる習慣はまだありません。</p>
          )}
        </section>
      )}
      <section className="section">
        <Heading title="参加中の挑戦" />
        {current.participants.length ? (
          <div className="challenge-grid">
            {current.participants.map((item) => (
              <Challenge
                key={item.habitId}
                item={item}
                action={me && me.id !== item.owner.id ? action : undefined}
              />
            ))}
          </div>
        ) : (
          <p className="empty">公開中の挑戦はまだありません。</p>
        )}
      </section>
      <section className="section">
        <Heading title="先月の振り返り" />
        <p className="detail">{monthLabel(previous.month)}</p>
        <h3>{previous.theme.title}</h3>
        <p>参加者：{previous.summary?.participantCount ?? 0}人</p>
        <h4>月末まで続けた人</h4>
        {previous.summary?.achievers.length ? (
          <ul className="feed-list">
            {previous.summary.achievers.map(
              ({ userName, habitName }, index) => (
                <li key={index}>
                  {userName}さん「{habitName}」
                </li>
              ),
            )}
          </ul>
        ) : (
          <p className="empty">達成者はいませんでした。</p>
        )}
      </section>
    </>
  );
}
