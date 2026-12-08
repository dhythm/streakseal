import { dateLabel, frequency, ticketNames } from './labels';

function ReviewContent({ report: { totals, openedCapsules, perHabit } }) {
  const metrics = [['続けた周期', totals.checkedPeriods, '周期'], ['開封したカプセル', totals.openedCapsules, '個'], ['お休み券で救済した周期', totals.freezeUsed, '周期'], ['ガチャを回した回数', totals.spins, '回']];
  const empty = !totals.checkedPeriods && !openedCapsules.length && !Object.values(totals.tickets).some(ticket => ticket.gain || ticket.use);
  return <>{empty && <p>この期間はまだ記録がありません。今日のチェックインから始めましょう。</p>}
    <dl className="review-metrics">{metrics.map(([label,count,unit]) => <div key={label}><dt>{label}</dt><dd><strong>{count}</strong> {unit}</dd></div>)}</dl>
    <h4>チケットの増減</h4><ul>{Object.entries(totals.tickets).map(([key,{gain,use}]) => <li key={key}>{ticketNames[key]}：獲得 +{gain} ／ 使用 −{use}</li>)}</ul>
    <h4>この期間に開封したカプセル</h4>{openedCapsules.length ? <ul>{openedCapsules.map((item, index) => <li key={index}><strong>{item.title}</strong> · {item.habitName} · {dateLabel(item.openedDate)} 開封</li>)}</ul> : <p>次の開封が、ここに新しい思い出として残ります。</p>}
    <h4>習慣ごとの記録</h4>{perHabit.length ? <ul>{perHabit.map(habit => <li key={habit.habitId}><strong>{habit.name}</strong> · 期間内 {habit.checkedPeriods}周期 · 現在の連続 {habit.currentStreak}{frequency[habit.frequency][1]} · {habit.status === 'active' ? '継続中' : '継続終了'}</li>)}</ul> : <p>習慣をひとつ追加して、最初の一歩を記録しましょう。</p>}
  </>;
}

export function Review({ range, selectRange, report, error }) {
  return <section id="review"><div className="sectionhead"><div><div className="eyebrow">REVIEW</div><h2>振り返りレポート</h2></div><div className="review-switch" role="group" aria-label="振り返る期間">{[['week','今週'],['month','今月']].map(([key,label]) => <button key={key} data-range={key} aria-pressed={range === key} onClick={() => selectRange(key)}>{label}</button>)}</div></div>
    <div className="panel review-panel"><h3 id="reviewPeriod" aria-live="polite">{error ? 'レポートを取得できませんでした' : report && `${dateLabel(report.startDate)}〜${dateLabel(report.endDate)}`}</h3><div id="reviewContent">{error ? '今週・今月のボタンで再読み込みできます。' : report && <ReviewContent report={report} />}</div></div>
  </section>;
}
