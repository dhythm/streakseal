import { Icon } from './art';
import { dateLabel, periodLabel, frequency, timelineStates, capsuleLabels } from './labels';

function Timeline({ timeline }) {
  return <div className="timeline"><strong>習慣タイムライン</strong>
    <ol className="timeline-band" aria-label="古い周期から順に表示">{timeline.map(({ periodKey, state, events }) => {
      const label = [`${periodKey}：${timelineStates[state]}`, ...events.map(event => `${event.title}を${event.type === 'created' ? '作成' : '開封'}`)].join('\n');
      return <li key={periodKey} className={`timeline-cell ${state}`} title={label} aria-label={label}>{events.length ? '•' : ''}</li>;
    })}</ol>
    <div className="timeline-legend">{Object.entries(timelineStates).map(([state, label]) => <span key={state}><i className={`timeline-cell ${state}`} />{label}</span>)}<span>• カプセルの出来事</span></div>
  </div>;
}

export function HabitCard({ habit, wallet, first, last, action }) {
  const [freq, unit, current] = frequency[habit.frequency];
  const [symbol, theme] = new Map([['run',['run','mint']], ['english',['book','blue']], ['early',['sun','peach']]]).get(habit.id) || ['leaf','mint'];
  const active = habit.status === 'active';
  const next = habit.nextMilestone;
  const label = key => periodLabel(key, habit.frequency);
  const used = habit.frozenPeriods.map(label).join('、');
  const target = habit.nextMissedPeriod;
  const offerAdvance = active && wallet.advance > 0;
  const perform = (path, data, message) => action(`habits/${habit.id}/${path}`, data, message);
  const move = direction => perform('move', { direction }, '習慣を並び替えました');
  return <article className="panel habit">
    <div className="cardtop"><span className={`iconbox ${theme}`}><Icon name={symbol} /></span><span className="freq">{freq}</span></div><h3>{habit.name}</h3>
    <div className="streak"><span className={`status ${active ? 'green' : 'gray'}`}><i />{active ? '継続中' : '継続終了'}</span><span>{active ? <>継続 <b>{habit.currentStreak}</b> {unit}</> : `${dateLabel(habit.brokePeriod)}に途切れた`}</span></div>
    <div className="milestone-progress">{next ? <>次の節目 {next.target}{unit}まで あと{next.remaining}周期（自己ベスト{habit.maxStreak}周期）<progress aria-label="次の節目までの進捗" value={habit.maxStreak} max={next.target} /></> : '全ての節目を達成済み'}</div>
    <button className="checkin" data-check={habit.id} disabled={habit.checkedCurrentPeriod} onClick={() => perform('checkin', {}, 'チェックインしました。ガチャが回せます')}><Icon name="check" />{habit.checkedCurrentPeriod ? '済み' : current + 'やった'}</button>
    {(used || target || habit.nextPeriodPrechecked || offerAdvance) && <div className="freeze-panel">
      {used && <span>お休み券 使用済み: {used}</span>}
      {target && (wallet.freeze > 0 ? <button data-freeze={habit.id} data-period={target} onClick={() => perform('freeze', { periodKey: target }, 'お休み券でカバーしました')}>{label(target)}をお休み券でカバーする</button> : <span>お休み券がありません</span>)}
      {habit.nextPeriodPrechecked ? <span className="status green">次の周期は前倒し済み</span> : offerAdvance && <button data-advance={habit.id} onClick={() => perform('advance-checkin', {}, '次の周期を前倒ししました')}>前倒しクリア券で次の周期を先にやる</button>}
    </div>}
    <Timeline timeline={habit.timeline} />
    <div className="habit-tools"><button data-move={habit.id} data-direction="up" aria-label={`${habit.name}を上へ移動`} disabled={first} onClick={() => move('up')}>↑</button><button data-move={habit.id} data-direction="down" aria-label={`${habit.name}を下へ移動`} disabled={last} onClick={() => move('down')}>↓</button><button data-archive={habit.id} onClick={() => perform('archive', {}, '習慣をアーカイブしました')}>アーカイブする</button></div>
  </article>;
}

export function MemoryCard({ item, habit }) {
  return <article className="panel capsule opened"><div className="cardtop"><span className="habit-tag">{habit.name}</span><span className="status purple">{capsuleLabels[item.kind]}</span></div><h3>{item.title}</h3><div className="sender">{periodLabel(item.openedDate, 'daily')} 開封 · {item.openedStreak}周期続けて開封</div><p className="letter">{item.body}</p></article>;
}

export function CapsuleCard({ item, habit, wallet, action }) {
  const milestone = item.kind === 'milestone';
  const anniversary = item.kind === 'anniversary';
  const [label, tone] = {sealed:['封印中','purple'],openable:['開封できます','green'],opened:['開封済み','green'],locked:['未開封のまま封印','gray']}[item.status];
  const perform = (path, message) => action(`capsules/${item.id}/${path}`, {}, message);
  let details;
  if (item.status === 'sealed') details = milestone ? `${item.milestoneTarget}周期続くと開きます（現在${item.progressPeriods}周期／あと${item.remainingPeriods}周期）` : <>
    <strong className="countdown">あと{item.remainingDays}日</strong><span>（{item.remainingPeriods}周期）で開封</span>
    {anniversary && (item.onTrack ? <span className="status green">継続中</span> : <p>欠けあり：お休み券で補える場合があります。</p>)}
    {item.hintRevealed ? <p className="freeze-hint">本文は{item.bodyLength}文字です</p> : wallet.hint > 0 && <button data-hint={item.id} onClick={() => perform('hint','手紙の文字数を確認しました')}>ヒント券で文字数をのぞく</button>}
  </>;
  if (item.status === 'openable') details = <button className="primary" data-open={item.id} onClick={() => perform('open','カプセルを開封しました')}>カプセルを開封</button>;
  if (item.status === 'locked') details = <><b>あと{item.missedCount}{frequency[habit.frequency][1]}続けていれば…</b><p>{dateLabel(item.firstMissedDate)}の周期に途切れていなければ、{dateLabel(item.openDate)}に開けられました。</p>{item.rescuable && <p className="freeze-hint">お休み券でカバーすれば、開封できるようになります。</p>}</>;
  if (item.status === 'opened') details = <><p className="letter">{item.body}</p><details><summary>チェックイン履歴 · {item.history.length}周期</summary>{item.history.map(row => <span className="record" key={row.periodKey}>{row.periodKey} {row.viaFreeze ? '❄ お休み券' : row.viaAdvance ? '✓ 前倒し' : row.checked ? '✓' : '−'}</span>)}</details></>;
  return <article className={`panel capsule ${item.status}`}><div className="cardtop"><span className={`status ${tone}`}><Icon name={['sealed','locked'].includes(item.status) ? 'lock' : 'mail'} />{label}</span>{(milestone || anniversary) && <span className="freq">{capsuleLabels[item.kind]}</span>}<span className="habit-tag">{habit.name}</span></div><h3>{item.title}</h3><div className="sender"><Icon name="mail" /> {item.authorName}から</div><div className="capsulefoot">{!milestone && <div><Icon name="calendar" /> {anniversary ? `${dateLabel(item.openDate)}の記念日に開封予定` : `開封予定日：${dateLabel(item.openDate)}`}</div>}<div>{details}</div></div></article>;
}

export function RequestCard({ request, preview }) {
  const pending = request.status === 'pending';
  return <article className="panel capsule"><div className="cardtop"><span className="habit-tag">{request.habitName}</span><span className={`status ${pending ? 'purple' : 'green'}`}>{pending ? '依頼中' : '応援が届いた'}</span></div><p className="letter">{request.note}</p><div className="capsulefoot">作成日：{periodLabel(request.createdDate,'daily')}{pending && <><span>{request.mockUrl}</span><button data-preview={request.token} onClick={() => preview(request)}>相手の画面をプレビュー</button></>}</div></article>;
}
