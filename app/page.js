'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { HeroArt, Icon } from './art';
import { CapsuleCard, HabitCard, MemoryCard, RequestCard } from './cards';
import { Dialogs } from './dialogs';
import { dateLabel, prizeNames } from './labels';
import { Review } from './review';
import { Wallet } from './wallet';

async function api(path, data) {
  const response = await fetch(`/api/${path}`, data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: data instanceof File ? data : JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function Heading({ eyebrow, title, count, children }) {
  return <div className="sectionhead"><div><div className="eyebrow">{eyebrow}</div><h2>{title}{count && <> <small id={count.id}>{count.value}</small></>}</h2></div>{children}</div>;
}

export default function Dashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [notice, setNotice] = useState({});
  const [selected, setSelected] = useState('#top');
  const [prize, setPrize] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [preview, setPreview] = useState({ sequence: 0 });
  const [range, setRange] = useState('week');
  const [review, setReview] = useState({});
  const busy = useRef(false);
  const noticeTimer = useRef(null);
  const dialogs = useRef({});
  const backupFile = useRef(null);
  const reviewRange = useRef('week');
  const reviewRequest = useRef(0);
  const dashboardRequest = useRef(0);

  const notify = useCallback(message => {
    clearTimeout(noticeTimer.current);
    setNotice({ message, show: true });
    noticeTimer.current = setTimeout(() => setNotice({ message, show: false }), 3400);
  }, []);

  const refreshReview = useCallback(async (nextRange = reviewRange.current) => {
    reviewRange.current = nextRange;
    setRange(nextRange);
    const request = ++reviewRequest.current;
    try {
      const report = await api(`report?range=${nextRange}`);
      if (request === reviewRequest.current) setReview({ report });
    } catch (err) {
      if (request === reviewRequest.current) { setReview({ error: true }); notify(err.message); }
    }
  }, [notify]);

  const refresh = useCallback(async () => {
    const request = ++dashboardRequest.current;
    const [state, habits, capsules, wallet, requests, history] = await Promise.all([
      api('state'), api('habits'), api('capsules'), api('wallet'), api('support-requests'), api('gacha/history'), refreshReview()
    ]);
    if (request === dashboardRequest.current) setDashboard({ state, habits, capsules, wallet, requests, history });
  }, [refreshReview]);

  useEffect(() => {
    let mounted = true;
    const navState = () => setSelected(location.hash === '#capsules' ? '#capsules' : '#top');
    window.addEventListener('hashchange', navState);
    navState();
    refresh().catch(err => { if (mounted) notify(err.message); });
    return () => {
      mounted = false;
      ++dashboardRequest.current;
      ++reviewRequest.current;
      window.removeEventListener('hashchange', navState);
      clearTimeout(noticeTimer.current);
    };
  }, [refresh, notify]);

  async function action(path, data, message, completed) {
    if (busy.current) return;
    busy.current = true;
    try {
      const result = await api(path, data);
      if (completed) await completed(result);
      await refresh();
      notify(message);
    } catch (err) { notify(err.message); } finally { busy.current = false; }
  }

  async function spin() {
    if (busy.current) return;
    setSpinning(true);
    try {
      await action('gacha/spin', {}, '抽選しました', async ({ prize }) => {
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          for (const name of Object.values(prizeNames)) {
            setPrize({ name, rolling: true });
            await new Promise(resolve => setTimeout(resolve, 60));
          }
        }
        setPrize({ name: prizeNames[prize] });
      });
    } finally { setSpinning(false); }
  }

  async function downloadBackup() {
    if (busy.current) return;
    busy.current = true;
    try {
      const backup = await api('export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `streakseal-${backup.exportedAt}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) { notify(err.message); } finally { busy.current = false; }
  }
  function importBackup(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file || busy.current) return;
    if (file.size > 2 * 1024 * 1024) return notify('インポートできるファイルは2MBまでです。');
    if (confirm('現在の記録はすべて置き換わります。インポートしますか？')) action('import', file, '記録をインポートしました', () => setPrize(null));
  }
  function reset() {
    if (!busy.current && confirm('追加したデータを削除し、初期状態に戻しますか？')) action('demo/reset', {}, '初期状態に戻しました', () => setPrize(null));
  }
  const dialogButton = (id, label) => <button className="primary" data-dialog={id} onClick={() => !busy.current && dialogs.current[id].showModal()}>{label}</button>;
  const { state, habits = [], capsules = [], wallet, requests = [], history = [] } = dashboard || {};
  const active = habits.filter(habit => !habit.archived);
  const archived = habits.filter(habit => habit.archived);
  const byId = new Map(habits.map(habit => [habit.id, habit]));
  const opened = capsules.filter(item => item.status === 'opened').sort((first, second) => second.openedDate.localeCompare(first.openedDate));

  return <>
    <header><div className="navwrap"><a className="brand" href="#top"><span className="brandmark" data-icon="capsule"><Icon name="capsule" /></span>つづけるカプセル</a><nav>{[['#top','grid','ダッシュボード'],['#capsules','archive','カプセル一覧']].map(([href,icon,label]) => <a key={href} className={selected === href ? 'selected' : undefined} href={href}><span data-icon={icon}><Icon name={icon} /></span>{label}</a>)}</nav></div></header>
    <main id="top">
      <section className="hero"><div className="hero-copy"><div className="eyebrow"><i /> HABIT × TIME CAPSULE</div><h1>つづけるカプセル</h1><p>今日の習慣を、未来の自分への手紙に。</p></div><HeroArt /></section>
      <section className="clock panel"><div className="clockinfo"><span className="iconbox lilac" data-icon="clock"><Icon name="clock" /></span><div><div className="clocklabel">デモ時計 <small>DEMO CLOCK</small></div><strong id="today">{state ? `${state.today.slice(0,4)}年${dateLabel(state.today)}` : '—'}</strong> <span id="offset">{state && `+${state.dayOffset}日`}</span></div></div><div className="clockbuttons">{[[1,'+1日'],[7,'+1週間'],[30,'+1か月']].map(([days,label]) => <button key={days} data-days={days} onClick={() => action('demo/advance', {days}, 'デモ時計を進めました')}>{label}</button>)}<button id="reset" onClick={reset}><span data-icon="reset"><Icon name="reset" /></span>リセット</button></div></section>
      <Wallet wallet={wallet} history={history} prize={prize} spinning={spinning} spin={spin} />
      <section id="habits"><Heading eyebrow="MY HABITS" title="習慣" count={{id:'habitCount',value:dashboard && active.length}}>{dialogButton('habitDialog','＋ 習慣を追加')}</Heading>
        <div className="habitgrid" id="habitList">{active.map(habit => <HabitCard key={habit.id} habit={habit} wallet={wallet} first={habit === habits[0]} last={habit === habits.at(-1)} action={action} />)}</div>
        <section id="archivedHabits" hidden={!archived.length}><h3>アーカイブ済みの習慣（<span id="archivedHabitCount">{archived.length}</span>件）</h3><div className="habitgrid" id="archivedHabitList">{archived.map(habit => <article className="panel archived-habit" key={habit.id}><strong>{habit.name}</strong><button data-unarchive={habit.id} onClick={() => action(`habits/${habit.id}/unarchive`, {}, '習慣を一覧に戻しました')}>戻す</button></article>)}</div></section>
      </section>
      <section id="capsules"><Heading eyebrow="TIME CAPSULES" title="カプセル" count={{id:'capsuleCount',value:dashboard && capsules.length}}>{dialogButton('capsuleDialog','＋ カプセルを作成')}</Heading><div className="capsulegrid" id="capsuleList">{capsules.map(item => <CapsuleCard key={item.id} item={item} habit={byId.get(item.habitId)} wallet={wallet} action={action} />)}</div></section>
      <section id="archive"><Heading eyebrow="MEMORIES" title="開封アーカイブ（思い出）" /><div className="capsulegrid" id="archiveList">{opened.length ? opened.map(item => <MemoryCard key={item.id} item={item} habit={byId.get(item.habitId)} />) : dashboard && <p>まだ開封したカプセルはありません</p>}</div></section>
      <Review range={range} selectRange={key => !busy.current && refreshReview(key)} {...review} />
      <section id="supportRequests"><Heading eyebrow="SUPPORT REQUESTS" title="応援リクエスト">{dialogButton('requestDialog','応援を頼む')}</Heading><p className="warning">リンクはダミーです。プレビューで相手役を体験できます。</p><div className="capsulegrid" id="requestList">{requests.map(request => <RequestCard key={request.token} request={request} preview={() => !busy.current && setPreview(old => ({ request, sequence: old.sequence + 1 }))} />)}</div></section>
      <section id="data"><Heading eyebrow="DATA" title="データ" /><p className="warning">エクスポートファイルには封印中の手紙の本文も含まれます。自分のバックアップ用として大切に扱ってください。</p><div className="clockbuttons"><button id="exportData" onClick={downloadBackup}>記録をエクスポート（JSON）</button><button id="importData" onClick={() => !busy.current && backupFile.current.click()}>記録をインポート</button></div><input id="backupFile" ref={backupFile} type="file" accept=".json" hidden onChange={importBackup} /></section>
    </main>
    <footer>つづけるカプセル <span> / </span> HABIT × TIME CAPSULE</footer><div role="status" id="notice" className={notice.show ? 'show' : undefined}>{notice.message}</div>
    <Dialogs dialogs={dialogs} active={active} habits={habits} today={state?.today} preview={preview} busy={busy} action={action} />
  </>;
}
