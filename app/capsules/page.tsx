'use client';

import { DialogButton, Heading, LoginPrompt, useApp } from '../app-shell';
import type { CapsuleView } from '../../lib/types';
import { CapsuleCard, MemoryCard } from '../cards';
import { useState } from 'react';
import { correspondence, ReplyDialog, type Opened } from './correspondence';

export default function CapsulesPage() {
  const { me, dashboard, habits, active, action, thawing, onOpened } = useApp();
  const [replyToId, setReplyToId] = useState<string | null>(null);
  if (me === undefined) return null;
  if (me === null) return <LoginPrompt />;
  const { capsules = [], wallet } = dashboard ?? {};
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const replyTo = capsules.find((item) => item.id === replyToId);
  const replyHabit = replyTo && byId.get(replyTo.habitId);
  const opened = capsules
    .filter((item) => !item.promise || item.promise.toUserId === me.id)
    .filter((item) => item.status === 'opened')
    .sort((first, second) => second.openedDate.localeCompare(first.openedDate));
  const thread = correspondence(capsules);
  const groups = new Map<string, Opened[]>();
  const memoryIds = new Set(opened.map((item) => item.id));
  for (const item of opened) {
    const key = thread(item).root.id;
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  function correspondenceActions(item: CapsuleView, archive = false) {
    const { parent, number, replies } = thread(item);
    const link = (target: CapsuleView) =>
      `#${archive && memoryIds.has(target.id) ? 'memory' : 'capsule'}-${target.id}`;
    return (
      <>
        {(parent || replies.length > 0) && (
          <div className="correspondence">
            <strong>往復書簡 · {number}通目</strong>
            {parent && <a href={link(parent)}>返信元：{parent.title}</a>}
            {replies.map((reply) => (
              <a key={reply.id} href={link(reply)}>
                返事：{reply.title}
              </a>
            ))}
          </div>
        )}
        {item.status === 'opened' && byId.has(item.habitId) && (
          <button
            type="button"
            className="quiet reply-button"
            onClick={() => setReplyToId(item.id)}
          >
            返事を封印する
          </button>
        )}
      </>
    );
  }
  const order = { forming: 0, openable: 1, sealed: 2, locked: 3, opened: 4 };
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
    >
      {!item.undelivered && item.kind === 'group' && (
        <>
          <ul className="group-members" aria-label="共同カプセルのメンバー">
            {item.groupMembers.map((member) => (
              <li key={member.userId}>
                <span>
                  {member.name}
                  {member.habitName && ` · ${member.habitName}`}
                </span>
                <small>
                  {
                    {
                      pending: '参加待ち',
                      joined: '参加済み',
                      active: '継続中',
                      broken: '未達',
                    }[member.status]
                  }
                </small>
              </li>
            ))}
          </ul>
          {item.status === 'forming' &&
            item.groupMembers.some(
              (member) => member.userId === me.id && !member.habitId,
            ) &&
            (active.length ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void action(
                    `capsules/${item.id}/join`,
                    {
                      habitId: new FormData(event.currentTarget).get('habitId'),
                    },
                    '共同カプセルに参加しました',
                  );
                }}
              >
                <label>
                  一緒に続ける自分の習慣
                  <select name="habitId" required>
                    {active.map((habit) => (
                      <option key={habit.id} value={habit.id}>
                        {habit.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="primary">この習慣で参加する</button>
              </form>
            ) : (
              <p className="detail">
                参加するには、先に自分の習慣を追加してください。
              </p>
            ))}
        </>
      )}
      {correspondenceActions(item)}
    </CapsuleCard>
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
            ? Array.from(groups, ([rootId, members]) => (
                <div key={rootId}>
                  {members
                    .sort((first, second) =>
                      first.openedDate.localeCompare(second.openedDate),
                    )
                    .map((item) => (
                      <MemoryCard
                        key={item.id}
                        item={item}
                        habit={byId.get(item.habitId)}
                      >
                        {correspondenceActions(item, true)}
                      </MemoryCard>
                    ))}
                </div>
              ))
            : dashboard && (
                <p className="empty">
                  まだ開封したカプセルはありません。開封した手紙は、ここで読み返せます。
                </p>
              )}
        </div>
      </section>
      {replyTo?.status === 'opened' && replyHabit && (
        <ReplyDialog
          parent={replyTo}
          habit={replyHabit}
          action={action}
          onClose={() => setReplyToId(null)}
        />
      )}
    </>
  );
}
