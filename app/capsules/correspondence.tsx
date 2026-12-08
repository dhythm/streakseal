import { useEffect, useRef } from 'react';
import type { CapsuleView, HabitView } from '../../lib/types';
import { PeriodSelect } from '../dialogs';
import type { Action } from '../ui-types';

export type Opened = Extract<CapsuleView, { status: 'opened' }>;

export function correspondence(capsules: CapsuleView[]) {
  const byId = new Map(capsules.map((item) => [item.id, item]));
  const replies = new Map<string, CapsuleView[]>();
  for (const item of capsules) {
    if (!item.replyToId) continue;
    const siblings = replies.get(item.replyToId) ?? [];
    siblings.push(item);
    replies.set(item.replyToId, siblings);
  }
  function thread(item: CapsuleView) {
    const parent = item.replyToId ? byId.get(item.replyToId) : undefined;
    let root = item;
    let number = 1;
    while (root.replyToId) {
      const ancestor = byId.get(root.replyToId);
      if (!ancestor) break;
      root = ancestor;
      number++;
    }
    return { parent, root, number, replies: replies.get(item.id) ?? [] };
  }
  return thread;
}

export function ReplyDialog({
  parent,
  habit,
  action,
  onClose,
}: {
  parent: Opened;
  habit: HabitView;
  action: Action;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="replyTitle" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void action(
            'capsules',
            {
              habitId: habit.id,
              replyToId: parent.id,
              authorType: 'self',
              title: data.get('title'),
              body: data.get('body'),
              openAfterDays: Number(data.get('openAfterDays')),
            },
            '返事を封印しました',
            () => dialog.current?.close(),
          );
        }}
      >
        <div className="formhead">
          <h2 id="replyTitle">返事を封印する</h2>
          <button
            type="button"
            aria-label="閉じる"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        <p className="detail">「{parent.title}」への返事</p>
        <label>
          習慣
          <input value={habit.name} readOnly />
        </label>
        <label>
          タイトル
          <input name="title" defaultValue={`Re: ${parent.title}`} required />
        </label>
        <label>
          本文
          <textarea name="body" rows={4} required />
        </label>
        <label>
          開封までの期間
          <PeriodSelect habit={habit} />
        </label>
        <p className="warning">本文は開封まで誰にも見られなくなります。</p>
        <button className="primary">返事を封印する</button>
      </form>
    </dialog>
  );
}
