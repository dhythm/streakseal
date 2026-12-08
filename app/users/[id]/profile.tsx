'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { UserProfile } from '../../../lib/types';
import { DialogButton, Heading, useApp } from '../../app-shell';
import { Challenge, FollowButton } from '../../platform';

export default function Profile({ initial }: { initial: UserProfile }) {
  const { me, loadProfile, action } = useApp();
  const [result, setResult] = useState<{
    viewer?: string;
    data: UserProfile | null;
  }>();
  const [attempt, setAttempt] = useState(0);
  const id = initial.user.id;
  useEffect(() => {
    if (me === undefined) return;
    let active = true;
    const update = (data: UserProfile | null) => {
      if (active) setResult({ viewer: me?.id, data });
    };
    loadProfile(id).then(update, () => update(null));
    return () => {
      active = false;
    };
  }, [id, me, loadProfile, attempt]);

  const current = result && result.viewer === me?.id ? result : undefined;
  const profile = current ? current.data : initial;
  if (!profile)
    return (
      <section className="section">
        <p className="empty">
          プロフィールを読み込めませんでした。
          <button className="quiet" onClick={() => setAttempt(attempt + 1)}>
            再読み込み
          </button>
        </p>
      </section>
    );
  const { user, followers, following, stats, habits } = profile;
  return (
    <>
      <section className="section">
        <Heading title={`${user.name}さんのプロフィール`}>
          {me && current && !profile.isCurrent && (
            <FollowButton
              id={id}
              followed={profile.followedByMe}
              action={action}
            />
          )}
          {me === null && (
            <DialogButton
              id="loginDialog"
              label="ログインしてフォローする"
              className="quiet"
            />
          )}
        </Heading>
        <div className="review-panel">
          {user.bio && <p>{user.bio}</p>}
          <p className="detail">
            フォロー {following}人、フォロワー {followers}人
          </p>
          <dl className="review-metrics profile-metrics">
            {[
              ['続けた総周期数', stats.totalCheckedPeriods, '周期'],
              ['達成した節目', stats.openedMilestones, '件'],
              ['開封したカプセル', stats.openedCapsules, '個'],
            ].map(([label, count, unit]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <strong>{count}</strong>
                  {unit}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section className="section">
        <Heading title="称号" />
        <ul className="title-list">
          {profile.titles.map((title) => (
            <li key={title.id}>
              {title.earned ? (
                <strong>{title.name}</strong>
              ) : (
                <span className="detail">未獲得</span>
              )}
              <p className="detail">{title.description}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="section">
        <Heading
          title="公開中の挑戦"
          count={{ id: 'publicHabitCount', value: habits.length }}
        />
        {habits.length ? (
          <div className="challenge-grid">
            {habits.map((item) => (
              <Challenge
                key={item.habitId}
                item={item}
                action={
                  me && current && !profile.isCurrent ? action : undefined
                }
                showFollow={false}
              />
            ))}
          </div>
        ) : (
          <p className="empty">
            公開中の挑戦はありません。
            <Link href="/discover">みんなの挑戦を見る</Link>
          </p>
        )}
      </section>
    </>
  );
}
