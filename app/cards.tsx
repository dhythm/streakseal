import { useRef } from 'react';
import Image from 'next/image';
import { photos } from '../lib/photos';
import type {
  CapsuleView,
  ConditionProgress,
  HabitView,
  DashboardData,
} from '../lib/types';
import type { Action } from './ui-types';
import { Frost, Icon } from './art';
import { Lineage } from './lineage';
import {
  dateLabel,
  periodLabel,
  frequency,
  frequencyLabel,
  timelineStates,
  capsuleLabels,
  conditionLabels,
  graduationStats,
} from './labels';

const habitIcons: Record<string, 'run' | 'book' | 'sun'> = {
  run: 'run',
  english: 'book',
  early: 'sun',
};
const statusLabels = {
  forming: 'メンバー待ち',
  sealed: '封印中',
  openable: '開封できます',
  opened: '開封済み',
  locked: '未開封のまま封印',
};

function Timeline({
  timeline,
  name,
}: {
  timeline: HabitView['timeline'];
  name: string;
}) {
  return (
    <div className="timeline">
      <ol
        className="timeline-band"
        aria-label={`${name}のタイムライン（古い周期から順に表示）`}
      >
        {timeline.map(({ periodKey, state, events }) => {
          const label = [
            `${periodKey}：${timelineStates[state]}`,
            ...events.map(
              (event) =>
                `${event.title}を${event.type === 'created' ? '作成' : '開封'}`,
            ),
          ].join('\n');
          return (
            <li
              key={periodKey}
              className={`timeline-cell ${state}${events.length ? ' has-event' : ''}`}
              title={label}
              aria-label={label}
            />
          );
        })}
      </ol>
    </div>
  );
}

export function TimelineLegend() {
  return (
    <ul className="timeline-legend" aria-label="タイムラインの凡例">
      {Object.entries(timelineStates).map(([state, label]) => (
        <li key={state}>
          <i className={`timeline-cell ${state}`} />
          {label}
        </li>
      ))}
      <li>
        <i className="timeline-cell has-event" />
        カプセルの出来事
      </li>
    </ul>
  );
}

export function CheckinButton({
  habit,
  action,
}: {
  habit: HabitView;
  action: Action;
}) {
  return (
    <button
      className={`checkin${habit.checkedCurrentPeriod ? ' is-done' : ''}`}
      data-check={habit.id}
      disabled={!habit.isDueToday || habit.checkedCurrentPeriod}
      onClick={() =>
        action(
          `habits/${habit.id}/checkin`,
          {},
          'チェックインしました。ガチャが回せます',
        )
      }
    >
      <Icon name="check" />
      {!habit.isDueToday
        ? `次の期日まで${habit.periodRemainingDays}日`
        : habit.checkedCurrentPeriod
          ? '済み'
          : frequency[habit.frequency][2] + 'やった'}
    </button>
  );
}

export function HabitCard({
  habit,
  wallet,
  first,
  last,
  action,
}: {
  habit: HabitView;
  wallet: DashboardData['wallet'];
  first: boolean;
  last: boolean;
  action: Action;
}) {
  const [, unit] = frequency[habit.frequency];
  const graduationDialog = useRef<HTMLDialogElement>(null);
  const active = habit.status === 'active';
  const next = habit.nextMilestone;
  const label = (key: string) => periodLabel(key, habit.frequency);
  const used = habit.frozenPeriods.map(label).join('、');
  const target = habit.nextMissedPeriod;
  const offerAdvance = active && wallet.advance > 0;
  const perform = (path: string, data: unknown, message: string) =>
    action(`habits/${habit.id}/${path}`, data, message);
  const move = (direction: string) =>
    perform('move', { direction }, '習慣を並び替えました');
  return (
    <article className={`habit${active ? '' : ' is-broken'}`}>
      <div className="habit-id">
        <span className="habit-icon">
          <Icon name={habitIcons[habit.id] || 'leaf'} />
        </span>
        <div>
          <h3>{habit.name}</h3>
          {habit.lineage && <Lineage lineage={habit.lineage} />}
          <p className="habit-sub">
            <span className="freq">{frequencyLabel(habit)}</span>
            <span className="platform-badge">{habit.category}</span>
            {habit.visibility === 'private' && (
              <span className="platform-badge">非公開</span>
            )}
            <span>応援 {habit.cheerCount}</span>
            <span className={`status ${active ? 'is-on' : 'is-off'}`}>
              {active ? '継続中' : `${dateLabel(habit.brokePeriod)}に途切れた`}
            </span>
          </p>
          {habit.latestCheerComment && (
            <p className="detail cheer-comment">
              {habit.latestCheerComment.fromUserName}さん：
              {habit.latestCheerComment.comment}
            </p>
          )}
        </div>
      </div>
      <div
        className="habit-streak"
        aria-label={active ? `継続 ${habit.currentStreak}${unit}` : '継続終了'}
      >
        <span className="streak-num">{active ? habit.currentStreak : '—'}</span>
        <span className="streak-unit">
          {active ? `${unit}継続` : '継続終了'}
        </span>
      </div>
      <div className="habit-track">
        <Timeline timeline={habit.timeline} name={habit.name} />
        <div className="milestone-progress">
          {next ? (
            <>
              <span>
                次の節目 {next.target}
                {unit}まで あと{next.remaining}周期（自己ベスト{habit.maxStreak}
                周期）
              </span>
              <progress
                aria-label="次の節目までの進捗"
                value={habit.maxStreak}
                max={next.target}
              />
            </>
          ) : (
            <span>すべての節目を達成しました</span>
          )}
        </div>
      </div>
      <CheckinButton habit={habit} action={action} />
      <div className="habit-foot">
        {habit.status === 'broken' && habit.revival.eligible && (
          <section className="revival-panel" aria-label="復活戦">
            <strong>
              復活戦（残り{habit.revival.limit - habit.revival.usedCount}回）
            </strong>
            <p>
              今周期に限り、{label(habit.brokePeriod)}
              の欠けを修復できます。すでに開けられなかったカプセルは封印されたままです。
            </p>
            {!habit.revival.available && (
              <p>今の周期をチェックインすると復活戦に挑めます。</p>
            )}
            <button
              className="quiet"
              disabled={!habit.revival.available}
              onClick={() => perform('revive', {}, 'ストリークを修復しました')}
            >
              復活戦で修復する
            </button>
          </section>
        )}
        {(used || target || habit.nextPeriodPrechecked || offerAdvance) && (
          <div className="freeze-panel">
            {used && (
              <span className="note">
                <Icon name="snow" />
                お休み券 使用済み：{used}
              </span>
            )}
            {target &&
              (wallet.freeze > 0 ? (
                <button
                  className="quiet"
                  data-freeze={habit.id}
                  data-period={target}
                  onClick={() =>
                    perform(
                      'freeze',
                      { periodKey: target },
                      'お休み券でカバーしました',
                    )
                  }
                >
                  <Icon name="snow" />
                  {label(target)}をお休み券でカバーする
                </button>
              ) : (
                <span className="note">お休み券がありません</span>
              ))}
            {habit.nextPeriodPrechecked ? (
              <span className="note is-on">次の周期は前倒し済み</span>
            ) : (
              offerAdvance && (
                <button
                  className="quiet"
                  data-advance={habit.id}
                  onClick={() =>
                    perform('advance-checkin', {}, '次の周期を前倒ししました')
                  }
                >
                  前倒しクリア券で次の周期を先にやる
                </button>
              )
            )}
          </div>
        )}
        <div className="habit-tools platform-actions">
          <button
            className="icon-btn"
            data-move={habit.id}
            data-direction="up"
            aria-label={`${habit.name}を上へ移動`}
            disabled={first}
            onClick={() => move('up')}
          >
            <Icon name="up" />
          </button>
          <button
            className="icon-btn"
            data-move={habit.id}
            data-direction="down"
            aria-label={`${habit.name}を下へ移動`}
            disabled={last}
            onClick={() => move('down')}
          >
            <Icon name="down" />
          </button>
          <button
            className="quiet"
            onClick={() =>
              perform(
                'visibility',
                {
                  visibility:
                    habit.visibility === 'public' ? 'private' : 'public',
                },
                '公開範囲を変更しました',
              )
            }
          >
            {habit.visibility === 'public' ? '非公開にする' : '公開する'}
          </button>
          <button
            className="quiet"
            data-archive={habit.id}
            onClick={() => perform('archive', {}, '習慣をアーカイブしました')}
          >
            アーカイブする
          </button>
          <button
            className="quiet"
            onClick={() => graduationDialog.current?.showModal()}
          >
            卒業する
          </button>
        </div>
      </div>
      <dialog ref={graduationDialog} aria-labelledby={`graduate-${habit.id}`}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const message = new FormData(event.currentTarget).get('message');
            void action(
              `habits/${habit.id}/graduate`,
              { message },
              '習慣を卒業しました',
              () => graduationDialog.current?.close(),
            );
          }}
        >
          <div className="formhead">
            <h2 id={`graduate-${habit.id}`}>
              「{habit.name}」を卒業しますか？
            </h2>
          </div>
          <p>
            卒業するとチェックインは終了し、元に戻せません。休止したい場合はアーカイブを選んでください。
          </p>
          <label>
            最後のメッセージ（任意）
            <textarea name="message" rows={3} />
          </label>
          <p className="warning">
            {habit.visibility === 'public'
              ? '卒業カプセルのメッセージと記録はプロフィールに公開されます。'
              : '卒業カプセルは自分だけが読めます。'}
          </p>
          <div className="platform-actions">
            <button
              type="button"
              className="quiet"
              onClick={() => graduationDialog.current?.close()}
            >
              キャンセル
            </button>
            <button className="ink" type="submit">
              卒業する
            </button>
          </div>
        </form>
      </dialog>
    </article>
  );
}

function Conditions({ conditions }: { conditions: ConditionProgress[] }) {
  return conditions.map(({ type, current, target, met }) => (
    <p key={type} className="detail">
      {conditionLabels[type].label} {current} / {target}
      {conditionLabels[type].unit}（{met ? '達成' : '未達'}）
    </p>
  ));
}

function frostLines(item: Exclude<CapsuleView, { undelivered: true }>) {
  return item.hintRevealed
    ? Math.max(
        1,
        Math.min(
          7,
          Math.ceil(('bodyLength' in item ? item.bodyLength! : NaN) / 16),
        ),
      )
    : 4;
}

// ヒーローに置く「次に開く1通」
export function FeaturedCapsule({
  item,
  habit,
  open,
}: {
  item?: Extract<
    CapsuleView,
    { status: 'openable' } | { status: 'sealed'; openDate: string }
  >;
  habit?: HabitView;
  open: () => void;
}) {
  if (!item)
    return (
      <div className="featured is-empty">
        <p>
          まだ封をした手紙がありません。習慣を選んで、未来の自分へ1通書いてみましょう。
        </p>
      </div>
    );
  const openable = item.status === 'openable';
  return (
    <div className={`featured is-${item.status}`}>
      <p className="featured-meta">
        <span>{habit?.name}</span>
        <span>
          {item.promise ? `${item.promise.fromUserName}さん` : item.authorName}
          から
        </span>
      </p>
      <h2 className="featured-title">{item.title}</h2>
      {item.hasPhoto && <p className="detail">写真つき</p>}
      <Frost lines={frostLines(item)} density={openable ? 'thin' : 'sealed'} />
      {openable ? (
        <div className="featured-foot">
          <p>続けた日々がそろいました。</p>
          <button className="lamp" onClick={open}>
            カプセルを開封
          </button>
        </div>
      ) : (
        <div className="featured-foot">
          {item.remainingDays > 0 && (
            <p className="countdown">
              <span>あと</span>
              <strong>{item.remainingDays}</strong>
              <span>日</span>
            </p>
          )}
          <p>
            {item.conditions.length
              ? item.remainingDays
                ? `${dateLabel(item.openDate)}までの継続と追加条件の達成で開封できます。`
                : '開封日までの継続を達成しました。追加条件の達成を待っています。'
              : `${dateLabel(item.openDate)}に開封予定。それまで続けると、この霜が溶けます。`}
          </p>
          <Conditions conditions={item.conditions} />
        </div>
      )}
    </div>
  );
}

function OpenedLetter({
  item,
}: {
  item: Extract<CapsuleView, { status: 'opened' }>;
}) {
  const photo = photos.find(({ path }) => path === item.photo);
  return (
    <>
      <p className="letter">{item.body}</p>
      {photo && (
        <Image
          className="attached-photo"
          src={photo.path}
          alt={`${photo.label}の写真（モック）`}
          width={240}
          height={150}
        />
      )}
    </>
  );
}

export function MemoryCard({
  item,
  habit,
  children,
}: {
  item: Extract<CapsuleView, { status: 'opened' }>;
  habit?: HabitView;
  children?: React.ReactNode;
}) {
  return (
    <article id={`memory-${item.id}`} className="memory">
      <p className="memory-meta">
        <span>{periodLabel(item.openedDate, 'daily')} 開封</span>
        <span>
          {item.promise
            ? `${item.promise.fromUserName}さんから届いたカプセル`
            : habit?.name}
        </span>
        <span>{capsuleLabels[item.kind]}</span>
      </p>
      <h3>{item.title}</h3>
      <OpenedLetter item={item} />
      <p className="memory-streak">
        {item.graduationRecord
          ? graduationStats(item.graduationRecord)
          : `${item.openedStreak}周期続けて開封`}
      </p>
      {children}
    </article>
  );
}

export function CapsuleCard({
  item,
  incoming,
  habit,
  wallet,
  action,
  thawing,
  onOpened,
  compact,
  children,
}: {
  item: CapsuleView;
  incoming: boolean;
  habit?: HabitView;
  wallet: DashboardData['wallet'];
  action: Action;
  thawing: boolean;
  onOpened: (id: string) => void;
  compact: boolean;
  children?: React.ReactNode;
}) {
  if (item.undelivered)
    return (
      <article className="capsule is-locked">
        <p className="capsule-meta">届いたカプセル</p>
        <h3>届きませんでした</h3>
        {item.hasPhoto && <p className="detail">写真つき</p>}
        <p className="from">{item.promise.fromUserName}さんから</p>
        <p className="capsule-date">開封予定日：{dateLabel(item.openDate)}</p>
      </article>
    );
  const milestone = item.kind === 'milestone';
  const anniversary = item.kind === 'anniversary';
  const perform = (path: string, message: string, completed?: () => void) =>
    action(`capsules/${item.id}/${path}`, {}, message, completed);
  let body;
  if (item.status === 'sealed')
    body = (
      <>
        {!compact && <Frost lines={frostLines(item)} />}
        {milestone ? (
          <p className="countdown">
            <span>あと</span>
            <strong>{item.remainingPeriods}</strong>
            <span>周期</span>
          </p>
        ) : item.remainingDays === 0 ? (
          <p className="detail">
            開封日までの継続を達成しました。追加条件の達成を待っています。
          </p>
        ) : (
          <p className="countdown">
            <span>あと</span>
            <strong>{item.remainingDays}</strong>
            <span>
              {item.kind === 'group'
                ? '日で'
                : `日（${item.remainingPeriods}周期）で`}
              {item.conditions.length ? '開封予定日' : '開封'}
            </span>
          </p>
        )}
        <Conditions conditions={item.conditions} />
        {milestone && (
          <p className="detail">
            {item.milestoneTarget}周期続くと開きます（現在{item.progressPeriods}
            周期）
          </p>
        )}
        {anniversary &&
          item.remainingDays > 0 &&
          (item.onTrack ? (
            <p className="detail is-on">ここまで欠けなく続いています</p>
          ) : (
            <p className="detail">
              欠けがあります。お休み券で補える場合があります。
            </p>
          ))}
        {!milestone &&
          item.kind !== 'group' &&
          !incoming &&
          (item.hintRevealed ? (
            <p className="detail freeze-hint">
              本文は{item.bodyLength}文字です
            </p>
          ) : (
            wallet.hint > 0 && (
              <button
                className="quiet"
                data-hint={item.id}
                onClick={() => perform('hint', '手紙の文字数を確認しました')}
              >
                ヒント券で文字数をのぞく
              </button>
            )
          ))}
      </>
    );
  if (item.status === 'openable')
    body =
      item.promise && !incoming ? (
        <p className="detail">宛先の方が開封できます。</p>
      ) : (
        <>
          {!compact && <Frost lines={frostLines(item)} density="thin" />}
          <button
            className="lamp"
            data-open={item.id}
            onClick={() =>
              perform('open', 'カプセルを開封しました', () => onOpened(item.id))
            }
          >
            カプセルを開封
          </button>
        </>
      );
  if (item.status === 'locked' && item.kind === 'group')
    body = (
      <p className="detail">メンバーの継続が途切れたため、開封できません。</p>
    );
  else if (item.status === 'locked')
    body = (
      <>
        <Frost lines={4} density="dead" />
        <p className="locked-lead">
          あと{item.missedCount}
          {habit ? frequency[habit.frequency][1] : '周期'}続けていれば…
        </p>
        <p className="detail">
          {item.extraConditions?.length
            ? `${dateLabel(item.firstMissedDate)}の周期で継続が途切れました。`
            : `${dateLabel(item.firstMissedDate)}の周期に途切れていなければ、${dateLabel(item.openDate)}に開けられました。`}
        </p>
        {item.rescuable && (
          <p className="detail freeze-hint">
            {item.extraConditions?.length
              ? 'お休み券で欠けを補えます。開封には追加条件の達成も必要です。'
              : 'お休み券でカバーすれば、開封できるようになります。'}
          </p>
        )}
      </>
    );
  if (item.status === 'opened' && compact)
    body = (
      <p className="detail">
        {periodLabel(item.openedDate, 'daily')}
        に開封。本文は思い出で読み返せます。
      </p>
    );
  else if (item.status === 'opened')
    body = (
      <>
        <OpenedLetter item={item} />
        {item.graduationRecord && (
          <p className="memory-streak">
            {graduationStats(item.graduationRecord)}
          </p>
        )}
        <details className="history">
          <summary>チェックイン履歴（{item.history.length}周期）</summary>
          <ul>
            {item.history.map((row) => (
              <li
                key={row.periodKey}
                className={`record ${row.viaRepair ? 'repair' : row.viaFreeze ? 'freeze' : row.viaAdvance ? 'advance' : row.checked ? 'done' : 'missed'}`}
              >
                {row.periodKey}
                <span>
                  {row.viaRepair
                    ? '修復'
                    : row.viaFreeze
                      ? '❄ お休み券'
                      : row.viaAdvance
                        ? '✓ 前倒し'
                        : row.checked
                          ? '✓'
                          : '−'}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </>
    );
  return (
    <article
      id={`capsule-${item.id}`}
      className={`capsule is-${item.status}${thawing ? ' is-thawing' : ''}${compact ? ' is-compact' : ''}`}
    >
      <p className="capsule-meta">
        <span className="state">
          <Icon
            name={['sealed', 'locked'].includes(item.status) ? 'lock' : 'mail'}
          />
          {item.kind === 'group' && item.status === 'locked'
            ? '未達'
            : statusLabels[item.status]}
        </span>
        {(milestone ||
          anniversary ||
          item.kind === 'graduation' ||
          item.kind === 'group') && (
          <span className="kind">{capsuleLabels[item.kind]}</span>
        )}
        <span className="habit-name">{habit?.name}</span>
      </p>
      <h3>{item.title}</h3>
      <p className="from">
        {item.promise
          ? incoming
            ? `届いたカプセル（${item.promise.fromUserName}さんから）`
            : `約束カプセル（宛先：${item.promise.toUserName}さん）`
          : `${item.authorName}から`}
      </p>
      <div className="capsule-body">{body}</div>
      {'hasPhoto' in item && item.hasPhoto && (
        <p className="detail">写真つき</p>
      )}
      {children}
      {item.status === 'forming' && (
        <p className="capsule-date">
          全員の参加から{item.groupDays}日後に開封予定
        </p>
      )}
      {item.openDate && item.kind !== 'graduation' && (
        <p className="capsule-date">
          <Icon name="calendar" />
          {anniversary
            ? `${dateLabel(item.openDate)}の記念日に開封予定`
            : `開封予定日：${dateLabel(item.openDate)}`}
        </p>
      )}
    </article>
  );
}

export function RequestCard({
  request,
  preview,
}: {
  request: DashboardData['requests'][number];
  preview: (request: DashboardData['requests'][number]) => void;
}) {
  const pending = request.status === 'pending';
  return (
    <article className="request">
      <p className="capsule-meta">
        <span className={`state${pending ? '' : ' is-on'}`}>
          {pending ? '依頼中' : '応援が届いた'}
        </span>
        <span className="habit-name">{request.habitName}</span>
      </p>
      <p className="request-note">{request.note}</p>
      <p className="detail">
        作成日：{periodLabel(request.createdDate, 'daily')}
      </p>
      {pending && (
        <div className="request-foot">
          <code>{request.mockUrl}</code>
          <button
            className="quiet"
            data-preview={request.token}
            onClick={() => preview(request)}
          >
            相手の画面をプレビュー
          </button>
        </div>
      )}
    </article>
  );
}
