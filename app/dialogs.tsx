import type { ExtraCondition, HabitView, User } from '../lib/types';
import { categories } from '../lib/types';
import { photos } from '../lib/photos';
import Image from 'next/image';
import { seasonTheme } from '../lib/seasons';
import { conditionLabels, weekdayOptions } from './labels';
import type { Action, Preview } from './ui-types';
import { useState, useRef, useEffect } from 'react';

export function PeriodSelect({
  habit,
  disabled,
}: {
  habit?: HabitView;
  disabled?: boolean;
}) {
  const freq = habit?.frequency;
  const days =
    freq === 'daily' || freq === 'weekdays'
      ? [1, 7, 30, 90, 365]
      : freq === 'weekly'
        ? [7, 30, 90, 365]
        : [30, 90, 365];
  const labels: Record<number, string> = {
    1: '翌日',
    7: freq === 'weekly' ? '翌週' : '1週間後',
    30: freq === 'monthly' ? '翌月' : '1か月後',
    90: '3か月後',
    365: '1年後',
  };
  return (
    <select name="openAfterDays" required disabled={disabled}>
      {days.map((day) => (
        <option key={day} value={day}>
          {labels[day]}（+{day}日）
        </option>
      ))}
    </select>
  );
}

export function Dialogs({
  recipients,
  active,
  habits,
  today,
  seasonEntry,
  preview,
  action,
  busy,
}: {
  recipients: User[];
  active: HabitView[];
  habits: HabitView[];
  today?: string;
  seasonEntry: boolean;
  preview: Preview;
  action: Action;
  busy: React.RefObject<boolean>;
}) {
  const [habitId, setHabitId] = useState('');
  const theme = today && seasonTheme(Number(today.slice(5, 7)));
  const [habitFrequency, setHabitFrequency] = useState('daily');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [condition, setCondition] = useState('period');
  const [targets, setTargets] = useState<
    Partial<Record<ExtraCondition['type'], string>>
  >({});
  const [authorType, setAuthorType] = useState('self');
  const [recipientId, setRecipientId] = useState('');
  const [group, setGroup] = useState(false);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [doneSequence, setDoneSequence] = useState<number | null>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const selectedId = active.some((habit) => habit.id === habitId)
    ? habitId
    : active[0]?.id || '';
  const options = active.map((habit) => (
    <option key={habit.id} value={habit.id}>
      {habit.name}
    </option>
  ));
  const anniversary = !group && condition === 'anniversary';
  const minDate = today
    ? new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10)
    : undefined;
  const responded = doneSequence === preview.sequence;
  useEffect(() => {
    if (responded) doneButton.current?.focus();
  }, [responded]);
  useEffect(() => {
    if (preview.request) previewDialog.current?.showModal();
  }, [preview]);

  function close(event: React.MouseEvent<HTMLButtonElement>) {
    if (!busy.current) event.currentTarget.closest('dialog')?.close();
  }
  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data: Record<string, unknown> = Object.fromEntries(
      new FormData(form),
    );
    if (Object.hasOwn(data, 'openAfterDays'))
      data.openAfterDays = Number(data.openAfterDays);
    if (data.recipientId === '') delete data.recipientId;
    if (data.photo === '') delete data.photo;
    if (form.id === 'capsuleForm' && group) {
      data.kind = 'group';
      data.days = data.openAfterDays;
      delete data.openAfterDays;
      data.memberIds = memberIds;
    } else if (form.id === 'capsuleForm' && Object.keys(targets).length)
      data.extraConditions = Object.entries(targets).map(([type, target]) => ({
        type,
        target: Number(target),
      }));
    if (form.id === 'habitForm') data.joinSeason = data.joinSeason === 'on';
    if (form.id === 'habitForm' && habitFrequency === 'weekdays') {
      if (!weekdays.length) return;
      data.weekdays = weekdays;
    }
    if (form.id === 'responseForm') {
      return action(
        `support-requests/${preview.request!.token}/respond`,
        data,
        '応援を封印しました',
        () => {
          form.reset();
          setDoneSequence(preview.sequence);
        },
      );
    }
    const destinations: Record<string, [string, string]> = {
      loginForm: ['auth/login', 'ログインしました'],
      habitForm: ['habits', '習慣を追加しました'],
      capsuleForm: [
        'capsules',
        group ? '共同カプセルを作成しました' : 'メッセージを封印しました',
      ],
      requestForm: ['support-requests', '応援リクエストを作成しました'],
    };
    const [path, message] = destinations[form.id];
    action(path, data, message, () => {
      form.reset();
      if (form.id === 'habitForm') {
        setHabitFrequency('daily');
        setWeekdays([]);
      }
      if (form.id === 'capsuleForm') {
        setHabitId('');
        setAuthorType('self');
        setRecipientId('');
        setGroup(false);
        setMemberIds([]);
        setCondition('period');
        setTargets({});
      }
      form.closest('dialog')?.close();
    });
  }
  return (
    <>
      <dialog id="loginDialog" aria-labelledby="loginTitle">
        <form id="loginForm" onSubmit={submit}>
          <div className="formhead">
            <h2 id="loginTitle">ログイン</h2>
            <button type="button" onClick={close} aria-label="閉じる">
              ×
            </button>
          </div>
          <p className="detail">
            モックログインです。実際の LINE／Google
            アカウントとは連携しません。プロバイダと表示名の組み合わせがアカウントになります。初めての名前ではアカウントを作成し、同じ名前ではそのアカウントでログインします。
          </p>
          <fieldset className="visibility-options">
            <legend>プロバイダ</legend>
            <label>
              <input type="radio" name="provider" value="line" />
              LINE
            </label>
            <label>
              <input
                type="radio"
                name="provider"
                value="google"
                defaultChecked
              />
              Google
            </label>
          </fieldset>
          <label>
            表示名
            <input type="text" name="name" required />
          </label>
          <p className="detail">
            例：Google＋「自分」、LINE＋「ミホ」で、はじめから入っているアカウントに入れます。
          </p>
          <button className="primary">ログインする</button>
        </form>
      </dialog>
      <dialog id="requestDialog" aria-labelledby="requestTitle">
        <form id="requestForm" onSubmit={submit}>
          <div className="formhead">
            <h2 id="requestTitle">応援を頼む</h2>
            <button
              type="button"
              data-close=""
              onClick={close}
              aria-label="閉じる"
            >
              ×
            </button>
          </div>
          <label>
            習慣
            <select name="habitId" required>
              {options}
            </select>
          </label>
          <label>
            依頼文
            <textarea name="note" rows={4} required />
          </label>
          <button className="primary">依頼を作成する</button>
        </form>
      </dialog>
      <dialog
        id="previewDialog"
        ref={previewDialog}
        aria-labelledby="previewTitle"
      >
        <div className="formhead">
          <h2 id="previewTitle">応援メッセージ</h2>
          <button
            type="button"
            data-close=""
            onClick={close}
            aria-label="閉じる"
          >
            ×
          </button>
        </div>
        <p className="warning">相手にはこの画面が見えます（プレビュー）</p>
        <strong id="previewHabit">{preview.request?.habitName}</strong>
        <p className="letter" id="previewNote">
          {preview.request?.note}
        </p>
        <form
          id="responseForm"
          key={preview.sequence}
          hidden={responded}
          onSubmit={submit}
        >
          <label>
            差出人の名前
            <input name="authorName" required />
          </label>
          <label>
            タイトル
            <input name="title" required />
          </label>
          <label>
            本文
            <textarea name="body" rows={4} required />
          </label>
          <label>
            開封までの期間
            <PeriodSelect
              habit={habits.find(
                (habit) => habit.id === preview.request?.habitId,
              )}
            />
          </label>
          <p className="warning">本文は開封まで誰にも見られなくなります。</p>
          <button className="primary">応援を封印する</button>
        </form>
        <div id="responseDone" hidden={!responded}>
          <p role="status">応援メッセージをカプセルに封印しました。</p>
          <button type="button" data-close="" onClick={close} ref={doneButton}>
            閉じる
          </button>
        </div>
      </dialog>
      <dialog id="habitDialog">
        <form id="habitForm" onSubmit={submit}>
          <div className="formhead">
            <h2>新しい習慣</h2>
            <button
              type="button"
              data-close=""
              onClick={close}
              aria-label="閉じる"
            >
              ×
            </button>
          </div>
          <label>
            習慣の名前
            <input name="name" required placeholder="例：読書" />
          </label>
          <label>
            頻度
            <select
              name="frequency"
              value={habitFrequency}
              onChange={(event) => setHabitFrequency(event.target.value)}
            >
              <option value="daily">毎日</option>
              <option value="weekly">毎週</option>
              <option value="monthly">毎月</option>
              <option value="weekdays">曜日指定</option>
            </select>
          </label>
          {habitFrequency === 'weekdays' && (
            <fieldset className="visibility-options">
              <legend>チェックインする曜日（1つ以上）</legend>
              {weekdayOptions.map(({ day, label }) => (
                <label key={day}>
                  <input
                    type="checkbox"
                    checked={weekdays.includes(day)}
                    onChange={(event) =>
                      setWeekdays(
                        event.target.checked
                          ? [...weekdays, day]
                          : weekdays.filter((selected) => selected !== day),
                      )
                    }
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          )}
          <label>
            カテゴリ
            <select
              key={`${seasonEntry}-${theme && theme.category}`}
              name="category"
              defaultValue={seasonEntry && theme ? theme.category : 'その他'}
            >
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <fieldset className="visibility-options">
            <legend>公開範囲</legend>
            <label>
              <input
                type="radio"
                name="visibility"
                value="public"
                defaultChecked
              />
              公開する
            </label>
            <label>
              <input type="radio" name="visibility" value="private" />
              非公開にする
            </label>
          </fieldset>
          {theme && (
            <div className="visibility-options">
              <label>
                <input
                  key={String(seasonEntry)}
                  type="checkbox"
                  name="joinSeason"
                  defaultChecked={seasonEntry}
                />
                今月のテーマ「{theme.title}」で参加する
              </label>
            </div>
          )}
          <button
            className="primary"
            disabled={habitFrequency === 'weekdays' && !weekdays.length}
          >
            習慣を追加
          </button>
        </form>
      </dialog>
      <dialog id="capsuleDialog">
        <form id="capsuleForm" onSubmit={submit}>
          <div className="formhead">
            <h2>新しいカプセル</h2>
            <button
              type="button"
              data-close=""
              onClick={close}
              aria-label="閉じる"
            >
              ×
            </button>
          </div>
          <label>
            習慣
            <select
              name="habitId"
              required
              value={selectedId}
              onChange={(event) => setHabitId(event.target.value)}
            >
              {options}
            </select>
          </label>
          <label>
            カプセルの種類
            <select
              value={group ? 'group' : 'letter'}
              onChange={(event) => setGroup(event.target.value === 'group')}
            >
              <option value="letter">手紙カプセル</option>
              <option value="group">共同カプセル</option>
            </select>
          </label>
          {group ? (
            <fieldset className="visibility-options">
              <legend>一緒に続けるメンバー（1〜4人）</legend>
              <p className="detail">
                全員が習慣を選ぶと封印され、開封日が決まります。
              </p>
              {recipients.map((user) => (
                <label key={user.id}>
                  <input
                    type="checkbox"
                    checked={memberIds.includes(user.id)}
                    disabled={
                      memberIds.length >= 4 && !memberIds.includes(user.id)
                    }
                    onChange={(event) =>
                      setMemberIds(
                        event.target.checked
                          ? [...memberIds, user.id]
                          : memberIds.filter((id) => id !== user.id),
                      )
                    }
                  />
                  {user.name}さん
                </label>
              ))}
            </fieldset>
          ) : (
            <>
              <label>
                宛先
                <select
                  name="recipientId"
                  value={recipientId}
                  onChange={(event) => {
                    setRecipientId(event.target.value);
                    setAuthorType('self');
                  }}
                >
                  <option value="">自分あて</option>
                  {recipients.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}さん
                    </option>
                  ))}
                </select>
              </label>
              {recipientId && (
                <p className="detail">
                  約束カプセルです。開封予定日まで習慣を続けると、宛先の方だけが開封できます。途切れた場合、タイトルも本文も相手には届きません。
                </p>
              )}
              <label hidden={!!recipientId}>
                種別
                <select
                  name="authorType"
                  value={authorType}
                  onChange={(event) => setAuthorType(event.target.value)}
                >
                  <option value="self">自分へ</option>
                  <option value="supporter">応援メッセージ</option>
                </select>
              </label>
              <label hidden={authorType !== 'supporter'} id="sender">
                差出人の名前
                <input
                  name="authorName"
                  required={authorType === 'supporter'}
                />
              </label>
            </>
          )}
          <label>
            タイトル
            <input name="title" required />
          </label>
          <label>
            本文
            <textarea name="body" rows={4} required />
          </label>
          {!group && (
            <fieldset className="visibility-options photo-options">
              <legend>写真を添付（モック）</legend>
              <label>
                <input type="radio" name="photo" value="" defaultChecked />
                添付しない
              </label>
              {photos.map(({ path, label }) => (
                <label key={path}>
                  <Image src={path} alt="" width={72} height={45} />
                  <span>
                    <input type="radio" name="photo" value={path} /> {label}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <label hidden={group}>
            開封の条件
            <select
              id="openCondition"
              value={condition}
              onChange={(event) => setCondition(event.target.value)}
            >
              <option value="period">期間で指定</option>
              <option value="anniversary">記念日で指定</option>
            </select>
          </label>
          <label hidden={anniversary}>
            開封までの期間
            <PeriodSelect
              key={selectedId}
              habit={active.find((habit) => habit.id === selectedId)}
              disabled={anniversary}
            />
          </label>
          <label hidden={!anniversary}>
            記念日
            <input
              name="openOnDate"
              type="date"
              required
              disabled={!anniversary}
              min={minDate}
            />
          </label>
          {!group && (
            <fieldset className="visibility-options extra-conditions">
              <legend>開封条件を追加（任意）</legend>
              <p className="detail">
                開封日までの継続に加え、選んだ条件をすべて満たすと開封できます。
              </p>
              {(['cheers', 'followers'] as const).map((type) => {
                const { label, unit } = conditionLabels[type];
                const selected = targets[type] !== undefined;
                return (
                  <div key={type}>
                    <label>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => {
                          const next = { ...targets };
                          if (selected) delete next[type];
                          else next[type] = '1';
                          setTargets(next);
                        }}
                      />
                      {type === 'cheers'
                        ? 'この習慣への応援'
                        : '自分のフォロワー'}
                    </label>
                    {selected && (
                      <label>
                        {label}の目標
                        <input
                          type="number"
                          required
                          min={1}
                          max={50}
                          step={1}
                          value={targets[type]}
                          onChange={(event) =>
                            setTargets({
                              ...targets,
                              [type]: event.target.value,
                            })
                          }
                        />
                        {unit}
                      </label>
                    )}
                  </div>
                );
              })}
            </fieldset>
          )}
          <p className="warning">
            作成すると、本文は開封まで誰にも（あなたにも）見られなくなります
          </p>
          <button className="primary" disabled={group && !memberIds.length}>
            {group ? '共同カプセルを作成する' : 'カプセルを封印する'}
          </button>
        </form>
      </dialog>
    </>
  );
}
