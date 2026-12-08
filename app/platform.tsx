import Link from 'next/link';
import { Fragment, useState } from 'react';
import {
  categories,
  type DiscoverItem,
  type FeedData,
  type FeedItem,
} from '../lib/types';
import {
  dateLabel,
  frequency,
  frequencyLabel,
  graduationStats,
  periodLabel,
} from './labels';
import type { Action } from './ui-types';
import { Lineage } from './lineage';

export type DiscoverFilters = {
  q: string;
  frequency: string;
  category: string;
};

function ProfileLink({ id, name }: { id: string; name: string }) {
  return <Link href={`/users/${encodeURIComponent(id)}`}>{name}</Link>;
}

export function FollowButton({
  id,
  followed,
  action,
}: {
  id: string;
  followed: boolean;
  action: Action;
}) {
  return (
    <button
      className="quiet"
      aria-pressed={followed}
      onClick={() =>
        action(
          `users/${encodeURIComponent(id)}/${followed ? 'unfollow' : 'follow'}`,
          {},
          followed ? 'フォローを解除しました' : 'フォローしました',
        )
      }
    >
      {followed ? 'フォロー中' : 'フォローする'}
    </button>
  );
}

export function Challenge({
  item,
  action,
  showFollow = true,
}: {
  item: DiscoverItem;
  action?: Action;
  showFollow?: boolean;
}) {
  const [comment, setComment] = useState('');
  const [, unit, period] = frequency[item.frequency];
  const active = item.status === 'active';
  if (item.graduation)
    return (
      <article className="challenge-card">
        <span className="platform-badge">卒業</span>
        <h3>{item.graduation.title}</h3>
        {item.lineage && <Lineage lineage={item.lineage} />}
        <p className="detail">
          {periodLabel(item.graduation.date, 'daily')} 卒業
        </p>
        <p className="letter">{item.graduation.body}</p>
        <p className="memory-streak">{graduationStats(item.graduation)}</p>
      </article>
    );
  return (
    <article className="challenge-card">
      <p className="detail">
        <ProfileLink {...item.owner} />
        さんの挑戦
        {item.owner.titleName && (
          <span className="platform-badge owner-title">
            {item.owner.titleName}
          </span>
        )}
      </p>
      <h3>{item.name}</h3>
      {item.lineage && <Lineage lineage={item.lineage} />}
      <div className="habit-sub">
        <span className="freq platform-badge">{frequencyLabel(item)}</span>
        <span className="platform-badge">{item.category}</span>
        <span className={`status ${active ? 'is-on' : 'is-off'}`}>
          {active ? '継続中' : '途切れた'}
        </span>
      </div>
      <p>
        現在の連続記録：{item.currentStreak}
        {unit}
      </p>
      <p className="detail">
        {period}は
        {!item.isDueToday
          ? '指定曜日外'
          : item.checkedCurrentPeriod
            ? 'チェック済み'
            : '未チェック'}{' '}
        ・ 応援 {item.cheerCount}
      </p>
      {item.latestCheerComment && (
        <p className="detail cheer-comment">
          {item.latestCheerComment.fromUserName}さん：
          {item.latestCheerComment.comment}
        </p>
      )}
      {action && (
        <div className="challenge-actions platform-actions">
          <form
            className="cheer-form"
            onSubmit={(event) => {
              event.preventDefault();
              void action(
                `habits/${item.habitId}/cheer`,
                { comment: comment.trim() || undefined },
                item.cheeredByMe ? 'コメントを更新しました' : '応援しました',
                () => setComment(''),
              );
            }}
          >
            <input
              aria-label={`${item.name}への一言コメント（100文字以内）`}
              placeholder="一言コメント（任意）"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
            <button
              className={item.cheeredByMe ? 'quiet' : 'ink'}
              disabled={item.cheeredByMe && !comment.trim()}
            >
              {item.cheeredByMe
                ? comment.trim()
                  ? 'コメントを更新'
                  : '応援済み'
                : '応援する'}
            </button>
          </form>
          {!active && (
            <button
              className="quiet"
              onClick={() => {
                if (
                  window.confirm(
                    `「${item.name}」を引き継ぎますか？\n記録はゼロから始まり、元のカプセルは引き継ぎません。`,
                  )
                )
                  void action(
                    `habits/${item.habitId}/inherit`,
                    {},
                    '挑戦を引き継ぎ、自分の習慣に追加しました',
                  );
              }}
            >
              引き継ぐ
            </button>
          )}
          {showFollow && (
            <FollowButton
              id={item.owner.id}
              followed={item.followedByMe}
              action={action}
            />
          )}
        </div>
      )}
    </article>
  );
}

export function Discover({
  filters,
  changeFilters,
  items,
  error,
  action,
}: {
  filters: DiscoverFilters;
  changeFilters: (filters: DiscoverFilters) => void;
  items: DiscoverItem[] | null;
  error: boolean;
  action?: Action;
}) {
  return (
    <section id="discover" className="section">
      <div className="sectionhead">
        <h2>みんなの挑戦</h2>
      </div>
      <div className="discover-filters">
        <label>
          キーワード
          <input
            type="search"
            value={filters.q}
            placeholder="習慣や名前で検索"
            onChange={(event) =>
              changeFilters({ ...filters, q: event.target.value })
            }
          />
        </label>
        <div role="group" aria-label="頻度" className="segmented">
          {['', ...Object.keys(frequency)].map((key) => (
            <button
              key={key}
              aria-pressed={filters.frequency === key}
              onClick={() => changeFilters({ ...filters, frequency: key })}
            >
              {key ? frequency[key as DiscoverItem['frequency']][0] : 'すべて'}
            </button>
          ))}
        </div>
        <label>
          カテゴリ
          <select
            value={filters.category}
            onChange={(event) =>
              changeFilters({ ...filters, category: event.target.value })
            }
          >
            <option value="">すべて</option>
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <p className="empty">
          挑戦を読み込めませんでした。
          <button className="quiet" onClick={() => changeFilters(filters)}>
            再読み込み
          </button>
        </p>
      ) : items?.length === 0 ? (
        <p className="empty">
          条件に合う挑戦はありません。別の条件で探してみましょう。
        </p>
      ) : (
        <div className="challenge-grid">
          {items?.map((item) => (
            <Challenge key={item.habitId} item={item} action={action} />
          ))}
        </div>
      )}
    </section>
  );
}

function FeedEntry({ item }: { item: FeedItem }) {
  return (
    <li>
      <time dateTime={item.date}>{dateLabel(item.date)}</time>
      <div>
        <small className="detail">
          <ProfileLink id={item.userId} name={item.userName} />
          さんの挑戦
        </small>
        <p>{item.text}</p>
        {item.type === 'cheered' && item.comment && (
          <p className="cheer-comment">{item.comment}</p>
        )}
      </div>
    </li>
  );
}

export function Feed({ data }: { data: FeedData | null }) {
  return (
    <section id="feed" className="section">
      <div className="sectionhead">
        <h2>近況</h2>
      </div>
      {data &&
        (data.following.length ? (
          <>
            <p className="detail">
              フォロー中：
              {data.following.map((user, index) => (
                <Fragment key={user.id}>
                  {index > 0 && '、'}
                  <ProfileLink {...user} />
                </Fragment>
              ))}
            </p>
            {data.items.length ? (
              <ol className="feed-list">
                {data.items.map((item, index) => (
                  <FeedEntry
                    key={`${item.habitId}-${item.type}-${item.date}-${index}`}
                    item={item}
                  />
                ))}
              </ol>
            ) : (
              <p className="empty">フォロー中の人の近況はまだありません。</p>
            )}
          </>
        ) : (
          <p className="empty">
            まだ誰もフォローしていません。
            <Link href="/discover">みんなの挑戦</Link>
            からフォローしてみましょう。
          </p>
        ))}
    </section>
  );
}
