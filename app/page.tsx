'use client';

import type {
  Backup,
  CapsuleView,
  DashboardData,
  DiscoverItem,
  FeedData,
  Prize,
  Report,
  User,
} from '../lib/types';
import type { Preview, PrizeDisplay, ReviewState } from './ui-types';
import { object } from '../lib/validation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './art';
import {
  CapsuleCard,
  FeaturedCapsule,
  HabitCard,
  MemoryCard,
  RequestCard,
  TimelineLegend,
} from './cards';
import { Dialogs } from './dialogs';
import { dateLabel, prizeNames } from './labels';
import { Discover, Feed, type DiscoverFilters } from './platform';
import { Review } from './review';
import { Wallet } from './wallet';

type Range = Report['range'];
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch(
    `/api/${path}`,
    data === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: data instanceof File ? data : JSON.stringify(data),
        },
  );
  const result: unknown = await response.json();
  if (!response.ok)
    throw new Error(
      object(result) && typeof result.error === 'string'
        ? result.error
        : undefined,
    );
  return result as T;
}

function Heading({
  title,
  count,
  children,
}: {
  title: string;
  count?: { id: string; value: number | null };
  children?: React.ReactNode;
}) {
  return (
    <div className="sectionhead">
      <h2>
        {title}
        {count && <small id={count.id}>{count.value}</small>}
      </h2>
      {children}
    </div>
  );
}

const sections = [
  ['#habits', '習慣'],
  ['#discover', 'みんなの挑戦'],
  ['#capsules', 'カプセル'],
  ['#archive', '思い出'],
  ['#review', '振り返り'],
  ['#feed', '近況'],
];

export default function Dashboard() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [me, setMe] = useState<User | null>();
  const [state, setState] = useState<DashboardData['state']>();
  const [feed, setFeed] = useState<FeedData | null>(null);
  const [items, setItems] = useState<DiscoverItem[] | null>(null);
  const [discoverError, setDiscoverError] = useState(false);
  const [filters, setFilters] = useState<DiscoverFilters>({
    q: '',
    frequency: '',
    category: '',
  });
  const discoverFilters = useRef(filters);
  const discoverRequest = useRef(0);
  const [notice, setNotice] = useState<{ message?: string; show?: boolean }>(
    {},
  );
  const [selected, setSelected] = useState('');
  const [thawing, setThawing] = useState<string | null>(null);
  const [prize, setPrize] = useState<PrizeDisplay | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [preview, setPreview] = useState<Preview>({ sequence: 0 });
  const [range, setRange] = useState<Range>('week');
  const [review, setReview] = useState<ReviewState>({});
  const busy = useRef(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const backupFile = useRef<HTMLInputElement>(null);
  const reviewRange = useRef<Range>('week');
  const reviewRequest = useRef(0);
  const dashboardRequest = useRef(0);

  const notify = useCallback((message: string) => {
    clearTimeout(noticeTimer.current);
    setNotice({ message, show: true });
    noticeTimer.current = setTimeout(
      () => setNotice({ message, show: false }),
      3400,
    );
  }, []);

  const refreshReview = useCallback(
    async (nextRange = reviewRange.current) => {
      reviewRange.current = nextRange;
      setRange(nextRange);
      const request = ++reviewRequest.current;
      try {
        const report = await api<Report>(`report?range=${nextRange}`);
        if (request === reviewRequest.current) setReview({ report });
      } catch (err) {
        if (request === reviewRequest.current) {
          setReview({ error: true });
          notify(errorMessage(err));
        }
      }
    },
    [notify],
  );

  const refreshDiscover = useCallback(
    async (next = discoverFilters.current) => {
      discoverFilters.current = next;
      setFilters(next);
      const request = ++discoverRequest.current;
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(next)) {
        if (value) params.set(key, value);
      }
      try {
        const result = await api<DiscoverItem[]>(`discover?${params}`);
        if (request === discoverRequest.current) {
          setItems(result);
          setDiscoverError(false);
        }
      } catch {
        if (request === discoverRequest.current) setDiscoverError(true);
      }
    },
    [],
  );

  const refresh = useCallback(() => {
    const request = ++dashboardRequest.current;
    return api<{ user: User | null }>('auth/me').then(async ({ user }) => {
      if (request !== dashboardRequest.current) return;
      setMe(user);
      if (!user) {
        ++reviewRequest.current;
        setReview({});
        setDashboard(null);
        setFeed(null);
        const [publicState] = await Promise.all([
          api<DashboardData['state']>('state'),
          api('users'),
          refreshDiscover(),
        ]);
        if (request === dashboardRequest.current) setState(publicState);
        return;
      }
      const [state, habits, capsules, wallet, requests, history, nextFeed] =
        await Promise.all([
          api<DashboardData['state']>('state'),
          api<DashboardData['habits']>('habits'),
          api<DashboardData['capsules']>('capsules'),
          api<DashboardData['wallet']>('wallet'),
          api<DashboardData['requests']>('support-requests'),
          api<DashboardData['history']>('gacha/history'),
          api<FeedData>('feed'),
          api('users'),
          refreshReview(),
          refreshDiscover(),
        ]);
      if (request === dashboardRequest.current) {
        setDashboard({ state, habits, capsules, wallet, requests, history });
        setState(state);
        setFeed(nextFeed);
      }
    });
  }, [refreshReview, refreshDiscover]);

  const invalidateRequests = useCallback(() => {
    ++dashboardRequest.current;
    ++reviewRequest.current;
    ++discoverRequest.current;
  }, []);
  useEffect(() => {
    let mounted = true;
    const navState = () => setSelected(location.hash);
    window.addEventListener('hashchange', navState);
    navState();
    refresh().catch((err) => {
      if (mounted) notify(errorMessage(err));
    });
    return () => {
      mounted = false;
      invalidateRequests();
      window.removeEventListener('hashchange', navState);
      clearTimeout(noticeTimer.current);
    };
  }, [refresh, notify, invalidateRequests]);

  async function action<T = unknown>(
    path: string,
    data: unknown,
    message: string,
    completed?: (result: T) => void | Promise<void>,
  ) {
    if (busy.current) return;
    busy.current = true;
    try {
      const result = await api<T>(path, data);
      if (completed) await completed(result);
      await refresh();
      notify(message);
    } catch (err) {
      notify(errorMessage(err));
    } finally {
      busy.current = false;
    }
  }

  function logout() {
    return action('auth/logout', {}, 'ログアウトしました', () => {
      invalidateRequests();
      setMe(null);
      setDashboard(null);
      setFeed(null);
      setItems(null);
      setDiscoverError(false);
      setReview({});
      setPrize(null);
      setThawing(null);
      setPreview({ sequence: 0 });
    });
  }

  async function spin() {
    if (busy.current) return;
    setSpinning(true);
    try {
      await action<{ prize: Prize }>(
        'gacha/spin',
        {},
        '抽選しました',
        async ({ prize }) => {
          if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            for (const name of Object.values(prizeNames)) {
              setPrize({ name, rolling: true });
              await new Promise((resolve) => setTimeout(resolve, 60));
            }
          }
          setPrize({ name: prizeNames[prize] });
        },
      );
    } finally {
      setSpinning(false);
    }
  }

  async function downloadBackup() {
    if (busy.current) return;
    busy.current = true;
    try {
      const backup = await api<Backup>('export');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `streakseal-${backup.exportedAt}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      notify(errorMessage(err));
    } finally {
      busy.current = false;
    }
  }
  function importBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy.current) return;
    if (file.size > 2 * 1024 * 1024)
      return notify('インポートできるファイルは2MBまでです。');
    if (confirm('現在の記録はすべて置き換わります。インポートしますか？'))
      action('import', file, '記録をインポートしました', () => setPrize(null));
  }
  function reset() {
    if (
      !busy.current &&
      confirm('追加したデータを削除し、初期状態に戻しますか？')
    )
      action('demo/reset', {}, '初期状態に戻しました', () => setPrize(null));
  }
  const dialogButton = (id: string, label: string, className = 'ink') => (
    <button
      className={className}
      data-dialog={id}
      onClick={() => {
        const dialog = document.getElementById(id);
        if (!busy.current && dialog instanceof HTMLDialogElement)
          dialog.showModal();
      }}
    >
      {id !== 'loginDialog' && <Icon name="plus" />}
      {label}
    </button>
  );
  const {
    habits = [],
    capsules = [],
    wallet,
    requests = [],
    history = [],
  }: Partial<DashboardData> = dashboard || {};
  const active = habits.filter((habit) => !habit.archived);
  const archived = habits.filter((habit) => habit.archived);
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const opened = capsules
    .filter((item) => item.status === 'opened')
    .sort((first, second) => second.openedDate.localeCompare(first.openedDate));
  const openable = capsules.filter((item) => item.status === 'openable');
  const sealed = capsules.filter((item) => item.status === 'sealed');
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
      habit={byId.get(item.habitId)!}
      wallet={wallet!}
      action={action}
      thawing={thawing === item.id}
      onOpened={onOpened}
      compact={compact}
    />
  );
  const featured =
    openable.find((item) => item.kind !== 'milestone') ||
    openable.at(0) ||
    sealed
      .filter((item) => item.kind !== 'milestone')
      .sort((first, second) => first.remainingDays - second.remainingDays)
      .at(0);
  const onOpened = (id: string) => setThawing(id);
  const remainingDays =
    featured && 'remainingDays' in featured
      ? featured.remainingDays
      : undefined;
  const summary = !dashboard
    ? ''
    : openable.length
      ? `開けられる手紙が${openable.length}通あります。`
      : featured
        ? `封をした手紙が${sealed.length}通。いちばん近い開封は${remainingDays === 1 ? '明日' : `${remainingDays}日後`}です。`
        : '最初の手紙を書いて、封をしてみましょう。';

  return (
    <>
      <div className="clockbar" role="region" aria-label="デモ時計">
        <div className="wrap clockbar-in">
          <p className="clockinfo">
            <Icon name="clock" />
            <span className="clocklabel">デモ時計</span>
            <strong id="today">
              {state
                ? `${state.today.slice(0, 4)}年${dateLabel(state.today)}`
                : '—'}
            </strong>
            <span id="offset">{state && `+${state.dayOffset}日`}</span>
          </p>
          {me && (
            <div className="clockbuttons">
              {[
                [1, '+1日'],
                [7, '+1週間'],
                [30, '+1か月'],
              ].map(([days, label]) => (
                <button
                  key={days}
                  data-days={days}
                  onClick={() =>
                    action('demo/advance', { days }, 'デモ時計を進めました')
                  }
                >
                  {label}
                </button>
              ))}
              <button id="reset" onClick={reset}>
                <Icon name="reset" />
                リセット
              </button>
            </div>
          )}
        </div>
      </div>
      <header className="masthead">
        <div className="wrap masthead-in platform-masthead">
          <a className="brand" href="#top">
            <span className="brandmark">
              <Icon name="capsule" />
            </span>
            つづけるカプセル
          </a>
          <nav aria-label="ページ内">
            {sections
              .filter(([href]) => me || href === '#discover')
              .map(([href, label]) => (
                <a
                  key={href}
                  className={selected === href ? 'selected' : undefined}
                  aria-current={selected === href ? 'location' : undefined}
                  href={href}
                >
                  {label}
                </a>
              ))}
          </nav>
          <div className="auth-area">
            {me ? (
              <>
                <span>{me.name}さん</span>
                <button className="quiet" onClick={logout}>
                  ログアウト
                </button>
              </>
            ) : (
              dialogButton('loginDialog', 'ログイン', 'quiet')
            )}
          </div>
        </div>
      </header>
      <main id="top" className="wrap">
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
            {!me && dialogButton('loginDialog', 'ログイン')}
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
            <Wallet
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
                {dialogButton('habitDialog', '習慣を追加')}
              </Heading>
              <div className="habitlist" id="habitList">
                {active.map((habit) => (
                  <HabitCard
                    key={habit.id}
                    habit={habit}
                    wallet={wallet!}
                    first={habit === habits[0]}
                    last={habit === habits.at(-1)}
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
            </section>
          </>
        )}
        <Discover
          filters={filters}
          changeFilters={refreshDiscover}
          items={items}
          error={discoverError}
          action={me ? action : undefined}
        />
        {me && (
          <>
            <section id="capsules" className="section">
              <Heading
                title="カプセル"
                count={{
                  id: 'capsuleCount',
                  value: dashboard && capsules.length,
                }}
              >
                {dialogButton('capsuleDialog', 'カプセルを作成')}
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
                        habit={byId.get(item.habitId)!}
                      />
                    ))
                  : dashboard && (
                      <p className="empty">
                        まだ開封したカプセルはありません。開封した手紙は、ここで読み返せます。
                      </p>
                    )}
              </div>
            </section>
            <Review
              range={range}
              selectRange={(key) => !busy.current && refreshReview(key)}
              {...review}
            />
            <Feed data={feed} />
            <div className="aside-sections">
              <section id="supportRequests" className="section">
                <Heading title="応援リクエスト">
                  {dialogButton('requestDialog', '応援を頼む', 'quiet')}
                </Heading>
                <p className="warning">
                  リンクはダミーです。プレビューで相手役を体験できます。
                </p>
                <div className="requests" id="requestList">
                  {requests.map((request) => (
                    <RequestCard
                      key={request.token}
                      request={request}
                      preview={() =>
                        !busy.current &&
                        setPreview((old) => ({
                          request,
                          sequence: old.sequence + 1,
                        }))
                      }
                    />
                  ))}
                </div>
              </section>
              <section id="data" className="section">
                <Heading title="データ" />
                <p className="warning">
                  エクスポートファイルには封印中の手紙の本文も含まれます。自分のバックアップ用として大切に扱ってください。
                </p>
                <div className="data-buttons">
                  <button
                    className="quiet"
                    id="exportData"
                    onClick={downloadBackup}
                  >
                    記録をエクスポート（JSON）
                  </button>
                  <button
                    className="quiet"
                    id="importData"
                    onClick={() => !busy.current && backupFile.current?.click()}
                  >
                    記録をインポート
                  </button>
                </div>
                <input
                  id="backupFile"
                  ref={backupFile}
                  type="file"
                  accept=".json"
                  hidden
                  onChange={importBackup}
                />
              </section>
            </div>
          </>
        )}
      </main>
      <footer className="wrap">つづけるカプセル　習慣とタイムカプセル</footer>
      <div
        role="status"
        id="notice"
        className={notice.show ? 'show' : undefined}
      >
        {notice.message}
      </div>
      <Dialogs
        key={me?.id}
        active={active}
        habits={habits}
        today={state?.today}
        preview={preview}
        busy={busy}
        action={action}
      />
    </>
  );
}
