'use client';

import { DialogButton, Heading, useApp } from './app-shell';
import {
  CheckinButton,
  FeaturedCapsule,
  HabitCard,
  MemoryCard,
  TimelineLegend,
} from './cards';
import { frequency, frequencyLabel } from './labels';
import { Wallet } from './wallet';

export default function HomePage() {
  const {
    me,
    dashboard,
    active,
    habits,
    action,
    onOpened,
    prize,
    spinning,
    spin,
  } = useApp();
  const { capsules = [], history = [], wallet } = dashboard ?? {};
  const archived = habits.filter((habit) => habit.archived);
  const sortable = habits.filter((habit) => !habit.graduated);
  const graduations = capsules
    .filter((item) => item.status === 'opened')
    .filter((item) => item.kind === 'graduation');
  const pending = active.filter(
    (habit) =>
      habit.status === 'active' &&
      habit.isDueToday &&
      !habit.checkedCurrentPeriod,
  );
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const forMe = capsules.filter(
    (item) => !item.promise || item.promise.toUserId === me?.id,
  );
  const openable = forMe.filter((item) => item.status === 'openable');
  const sealed = forMe.filter((item) => item.status === 'sealed');
  const featured =
    openable.find((item) => item.kind !== 'milestone') ||
    openable.at(0) ||
    sealed
      .filter((item) => item.kind !== 'milestone')
      .sort((first, second) => first.remainingDays - second.remainingDays)
      .at(0);
  const remainingDays =
    featured && 'remainingDays' in featured
      ? featured.remainingDays
      : undefined;
  const summary = !dashboard
    ? ''
    : openable.length
      ? `開けられる手紙が${openable.length}通あります。`
      : featured
        ? featured.status === 'sealed' && featured.conditions.length
          ? `封をした手紙が${sealed.length}通。次の手紙には追加の開封条件があります。`
          : `封をした手紙が${sealed.length}通。いちばん近い開封は${remainingDays === 1 ? '明日' : `${remainingDays}日後`}です。`
        : '最初の手紙を書いて、封をしてみましょう。';

  return (
    <>
      <section className="hero" aria-labelledby="heroTitle">
        <div className="hero-copy">
          <h1 id="heroTitle">
            <span>続けた日だけ、</span>
            <span>手紙はひらく。</span>
          </h1>
          <p className="hero-lead">
            習慣を決めて、未来の自分への手紙に封をする。続いていれば開封日にひらき、途切れたら封は閉じたまま。書いたあなたにも、それまで本文は読めません。
          </p>
          <p className="hero-summary" aria-live="polite">
            {me
              ? summary
              : 'ログインすると、自分の挑戦の記録や、応援・フォローが使えます。'}
          </p>
          {!me && <DialogButton id="loginDialog" label="ログイン" />}
        </div>
        {me && (
          <FeaturedCapsule
            item={featured}
            habit={featured && byId.get(featured.habitId)}
            open={() =>
              featured &&
              action(
                `capsules/${featured.id}/open`,
                {},
                'カプセルを開封しました',
                () => onOpened(featured.id),
              )
            }
          />
        )}
      </section>
      {me && (
        <>
          {dashboard && (
            <section className="section">
              <Heading title="今日のチェックイン" />
              {pending.length ? (
                <ul className="today-checkins">
                  {pending.map((habit) => {
                    const [, unit] = frequency[habit.frequency];
                    return (
                      <li key={habit.id}>
                        <div>
                          <strong>{habit.name}</strong>
                          <p className="habit-sub">
                            <span>{frequencyLabel(habit)}</span>
                            <span>
                              {habit.currentStreak}
                              {unit}継続
                            </span>
                            <span>
                              {habit.frequency === 'daily' ||
                              habit.frequency === 'weekdays'
                                ? '今日まで'
                                : `あと${habit.periodRemainingDays}日`}
                            </span>
                          </p>
                        </div>
                        <CheckinButton habit={habit} action={action} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="empty">今日の分は全部チェックイン済みです。</p>
              )}
            </section>
          )}
          <Wallet
            action={action}
            wallet={wallet}
            history={history}
            prize={prize}
            spinning={spinning}
            spin={spin}
          />
          <section id="habits" className="section">
            <Heading
              title="習慣"
              count={{ id: 'habitCount', value: dashboard && active.length }}
            >
              <DialogButton id="habitDialog" label="習慣を追加" />
            </Heading>
            <div className="habitlist" id="habitList">
              {active.map((habit) => (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  wallet={wallet!}
                  first={habit === sortable[0]}
                  last={habit === sortable.at(-1)}
                  action={action}
                />
              ))}
            </div>
            {active.length > 0 && <TimelineLegend />}
            {dashboard && !active.length && (
              <p className="empty">
                習慣を追加すると、ここで毎日のチェックインができます。
              </p>
            )}
            <section id="archivedHabits" hidden={!archived.length}>
              <h3>
                アーカイブ済みの習慣（
                <span id="archivedHabitCount">{archived.length}</span>件）
              </h3>
              <ul id="archivedHabitList">
                {archived.map((habit) => (
                  <li className="archived-habit" key={habit.id}>
                    <span>{habit.name}</span>
                    <button
                      className="quiet"
                      data-unarchive={habit.id}
                      onClick={() =>
                        action(
                          `habits/${habit.id}/unarchive`,
                          {},
                          '習慣を一覧に戻しました',
                        )
                      }
                    >
                      戻す
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            {graduations.length > 0 && (
              <section>
                <h3>卒業した習慣（{graduations.length}件）</h3>
                <div className="memories">
                  {graduations.map((item) => (
                    <MemoryCard
                      key={item.id}
                      item={item}
                      habit={byId.get(item.habitId)}
                    />
                  ))}
                </div>
              </section>
            )}
          </section>
        </>
      )}
    </>
  );
}
