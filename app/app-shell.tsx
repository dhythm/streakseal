'use client';

import type {
  Backup,
  DashboardData,
  DiscoverItem,
  FeedData,
  NotificationData,
  Prize,
  Report,
  User,
  UserProfile,
} from '../lib/types';
import type { Preview, PrizeDisplay, ReviewState } from './ui-types';
import { object } from '../lib/validation';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Icon } from './art';
import { Dialogs } from './dialogs';
import { dateLabel, prizeNames } from './labels';
import type { DiscoverFilters } from './platform';

type Range = Report['range'];
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export async function api<T>(path: string, data?: unknown): Promise<T> {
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

function loadProfile(id: string) {
  return api<UserProfile>(`users/${encodeURIComponent(id)}/profile`);
}

export function Heading({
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
  ['/', '習慣'],
  ['/discover', 'みんなの挑戦'],
  ['/season', '今月の挑戦'],
  ['/capsules', 'カプセル'],
  ['/capsules#archive', '思い出'],
  ['/review', '振り返り'],
  ['/feed', '近況'],
  ['/support', '応援リクエスト'],
  ['/notifications', '通知'],
];

function useAppState() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [recipients, setRecipients] = useState<User[]>([]);
  const [me, setMe] = useState<User | null>();
  const pathname = usePathname();
  const [inbox, setInbox] = useState<{
    userId: string;
    data: NotificationData | null;
  }>();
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

  useEffect(() => {
    if (!me) return;
    let active = true;
    async function load(userId: string) {
      let data: NotificationData;
      try {
        data = await api<NotificationData>('notifications');
      } catch (err) {
        if (active) {
          setInbox({ userId, data: null });
          notify(errorMessage(err));
        }
        return;
      }
      if (!active) return;
      setInbox({ userId, data });
      if (pathname === '/notifications' && data.unread > 0) {
        try {
          const { unread } = await api<{ unread: number }>(
            'notifications/read',
            {},
          );
          if (active) setInbox({ userId, data: { ...data, unread } });
        } catch (err) {
          if (active) notify(errorMessage(err));
        }
      }
    }
    void load(me.id);
    return () => {
      active = false;
    };
  }, [me, pathname, notify]);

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
      const [
        state,
        habits,
        capsules,
        wallet,
        requests,
        history,
        nextFeed,
        directory,
      ] = await Promise.all([
        api<DashboardData['state']>('state'),
        api<DashboardData['habits']>('habits'),
        api<DashboardData['capsules']>('capsules'),
        api<DashboardData['wallet']>('wallet'),
        api<DashboardData['requests']>('support-requests'),
        api<DashboardData['history']>('gacha/history'),
        api<FeedData>('feed'),
        api<{ users: User[] }>('users'),
        refreshReview(),
        refreshDiscover(),
      ]);
      if (request === dashboardRequest.current) {
        setDashboard({ state, habits, capsules, wallet, requests, history });
        setRecipients(directory.users.filter((entry) => entry.id !== user.id));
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
    refresh().catch((err) => {
      if (mounted) notify(errorMessage(err));
    });
    return () => {
      mounted = false;
      invalidateRequests();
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
      setInbox(undefined);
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
  const onOpened = (id: string) => setThawing(id);
  const selectRange = (key: Range) => !busy.current && refreshReview(key);
  const habits = dashboard?.habits ?? [];
  const active = habits.filter((habit) => !habit.archived && !habit.graduated);
  return {
    me,
    notifications: me && inbox?.userId === me.id ? inbox.data : undefined,
    loadProfile,
    state,
    dashboard,
    recipients,
    habits,
    active,
    feed,
    items,
    filters,
    discoverError,
    notice,
    prize,
    spinning,
    preview,
    setPreview,
    busy,
    backupFile,
    range,
    selectRange,
    review,
    thawing,
    onOpened,
    notify,
    refresh,
    refreshReview,
    refreshDiscover,
    action,
    logout,
    spin,
    downloadBackup,
    importBackup,
    reset,
  };
}

const AppContext = createContext<ReturnType<typeof useAppState> | null>(null);

export function useApp() {
  const app = useContext(AppContext);
  if (!app) throw new Error('useApp requires AppShell');
  return app;
}

export function DialogButton({
  id,
  label,
  className = 'ink',
}: {
  id: string;
  label: string;
  className?: string;
}) {
  const { busy } = useApp();
  return (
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
}

export function LoginPrompt() {
  return (
    <section className="section">
      <p>ログインすると使えます</p>
      <DialogButton id="loginDialog" label="ログイン" />
    </section>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const app = useAppState();
  const {
    me,
    state,
    habits,
    active,
    preview,
    busy,
    action,
    logout,
    reset,
    notice,
  } = app;
  const pathname = usePathname();
  return (
    <AppContext.Provider value={app}>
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
          <Link className="brand" href="/">
            <span className="brandmark">
              <Icon name="capsule" />
            </span>
            つづけるカプセル
          </Link>
          <nav aria-label="メインナビゲーション">
            {sections
              .filter(
                ([href]) => me || href === '/discover' || href === '/season',
              )
              .map(([href, label]) => {
                const selected = pathname === href.split('#')[0];
                return (
                  <Link
                    key={href}
                    href={href}
                    className={selected ? 'selected' : undefined}
                    aria-current={selected ? 'page' : undefined}
                  >
                    {label}
                    {href === '/notifications' &&
                      !!app.notifications?.unread && (
                        <span
                          className="platform-badge"
                          aria-label={`未読${app.notifications.unread}件`}
                        >
                          {app.notifications.unread}
                        </span>
                      )}
                  </Link>
                );
              })}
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
              <DialogButton
                id="loginDialog"
                label="ログイン"
                className="quiet"
              />
            )}
          </div>
        </div>
      </header>
      <main id="top" className="wrap">
        {children}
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
        recipients={app.recipients}
        active={active}
        habits={habits}
        today={state?.today}
        seasonEntry={pathname === '/season'}
        preview={preview}
        busy={busy}
        action={action}
      />
    </AppContext.Provider>
  );
}
