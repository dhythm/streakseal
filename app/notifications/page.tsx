'use client';

import { Heading, LoginPrompt, useApp } from '../app-shell';
import { dateLabel } from '../labels';

export default function NotificationsPage() {
  const { me, notifications } = useApp();
  if (me === undefined) return null;
  if (!me) return <LoginPrompt />;
  return (
    <section className="section">
      <Heading title="通知センター" />
      {!notifications ? (
        <p className="empty">
          {notifications === null
            ? '通知を読み込めませんでした。'
            : '通知を読み込み中です。'}
        </p>
      ) : notifications.items.length === 0 ? (
        <p className="empty">まだ通知はありません。</p>
      ) : (
        <ol className="feed-list">
          {notifications.items.map((item) => (
            <li key={item.id}>
              <time dateTime={item.date}>{dateLabel(item.date)}</time>
              {item.read ? (
                <span>{item.text}</span>
              ) : (
                <strong>
                  <small className="platform-badge">新着</small> {item.text}
                </strong>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
