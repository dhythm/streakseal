'use client';

import { DialogButton, Heading, LoginPrompt, useApp } from '../app-shell';
import type { CapsuleView } from '../../lib/types';
import { CapsuleCard, MemoryCard } from '../cards';

export default function CapsulesPage() {
  const { me, dashboard, habits, action, thawing, onOpened } = useApp();
  if (me === undefined) return null;
  if (me === null) return <LoginPrompt />;
  const { capsules = [], wallet } = dashboard ?? {};
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const opened = capsules
    .filter((item) => !item.promise || item.promise.toUserId === me.id)
    .filter((item) => item.status === 'opened')
    .sort((first, second) => second.openedDate.localeCompare(first.openedDate));
  const order = { openable: 0, sealed: 1, locked: 2, opened: 3 };
  const byStatus = (first: CapsuleView, second: CapsuleView) =>
    order[first.status] - order[second.status];
  const letters = capsules
    .filter((item) => item.kind !== 'milestone')
    .sort(byStatus);
  const milestones = capsules
    .filter((item) => item.kind === 'milestone')
    .sort(byStatus);
  const capsuleCard = (item: CapsuleView, compact: boolean) => (
    <CapsuleCard
      key={item.id}
      item={item}
      habit={byId.get(item.habitId)}
      incoming={item.promise?.toUserId === me.id}
      wallet={wallet!}
      action={action}
      thawing={thawing === item.id}
      onOpened={onOpened}
      compact={compact}
    />
  );

  return (
    <>
      <section id="capsules" className="section">
        <Heading
          title="カプセル"
          count={{
            id: 'capsuleCount',
            value: dashboard && capsules.length,
          }}
        >
          <DialogButton id="capsuleDialog" label="カプセルを作成" />
        </Heading>
        <div id="capsuleList">
          <div className="capsulegrid">
            {letters.map((item) => capsuleCard(item, false))}
          </div>
          {milestones.length > 0 && (
            <div className="milestones">
              <h3>節目カプセル</h3>
              <p className="detail">
                習慣を作ると届く、10・30・100・365周期のごほうびです。自己ベストが届いた節目から開けられます。
              </p>
              <div className="capsulegrid is-milestones">
                {milestones.map((item) => capsuleCard(item, true))}
              </div>
            </div>
          )}
        </div>
      </section>
      <section id="archive" className="section">
        <Heading title="開封アーカイブ（思い出）" />
        <div className="memories" id="archiveList">
          {opened.length
            ? opened.map((item) => (
                <MemoryCard
                  key={item.id}
                  item={item}
                  habit={byId.get(item.habitId)}
                />
              ))
            : dashboard && (
                <p className="empty">
                  まだ開封したカプセルはありません。開封した手紙は、ここで読み返せます。
                </p>
              )}
        </div>
      </section>
    </>
  );
}
